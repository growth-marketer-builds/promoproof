// AI rewrite suggestions, each checked by every rule before it is shown.
import { PACKS, splitLines } from '../../src/core/index.js';
import { type Finding } from '../../src/core/types.js';
import { SAMPLE_REWRITES } from './samples.js';
import { TOOK_TOO_LONG, askModel, rulesInPlay, type SecondReadProvider } from '../../src/core/second-read.js';
import { REWRITE_SCHEMA, findingsIn, parseRewrites, rewritePrompt, rewriteTarget, ruleRewrites, vetRewrite, type Vetted } from '../../src/core/rewrite.js';
import { h, $, icon, ICONS } from './ui.js';
import { state } from './state.js';
import { runCheck, ai, report, lineNo, keyOf, rwEnd, rwStart, plural } from './checking.js';
import { listAnd } from './results-view.js';
import { item, useSpan } from './checklist.js';

// Suggest rewrites: the AI suggests, every rule checks each suggestion, and only what passes is offered.
export async function suggestRewrites(body: HTMLElement, f: Finding, done: () => void, members: Finding[], button: HTMLButtonElement) {
  body.querySelector('.suggest')?.remove();
  const panel = h('div', { class: 'suggest', role: 'region', 'aria-label': 'Suggested rewrites' });
  const status = h('p', { class: 'hint', role: 'status', 'aria-live': 'polite', tabindex: '-1' });
  panel.append(status);
  body.querySelector(':scope > .item-actions')?.before(panel);
  const key = ($('ai-key') as HTMLInputElement).value;
  const phraseMode = members.length > 1;
  const sample = SAMPLE_REWRITES[state.docId]?.[rewriteTarget(state.text, f, phraseMode).original];
  // With no key, rewrites written by the rules stand in: they take the promise out of the writer's own words.
  const byRules = !key.trim() && !sample ? ruleRewrites(rewriteTarget(state.text, f, phraseMode).original) : [];
  const keyNote = (): void => {
    panel.append(h('button', { type: 'button', class: 'button secondary small', onclick: () => {
      const d = document.querySelector<HTMLDetailsElement>('details.ai-read');
      if (d) d.open = true;
      $('ai-key').focus();
    } }, 'Go to the key box'));
  };
  if (!key.trim() && !sample && !byRules.length) {
    status.textContent = 'Suggested rewrites use your own AI key, the same one as the AI second read. Add it there, then press Suggest rewrites again.';
    keyNote();
    return;
  }
  const phrase = members.length > 1;
  const target = rewriteTarget(state.text, f, phrase);
  const base = runCheck(state.text);
  const problems = phrase ? [f] : findingsIn(target, base.findings);
  const rules = new Map(rulesInPlay(base, PACKS).map((r) => [r.id, r]));
  const { system, user } = rewritePrompt(state.text, target, problems.length ? problems : [f], rules, base.settings);
  button.disabled = true;
  status.textContent = 'Asking the AI for rewrites, then checking each one against every rule. This can take a minute.';
  let vetted: Vetted[];
  // On the examples with no key, sample rewrites written for this demo stand in for the AI. They still go through every rule.
  if (!key.trim() && sample) {
    vetted = sample.map((o) => vetRewrite(state.text, target, o, runCheck, base, problems.map((p) => p.match)));
    button.disabled = false;
    panel.append(h('p', { class: 'note' }, 'These sample rewrites were written for this example, so you can see how it works with no key. Each one was run through the rules just now. With your own key, the AI writes new ones for your copy.'));
  } else if (!key.trim()) {
    vetted = byRules.map((o) => vetRewrite(state.text, target, o, runCheck, base, problems.map((p) => p.match)));
    button.disabled = false;
    if (vetted.every((v) => v.status === 'held')) {
      status.textContent = 'The rules could not take the problem out of these words on their own. Suggested rewrites that keep your selling point use your own AI key, the same one as the AI second read.';
      keyNote();
      return;
    }
    panel.append(h('p', { class: 'note' }, 'These rewrites come from the rules, not an AI: they take the promise out of your own words, and each one was run through every rule just now. With your own AI key, you get rewrites that keep more of your selling point.'));
  } else try {
    const provider = ($('ai-provider') as HTMLSelectElement).value as SecondReadProvider['id'];
    const raw = await askModel(provider, key, ($('ai-model') as HTMLInputElement).value, system, user, REWRITE_SCHEMA, 'rewrites');
    vetted = parseRewrites(raw).slice(0, 5).map((o) => vetRewrite(state.text, target, o, runCheck, base, problems.map((p) => p.match)));
  } catch (e) {
    const msg = (e as Error).message;
    status.textContent = msg === TOOK_TOO_LONG
      ? 'The AI took too long, so it was stopped. Try again, or use Edit these words.'
      : `The AI did not answer: ${msg}. You can still use Edit these words.`;
    return;
  } finally {
    button.disabled = false;
  }
  const offered = vetted.filter((v) => v.status !== 'held');
  const held = vetted.filter((v) => v.status === 'held');
  status.textContent = offered.length
    ? `${plural(offered.length, 'rewrite', 'rewrites')} to choose from.${held.length ? ` ${plural(held.length, 'more was', 'more were')} held back because the rules did not pass ${held.length === 1 ? 'it' : 'them'}.` : ''}`
    : 'The AI did not come up with a rewrite the rules pass. Try again, or use Edit these words.';
  const diffView = (v: Vetted) =>
    h('p', { class: 'diff' }, ...v.diff.flatMap((d, i) => [
      i ? ' ' : '',
      d.kind === 'same' ? d.text : h(d.kind, {}, h('span', { class: 'visually-hidden' }, d.kind === 'del' ? 'removed: ' : 'added: '), d.text),
    ]));
  // What the rewrite leaves out of the original, apart from the flagged words and any names, so the writer can judge it.
  const punch = (v: Vetted) => (v.punch.lost.length ? `Leaves out: ${listAnd(v.punch.lost.slice(0, 6).map((w) => `"${w}"`))}${v.punch.lost.length > 6 ? ' and more' : ''}.` : 'Keeps every number and main word that was not flagged.');
  const card = (v: Vetted, i: number) => h(
    'li',
    { class: `option ${v.status}` },
    h('p', { class: 'option-head' }, h('strong', {}, `${v.status === 'held' ? 'Held back' : 'Option'} ${i + 1}`), ' ',
      h('span', { class: `badge ${v.status}` }, v.status === 'pass' ? 'Passes every rule' : v.status === 'fill' ? `Fill in ${listAnd(v.placeholders)} first` : 'Not offered')),
    diffView(v),
    v.keeps ? h('p', { class: 'hint' }, h('strong', {}, 'What it keeps: '), v.keeps) : null,
    punch(v) ? h('p', { class: 'hint' }, punch(v)) : null,
    v.status === 'held' ? h('p', { class: 'hint' }, v.reason ?? '') : null,
    v.status === 'pass'
      ? h('button', { type: 'button', class: 'button primary small', onclick: () => {
          if (!phrase) useSpan(f, target.start, target.end);
          for (const m of members) state.rewrites[keyOf(m)] = v.text;
          done();
        } }, 'Use this one')
      : v.status === 'fill'
        ? h('button', { type: 'button', class: 'button secondary small', onclick: () => {
            panel.remove();
            openRewrite(body, f, done, members, { start: target.start, end: target.end, value: v.text });
          } }, 'Fill it in')
        : null,
  );
  panel.append(h('ol', { class: 'options' }, ...offered.map(card)));
  if (held.length) panel.append(h('details', {}, h('summary', {}, `Held back (${held.length})`), h('ol', { class: 'options' }, ...held.map(card))));
  panel.append(h('p', { class: 'hint' }, 'Every option was run through the rules before it was shown. An AI can still get the tone or a fact wrong, so read it before you use it.'));
  status.focus();
}

export function openRewrite(body: HTMLElement, f: Finding, done: () => void, members: Finding[] = [f], span?: { start: number; end: number; value: string }) {
  const key = keyOf(f);
  body.querySelector('.rewrite')?.remove();
  const id = `rw-${key.replace(/[^a-z0-9]/gi, '-')}`;
  const area = h('textarea', { id, rows: span ? '3' : '2' });
  area.value = span?.value ?? state.rewrites[key] ?? f.match;
  const from = span?.start ?? rwStart(f);
  const to = span?.end ?? rwEnd(f);
  const original = (splitLines(state.text)[f.line] ?? '').slice(from, to);
  // Shows the whole sentence as it will read, so a rewrite never leaves stray words behind.
  const line = splitLines(state.text)[f.line] ?? '';
  const preview = h('p', { class: 'hint preview', 'aria-live': 'polite' });
  const showPreview = () => {
    preview.textContent = `It will read: ${line.slice(0, from)}${area.value.replace(/\n/g, ' ')}${line.slice(to)}`.trim();
  };
  area.addEventListener('input', () => { showPreview(); delete same.dataset.confirm; });
  showPreview();
  const same = h('p', { class: 'error', role: 'alert' });
  const box = h(
    'div',
    { class: 'rewrite' },
    h('label', { for: id }, members.length > 1 ? `Replace "${original}" in all ${members.length} places with:` : `Replace "${original}" with:`),
    area,
    preview,
    same,
    h(
      'div',
      { class: 'item-actions' },
      h('button', { type: 'button', class: 'button primary small', onclick: () => {
        const value = area.value.replace(/\n/g, ' ');
        // The same words again is not a fix, so it is not saved as one.
        if (value.trim() === original.trim()) {
          same.textContent = 'That is the same as the original. Change the words, or press Cancel.';
          area.focus();
          return;
        }
        // An empty box deletes the words, so it asks once before doing that.
        if (!value.trim() && same.dataset.confirm !== 'delete') {
          same.dataset.confirm = 'delete';
          same.textContent = `The box is empty, so this deletes "${original}". Press Save rewrite again to delete it, or type the new words.`;
          area.focus();
          return;
        }
        if (/\[[^\]\n]{1,40}\]/.test(value)) {
          same.textContent = 'Fill in the words in [square brackets] with your real facts first.';
          area.focus();
          return;
        }
        if (span) useSpan(f, span.start, span.end);
        for (const m of members) state.rewrites[keyOf(m)] = value;
        done();
      } }, 'Save rewrite'),
      h('button', { type: 'button', class: 'button ghost small', onclick: () => {
        box.remove();
        body.querySelector<HTMLButtonElement>(':scope > .item-actions button')?.focus();
      } }, 'Cancel'),
    ),
    h('p', { class: 'hint' }, 'FairPromo checks your rewrite straight away. It shows as a tracked change in the Word file.'),
  );
  // Escape closes the box, the same as Cancel, and puts focus back on the button that opened it.
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    box.querySelector<HTMLButtonElement>('.item-actions .ghost')?.click();
  });
  body.querySelector(':scope > .item-actions')?.before(box);
  area.focus();
  area.select();
}

export async function copyText(text: string, button: HTMLButtonElement, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    button.replaceChildren(icon(ICONS.check), 'Copied');
  } catch {
    button.textContent = 'Select the text and copy it by hand';
  }
  setTimeout(() => button.replaceChildren(icon(ICONS.copy), label), 2500);
}

export function renderReadability() {
  const r = report.readability;
  const hard = r.hardSentences.length
    ? [h('ul', {}, ...r.hardSentences.map((s) => h('li', {}, `Line ${lineNo(s.line)} has a ${s.words}-word sentence. Try splitting it.`)))]
    : [];
  // One line by default. The method and any long sentences sit one click away.
  $('readability').replaceChildren(
    h(
      'details',
      {},
      h('summary', {}, h('span', {}, r.tooShort ? h('strong', {}, `Reading ease: ${r.label}.`) : h('strong', {}, `Reading ease: ${r.score} out of 100.`), r.tooShort ? '' : ' ', r.tooShort ? '' : h('span', { class: 'read-label' }, `${r.label}.`))),
      h('p', {}, `Sentences average ${r.averageSentenceLength} words.`),
      ...hard,
      h('p', { class: 'hint' }, `Flesch reading ease${state.settings.countries.includes('GB') ? ', a guide for the FCA Consumer Duty expectation that people understand what they are sent' : ''}. It measures sentence and word length only, not whether a claim is fair. It is a guide, not a rule.`),
    ),
  );
}
