// The checklist: findings grouped by rule into cards, each with its fix.
import { check, longDate, splitLines } from '../../src/core/index.js';
import { type Finding } from '../../src/core/types.js';
import { SAMPLES, SAMPLE_REWRITES } from './samples.js';
import { rewriteTarget } from '../../src/core/rewrite.js';
import { type Checked } from '../../src/core/room.js';
import { h, $, icon, ICONS, SEV, sevIcon, save, DISMISS_REASONS } from './ui.js';
import { state } from './state.js';
import { notFullyChecked, gapSentence, ai, report, Fixed, fixed, isFixed, raisedByFixes, actedOn, lineNo, keyOf, activeFindings, isInline, rewriteEnds, rwEnd, rewriteStarts, rwStart, sentenceEnd, ordered, uniqBy, plural, effectiveReport, notEnglish, dismissedCount } from './checking.js';
import { keepHyphens } from './showcase.js';
import { toggleEdit } from './load-copy.js';
import { approved, APPROVED_REASON, norm, approvalFor, renderResults, rulesRun, REPO, listAnd, setApproved } from './results-view.js';
import { suggestRewrites, openRewrite, copyText } from './rewrites.js';
import { renderSignoff } from './signoff.js';


// The same rule flagging the same words more than once shows as one card with a count, so a long paste
// never becomes a wall of repeated cards. Each place is still marked in the copy, and a fix on the card
// applies to every place. groupOf maps each finding to its card; groups holds each card's findings.
let groupOf = new Map<string, string>();
export let groups = new Map<string, Finding[]>();
export function cardsOf(items: Finding[]): Finding[][] {
  const byWords = new Map<string, Finding[]>();
  for (const f of items) {
    const id = isInline(f) && !f.ai ? `${f.ruleId}|${norm(f.match)}` : keyOf(f);
    const list = byWords.get(id) ?? [];
    list.push(f);
    byWords.set(id, list);
  }
  // Rules that flag overlapping words on the same line are one thing to fix: "guaranteed returns of 7%" is one card
  // that lists every rule it breaks, not four cards. The first card in order (the most serious) leads.
  const cards = [...byWords.values()];
  const overlaps = (a: Finding, b: Finding) => isInline(a) && isInline(b) && !a.ai && !b.ai && a.line === b.line && a.start < b.end && b.start < a.end;
  const out: Finding[][] = [];
  for (const card of cards) {
    const into = out.find((c) => c.some((x) => card.some((y) => overlaps(x, y))));
    if (into) into.push(...card);
    else out.push([...card]);
  }
  return out;
}
/** The findings on a card that share its first finding's rule: the repeats a fix on the card changes. */
const sameRule = (members: Finding[]) => members.filter((m) => m.ruleId === members[0]!.ruleId);
function buildGroups(items: Finding[]) {
  groupOf = new Map();
  groups = new Map();
  for (const members of cardsOf(items)) {
    const card = keyOf(members[0]!);
    groups.set(card, members);
    for (const m of members) groupOf.set(keyOf(m), card);
  }
}
const cardKey = (key: string) => groupOf.get(key) ?? key;

// After a fix, the next open problem opens, so the writer never has to hunt for what is next.
function openNext(after: string) {
  const items = ordered(activeFindings());
  const i = items.findIndex((f) => keyOf(f) === after);
  const next = [...items.slice(i + 1), ...items.slice(0, i)].find((f) => !isFixed(f) && cardKey(keyOf(f)) !== cardKey(after));
  if (next) openItem(keyOf(next));
  else $('s3-h').focus();
}

export function openItem(key: string) {
  key = cardKey(key);
  document.querySelectorAll<HTMLDetailsElement>('.item[open]').forEach((d) => {
    if (d.dataset.key !== key) d.open = false;
  });
  state.open = key;
  const item = document.querySelector<HTMLDetailsElement>(`.item[data-key="${CSS.escape(key)}"]`);
  if (!item) return;
  item.open = true;
  item.scrollIntoView({ block: 'nearest' });
  item.querySelector('summary')?.focus();
}

export function renderChecklist() {
  const eff = effectiveReport();
  const list = $('checklist');
  $('list-h').textContent = !eff.findings.length
    ? 'What FairPromo checked'
    : eff.findings.some((f) => f.severity !== 'low')
      ? 'Fix these, in this order'
      : 'Check these';
  const dismissedN = dismissedCount();
  if (!eff.findings.length && notEnglish()) {
    list.replaceChildren(
      h(
        'div',
        { class: 'all-clear partial' },
        icon(SEV.medium.shape, 'icon', true),
        h(
          'div',
          {},
          h('p', {}, h('strong', {}, 'Not checked: this copy is not in English.'), ' FairPromo\u2019s rules only read English, so finding nothing here means nothing.'),
          h('p', {}, 'Check it in its own language with a qualified compliance professional, or check an English version here.'),
        ),
      ),
    );
  } else if (!eff.findings.length && dismissedN) {
    list.replaceChildren(
      h(
        'div',
        { class: notFullyChecked() ? 'all-clear partial' : 'all-clear' },
        icon(notFullyChecked() ? SEV.medium.shape : ICONS.check, 'icon', notFullyChecked()),
        h(
          'div',
          {},
          h('p', {}, h('strong', {}, `0 open, ${dismissedN} dismissed by you. `), `FairPromo flagged ${plural(dismissedN, 'thing', 'things')} and you dismissed ${dismissedN === 1 ? 'it' : 'each one'} with a reason, listed below. The reviewer sees ${dismissedN === 1 ? 'it' : 'them'} too.`),
          ...(notFullyChecked() ? [h('p', {}, h('strong', {}, 'Not fully checked.'), ` ${gapSentence()}`)] : []),
          h('p', {}, 'A qualified compliance professional still needs to review it.'),
        ),
      ),
    );
  } else if (!eff.findings.length && notFullyChecked()) {
    list.replaceChildren(
      h(
        'div',
        { class: 'all-clear partial' },
        icon(SEV.medium.shape, 'icon', true),
        h(
          'div',
          {},
          h('p', {}, h('strong', {}, 'Not fully checked.'), ` ${gapSentence()}`),
          h('p', {}, `${rulesRun()} general ${rulesRun() === 1 ? 'rule' : 'rules'} ran on this copy. A qualified compliance professional needs to check it against the rules for this market and product before it goes out.`),
        ),
      ),
    );
  } else if (!eff.findings.length) {
    list.replaceChildren(
      h(
        'div',
        { class: 'all-clear' },
        icon(ICONS.check),
        h(
          'div',
          {},
          h('p', {}, h('strong', {}, 'No issues found by FairPromo in the rule packs that ran.')),
          h('p', {}, 'FairPromo looks for the common reasons copy gets struck. It does not judge every claim, and this is not the same as compliant. A qualified compliance professional still needs to review it.'),
        ),
      ),
    );
  } else {
    const items = ordered(eff.findings);
    buildGroups(items);
    const open = state.open ? cardKey(state.open) : undefined;
    state.open = open && groups.has(open) ? open : keyOf(items[0]!);
    list.replaceChildren(...[...groups.values()].map((members) => item(members[0]!, members)));
  }

  // A fix can raise something new, such as a warning that now sits too low. Say so, never hide it.
  const raised = raisedByFixes();
  const fresh = $('raised');
  fresh.hidden = raised.length === 0;
  fresh.replaceChildren(
    h('strong', {}, `Your fixes raised ${raised.length === 1 ? 'one new thing' : `${raised.length} new things`} to check:`),
    h('ul', {}, ...raised.map((f) => h('li', {}, `${f.plain} ${f.suggestion}`))),
    h('button', { type: 'button', class: 'button secondary small', onclick: () => {
      if (!state.editing) toggleEdit();
    } }, 'Edit my copy'),
  );

  const dismissedKeys = Object.keys(state.dismissed);
  const box = $<HTMLDetailsElement>('dismissed');
  box.hidden = dismissedKeys.length === 0;
  box.querySelector('summary')!.textContent = `${dismissedKeys.length} dismissed, with your reasons`;
  $('dismissed-list').replaceChildren(
    ...report.findings
      .filter((f) => keyOf(f) in state.dismissed)
      .map((f) =>
        h(
          'li',
          {},
          `${f.plain} Reason: ${state.dismissed[keyOf(f)]}. `,
          h('button', { type: 'button', class: 'button link small', onclick: () => {
            delete state.dismissed[keyOf(f)];
            // Bringing back remembered wording also forgets the approval, so it is flagged next time.
            if (approvalFor(f)) {
              setApproved(approved.filter((a) => a !== approvalFor(f)));
              save('approved', approved);
            }
            state.open = keyOf(f);
            renderResults();
          } }, approvalFor(f) ? 'Forget this approval' : 'Bring back'),
        ),
      ),
  );
}

export function item(f: Finding, all: Finding[] = [f]): HTMLElement {
  const key = keyOf(f);
  // Every finding on the card, for its status and for dismissing it; the same-rule repeats, for the fixes.
  const keys = all.map(keyOf);
  const members = sameRule(all);
  const others = all.filter((m) => m.ruleId !== f.ruleId);
  const many = members.length > 1;
  const lines = splitLines(state.text);
  const rewrite = state.rewrites[key];
  const done = all.every(isFixed);
  const acted = all.some(actedOn);
  const stuck = acted && !done;
  const sev = SEV[f.severity];
  const lineList = (ms: Finding[]) => {
    const nums = [...new Set(ms.map((m) => lineNo(m.line)))];
    return nums.length > 6 ? `${nums.slice(0, 5).join(', ')} and ${nums.length - 5} more` : listAnd(nums.map(String));
  };
  const where = f.missing ? 'Missing from the whole piece' : f.line >= 0 ? (many ? `Lines ${lineList(members)}` : `Line ${lineNo(f.line)}`) : 'The whole piece';
  const status = done ? (state.added[key] ? 'Added' : rewrite !== undefined ? 'Rewritten' : 'Fixed') : stuck ? 'Still flagged' : sev.word;
  const refresh = () => {
    state.open = key;
    renderResults();
    if (all.every(isFixed)) openNext(key);
    else openItem(key);
  };
  // A swap of prescribed wording replaces the rest of each sentence it is in.
  const swapAll = (text: string) => {
    for (const m of members) {
      rewriteEnds[keyOf(m)] = sentenceEnd(splitLines(state.text)[m.line] ?? '', m.end);
      state.rewrites[keyOf(m)] = text;
    }
  };

  const body = h(
    'div',
    { class: 'item-body' },
    done && !acted ? h('p', { class: 'note ok-note' }, 'Your other fixes have cleared this one too.') : null,
    done && f.alsoCheck ? h('p', { class: 'note warn' }, h('strong', {}, 'Still check by hand: '), f.alsoCheck) : null,
    stuck
      ? h('p', { class: 'note warn' }, rewrite !== undefined
          ? 'Your rewrite still trips this rule. Try other words, or use the fix below.'
          : 'This is still flagged after adding the text. Use Edit to check where it sits in your copy.')
      : null,
    !done && !(key in state.dismissed) && isInline(f) && approvalFor(f)
      ? h('div', { class: 'note' },
          h('p', {}, `Someone on this device marked this wording as approved by compliance on ${approvalFor(f)!.date}. Check that is still true for this piece.`),
          h('button', { type: 'button', class: 'button ghost small', onclick: () => {
            for (const k of keys) state.dismissed[k] = `${APPROVED_REASON} (marked on ${approvalFor(f)!.date})`;
            renderResults();
            openNextAfterDismiss(key);
          } }, 'Skip it, it is approved'))
      : null,
    f.ai
      ? h('p', { class: 'note ai-note' }, h('strong', {}, `Found by the AI second read (${f.ai.provider}). `), f.ai.why, ' An AI can be wrong, so check this one yourself.')
      : null,
    f.line >= 0 && !f.missing ? h('p', { class: 'quote' }, h('span', { class: 'visually-hidden' }, `${many ? `Line ${lineNo(f.line)}` : where}: `), lines[f.line] ?? f.match) : null,
    many ? h('p', { class: 'note repeat-note' }, `The same words are flagged ${members.length} times, on lines ${lineList(members)}. Each one is marked in your copy, and a fix here changes them all.`) : null,
    h('h3', {}, 'The fix'),
    h('p', {}, f.suggestion),
    ...(others.length
      ? [
          h('p', { class: 'also-h' }, h('strong', {}, `These words also break ${others.length === 1 ? 'one more rule' : `${others.length} more rules`}. One rewrite of the sentence can fix them all:`)),
          h('ul', { class: 'also-list' }, ...uniqBy(others, (o) => o.ruleId).map((o) => h('li', { class: isFixed(o) ? 'done' : '' }, isFixed(o) ? icon(ICONS.check, 'sev-icon ok') : sevIcon(o.severity), ' ', h('span', {}, `${o.plain} ${o.suggestion}`), isFixed(o) ? h('span', { class: 'visually-hidden' }, ' (fixed)') : null))),
        ]
      : []),
    rewrite !== undefined ? h('p', { class: 'add-text' }, h('strong', {}, 'Your rewrite: '), rewrite || '(delete these words)') : null,
  );

  const actions = h('div', { class: 'item-actions' });
  const squash = (t: string) => t.replace(/[’']/g, "'").replace(/\s+/g, ' ').toLowerCase();
  const alreadyIn = !!f.insert && rewrite === undefined && squash(fixed.text).includes(squash(f.insert));
  if (f.insert && isInline(f) && alreadyIn) {
    // The right wording is already in the copy (for example added from another item), so take the reworded line out.
    body.append(
      h(
        'div',
        { class: 'add-text' },
        h('p', {}, 'The right wording is already in your copy, so this reworded version is not needed.'),
        h(
          'div',
          { class: 'item-actions' },
          h('button', { type: 'button', class: 'button primary small', onclick: () => {
            swapAll('');
            refresh();
          } }, icon(ICONS.check), 'Take it out for me'),
        ),
      ),
    );
  } else if (f.insert && isInline(f)) {
    // Reworded prescribed text: swap the right wording in, rather than adding a second copy.
    body.append(
      h(
        'div',
        { class: 'add-text' },
        h('p', {}, h('strong', {}, 'The right wording: '), f.insert),
        h(
          'div',
          { class: 'item-actions' },
          h('button', { type: 'button', class: 'button primary small', onclick: () => {
            swapAll(f.insert ?? '');
            refresh();
          } }, icon(ICONS.check), 'Swap it in for me'),
          h('button', { type: 'button', class: 'button secondary small', onclick: (e: Event) => copyText(f.insert ?? '', e.currentTarget as HTMLButtonElement, 'Copy text') }, icon(ICONS.copy), 'Copy text'),
        ),
      ),
    );
  } else if (f.insert) {
    body.append(
      h(
        'div',
        { class: 'add-text' },
        h('p', {}, h('strong', {}, 'Text to add: '), f.insert),
        h(
          'div',
          { class: 'item-actions' },
          state.added[key]
            ? h('button', { type: 'button', class: 'button ghost small', onclick: () => {
                delete state.added[key];
                refresh();
              } }, 'Undo this fix')
            : h('button', { type: 'button', class: 'button primary small', onclick: () => {
                state.added[key] = true;
                refresh();
              } }, icon(ICONS.check), 'Add it for me'),
          h('button', { type: 'button', class: 'button secondary small', onclick: (e: Event) => copyText(f.insert ?? '', e.currentTarget as HTMLButtonElement, 'Copy text') }, icon(ICONS.copy), 'Copy text'),
        ),
      ),
    );
  }
  // Each card has the same buttons, so hidden words tell a screen reader user which finding each one is for.
  const about = () => h('span', { class: 'visually-hidden' }, isInline(f) ? `: \u201C${f.match}\u201D` : `: ${f.title}`);
  if (isInline(f)) {
    actions.append(h('button', { type: 'button', class: `button ${f.insert ? 'secondary' : 'primary'} small`, onclick: () => openRewrite(body, f, refresh, members) }, rewrite !== undefined ? 'Change my edit' : 'Edit these words', about()));
    // On an example with no key, the button shows only where a sample rewrite stands in for the AI, so it never
    // ends at "add your key" inside a demo.
    const onExample = SAMPLES.some((x) => x.id === state.docId);
    const canSuggest = !!($('ai-key') as HTMLInputElement).value.trim() || !onExample || !!SAMPLE_REWRITES[state.docId]?.[rewriteTarget(state.text, f, members.length > 1).original];
    if (!done && canSuggest) {
      actions.append(h('button', { type: 'button', class: 'button secondary small', onclick: (e: Event) => void suggestRewrites(body, f, refresh, members, e.currentTarget as HTMLButtonElement) }, 'Suggest rewrites', about()));
    }
    if (rewrite !== undefined) {
      actions.append(h('button', { type: 'button', class: 'button ghost small', onclick: () => {
        for (const k of keys) {
          delete state.rewrites[k];
          delete rewriteEnds[k];
          delete rewriteStarts[k];
        }
        refresh();
      } }, 'Undo rewrite', about()));
    }
  } else if (!f.insert && !done) {
    actions.append(h('button', { type: 'button', class: 'button secondary small', onclick: () => {
      if (!state.editing) toggleEdit();
    } }, 'Edit my copy'));
  }

  // Dismissing takes a reason, which goes into the Word file and the report so a reviewer can see it.
  const selectId = `why-${key.replace(/[^a-z0-9]/gi, '-')}`;
  const select = h('select', { id: selectId }, ...DISMISS_REASONS.map((r) => h('option', { value: r }, r)));
  const why = h(
    'div',
    { class: 'dismiss-box', hidden: true },
    h('label', { for: selectId }, 'Why is it not an issue?'),
    select,
    h('button', { type: 'button', class: 'button ghost small', onclick: () => {
      for (const k of keys) state.dismissed[k] = select.value;
      if (select.value === APPROVED_REASON && isInline(f) && !approvalFor(f)) {
        setApproved([...approved, { ruleId: f.ruleId, words: norm(f.match), date: new Date().toISOString().slice(0, 10) }]);
        save('approved', approved);
      }
      openNextAfterDismiss(key);
    } }, 'Dismiss it'),
    isInline(f) ? h('p', { class: 'hint' }, 'If compliance approved these exact words, FairPromo remembers them on this device and stops flagging them.') : null,
    // Feedback on a rule goes to the project's public Discussions. Only the rule's name is filled in, never your copy.
    h(
      'p',
      { class: 'hint' },
      'Think this rule is wrong? ',
      h('a', {
        href: `${REPO}/discussions/new?category=general&title=${encodeURIComponent(`Rule feedback: ${f.ruleId}`)}&body=${encodeURIComponent('What did FairPromo flag, and why is it wrong? Please do not paste confidential copy.')}`,
        target: '_blank',
        rel: 'noopener noreferrer',
      }, 'Tell us on GitHub'),
      '.',
    ),
  );
  actions.append(
    h('button', { type: 'button', class: 'button link small', 'aria-expanded': 'false', onclick: (e: Event) => {
      const b = e.currentTarget as HTMLButtonElement;
      why.hidden = !why.hidden;
      b.setAttribute('aria-expanded', String(!why.hidden));
      if (!why.hidden) select.focus();
    } }, 'Mark as not a problem', about()),
  );
  // The reason and the rule sit one click away, so the fix is the first thing anyone reads.
  body.append(
    actions,
    why,
    h(
      'details',
      { class: 'why' },
      h('summary', {}, 'Why it is flagged, and the rule', about()),
      h('p', { class: 'rule-name' }, h('strong', {}, f.title)),
      h('p', {}, f.explanation),
      h(
        'p',
        { class: 'source' },
        h('a', { href: f.source.url, target: '_blank', rel: 'noopener noreferrer' }, f.source.citation),
        `. Checked against the official text on ${longDate(f.source.checked)}. ${where}.`,
      ),
      ...[...(f.also ?? []), ...uniqBy(others, (o) => o.ruleId).flatMap((o) => [{ ruleId: o.ruleId, title: o.title, source: o.source }, ...(o.also ?? [])])].map((a) =>
        h('p', { class: 'source' }, 'The same words also break ', h('a', { href: a.source.url, target: '_blank', rel: 'noopener noreferrer' }, a.source.citation), ` (${a.title.charAt(0).toLowerCase()}${a.title.slice(1)}).`),
      ),
    ),
  );

  const el = h(
    'details',
    { class: `item${done ? ' done' : ''}`, 'data-key': key, name: 'fixes', open: state.open === key },
    h(
      'summary',
      {},
      done ? icon(ICONS.check, 'sev-icon ok') : sevIcon(f.severity),
      // Everyday words first, then the flagged words themselves, so repeats of one rule are easy to tell apart.
      h(
        'span',
        { class: 'item-title' },
        h('span', { class: 'item-plain' }, ...keepHyphens(f.plain)),
        f.ai ? h('span', { class: 'ai-tag' }, 'AI read') : null,
        isInline(f) && f.match.trim() ? h('span', { class: 'item-quote' }, `“${f.match.trim().length > 48 ? `${f.match.trim().slice(0, 46).trimEnd()}…` : f.match.trim()}”`) : null,
        many ? h('span', { class: 'count-tag' }, h('span', { class: 'visually-hidden' }, ', found '), `${members.length} times`) : null,
        others.length ? h('span', { class: 'count-tag' }, h('span', { class: 'visually-hidden' }, ', '), `${uniqBy(others, (o) => o.ruleId).length + 1} rules`) : null,
      ),
      h('span', { class: `status-word ${done ? 'ok' : stuck ? 'sev-should' : `sev-${sev.cls}`}` }, h('span', { class: 'visually-hidden' }, ', '), status),
    ),
    body,
  );
  el.addEventListener('toggle', () => {
    if (el.open) state.open = key;
  });
  return el;
}

function openNextAfterDismiss(key: string) {
  const items = ordered(activeFindings());
  const next = items.find((f) => cardKey(keyOf(f)) !== cardKey(key) && !isFixed(f));
  renderResults();
  void renderSignoff();
  if (next) openItem(keyOf(next));
  else $('s3-h').focus();
}

// A sentence-wide rewrite takes over the whole sentence, so any other edit inside it is dropped first.
export function useSpan(f: Finding, start: number, end: number) {
  for (const o of activeFindings()) {
    const k = keyOf(o);
    if (o === f || o.line !== f.line || state.rewrites[k] === undefined) continue;
    if (rwStart(o) < end && start < rwEnd(o)) {
      delete state.rewrites[k];
      delete rewriteEnds[k];
      delete rewriteStarts[k];
    }
  }
  rewriteStarts[keyOf(f)] = start;
  rewriteEnds[keyOf(f)] = end;
}
