// The results: the summary at the top and the copy with each problem marked.
import { check, COUNTRY_PACKS, countryLabel, insertAfterLine, PACKS, ruleApplies, splitLines } from '../../src/core/index.js';
import { PRODUCT_LABELS, PRODUCTS, type Finding, type Product } from '../../src/core/types.js';
import { runOnEnd, type Checked } from '../../src/core/room.js';
import { h, $, icon, SEV, store, typePhrase, AUDIENCES } from './ui.js';
import { state } from './state.js';
import { usFirm, gapWords, reportGaps, notFullyChecked, renderLongNotes, runCheck, withAi, report, fixed, buildFixed, isFixed, raisedByFixes, keyOf, activeFindings, sevRank, isInline, rwEnd, rwStart, ordered, effectiveReport, notEnglish, dismissedCount, openFindings, setReport, setFixed } from './checking.js';
import { goTo } from './steps.js';
import { cardsOf, openItem, renderChecklist, item } from './checklist.js';
import { renderReadability } from './rewrites.js';
import { renderSignoff, keepWork } from './signoff.js';

// ---------- Rendering ----------

// Wording marked as approved by compliance is remembered on this device. It is never skipped
// silently: the item still shows, says when it was marked, and a person chooses to skip it again.
export interface Approved { ruleId: string; words: string; date: string }
export let approved = store<Approved[]>('approved', []);
export const setApproved = (v: Approved[]) => { approved = v; };
export const APPROVED_REASON = 'Compliance has approved this wording';
export const norm = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();
export const approvalFor = (f: Finding) => approved.find((a) => a.ruleId === f.ruleId && a.words === norm(f.match));

export function rerun() {
  setReport(withAi(runCheck(state.text)));
  renderResults();
  void renderSignoff();
}

export function renderResults() {
  setFixed(buildFixed());
  renderHead();
  renderDoc();
  renderChecklist();
  renderReadability();
  keepWork();
}

export const rulesRun = () =>
  PACKS.filter((p) => report.packs.includes(p.id)).reduce((n, p) => n + p.rules.filter((r) => ruleApplies(r, report.settings, report.products)).length, 0);
export const REPO = 'https://github.com/growth-marketer-builds/fairpromo';

export function listAnd(items: string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : (items[0] ?? '');
}

export function settingsSentence() {
  const s = state.settings;
  const aud = AUDIENCES.find((a) => a[0] === s.audience)?.[1].toLowerCase() ?? s.audience;
  const firmNote = usFirm === 'adviser' ? ' (as an investment adviser)' : usFirm === 'broker' ? ' (as a broker-dealer)' : ' (adviser and broker-dealer rules)';
  const names = [...new Set(s.countries.map((c) => (COUNTRY_PACKS[c]?.includes('eu-mica') ? 'the European Union' : c === 'US' ? countryLabel(c) + firmNote : countryLabel(c))))];
  const places = listAnd(names);
  // One product reads in full ("investments and funds"); several read short, so the list never doubles up its "and".
  const SHORT: Record<Product, string> = { investments: 'investments', crypto: 'crypto', savings: 'savings', payments: 'payments', credit: 'credit' };
  const about =
    report.products.length < PRODUCTS.length
      ? ` about ${report.products.length === 1 ? PRODUCT_LABELS[report.products[0]!] : listAnd(report.products.map((p) => SHORT[p]))}`
      : s.products?.length
        ? ''
        : ' about any product, since the copy names none, so every product’s rules ran';
  return `Checked as ${typePhrase(s.contentType)}${about} for ${aud} in ${places || 'no country'}.`;
}

// A rough guess at copy in another language: common small words from other European languages
// outnumber English ones, or most letters are outside the Latin alphabet, or the copy has accented
// letters and not one common English word. Terse English ad copy passes.
const EN_WORDS = new Set('the and or of to in on for with is are be was it you your our we this that at by from can will not no get all more now today up per a an'.split(' '));
const OTHER_WORDS = new Set(
  ('och med utan för idag att det är inte vår din ikke uden uten til jeg og på dag ' +
    'de la el los las y con para por del que una ya sin hoy ahora tu su nuestro le les des et du pour avec sur est sans dès aujourd votre vos nous ' +
    'der die das und mit für ist nicht ein eine zu von ohne bei uns jetzt ihr ihre sie wir auf noch ' +
    'os do da em com sem hoje seu sua você nosso não ' +
    'il di che per gli con senza oggi nostro ' +
    'het een van voor met zonder bij nu uw ons ' +
    'się nie na jest bez dla już twoje')
    .split(' '),
);
function looksEnglish(text: string): boolean {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length >= 2 && letters.filter((c) => !/[a-zà-ÿ]/i.test(c)).length / letters.length > 0.5) return false;
  if (letters.length >= 6 && letters.filter((c) => !/[a-zà-ÿ]/i.test(c)).length / letters.length > 0.3) return false;
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const english = words.filter((w) => EN_WORDS.has(w)).length;
  const other = words.filter((w) => OTHER_WORDS.has(w)).length;
  if (other >= 2 && other > english) return false;
  if (words.length >= 3 && english === 0 && (other >= 1 || /[^\x00-\x7f£€¥’‘“”\u2013\u2014•…]/.test(text.replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, '')))) return false;
  return true;
}

/**
 * A return figure or a "will earn" line that is still in the copy after every flag is fixed. The rules
 * passed it, but a warning added next to a promise does not make the promise fair, so the page does not
 * say "Ready for review" while one is there.
 */
function promiseLeft(text: string): string {
  if (/\b(?:will|shall|is\s+going\s+to|are\s+going\s+to)\s+(?:earn|make|grow|double|triple|return|pay\s+you|beat)\b/i.test(text)) return '"will" line';
  if (/\d+(?:\.\d+)?\s?%[^.\n]{0,40}?\b(?:returns?|yields?|growth|gains?|a\s+year|per\s+year|p\.?a\.?|a\s+month|a\s+week)\b|\b(?:returns?|yields?|gains?)\s+of\s+(?:up\s+to\s+)?\d+(?:\.\d+)?\s?%/i.test(text)) return 'return figure';
  return '';
}

// The character limit for a LinkedIn post. A standard post on X allows 280.
const LINKEDIN_POST = 3000;
function renderHead() {
  const eff = effectiveReport();
  // Counted in cards, as the list shows them: the same words flagged many times are one thing to fix.
  const cards = cardsOf(ordered(eff.findings));
  const n = cards.length;
  const done = cards.filter((c) => c.every(isFixed)).length;
  const left = n - done + raisedByFixes().length;
  const byHand = cards.filter((c) => c.every(isFixed) && c[0]!.alsoCheck).length;
  const serious = cards.filter((c) => c[0]!.severity !== 'low').length;
  const gaps = reportGaps();
  const partial = notFullyChecked();
  const dismissedN = dismissedCount();
  $('s3-h').textContent = notEnglish()
    ? 'Not checked: this copy is not in English'
    : n === 0 && dismissedN
      ? `0 open, ${dismissedN} dismissed by you${partial ? '. Not fully checked.' : ''}`
    : n === 0
      ? partial
        ? gaps.length
          ? `Not fully checked: FairPromo has ${gapWords(gaps)}`
          : 'Not fully checked. Read what was left out first.'
        : 'No issues found by FairPromo'
      : left === 0
        ? partial
          ? `All ${n} fixed, but not fully checked`
          : byHand
            ? `All ${n} fixed. Check ${byHand} by hand, then send for review.`
            : promiseLeft(fixed.text)
              ? `All ${n} fixed. Read the ${promiseLeft(fixed.text)} once more, then send for review.`
              : `All ${n} fixed. Ready for review.`
        : done || left !== n
          ? `${left} left to fix`
          : serious === 0
            ? `Nothing to fix. ${n} thing${n === 1 ? '' : 's'} to check.`
            : `${n} thing${n === 1 ? '' : 's'} to fix before you send this`;
  // A visible running total, so progress feels like progress.
  const progress = $('progress');
  progress.hidden = n === 0 || left === 0 && done === 0;
  progress.replaceChildren(
    h('progress', { max: String(done + left), value: String(done), 'aria-label': 'Fixes done' }),
    h('span', {}, `${done} of ${done + left} done`),
  );
  const chars = [...fixed.text].length;
  const social = ['social-post', 'influencer-post'].includes(state.settings.contentType);
  const texted = state.settings.contentType === 'app-message';
  // Length only matters where a platform cuts the post off: 280 on X, 160 in a single text.
  const limit = social ? 280 : texted ? 160 : 0;
  const count = $('char-count');
  const over = limit > 0 && chars > limit;
  const withFixes = fixed.text !== state.text ? ' with your fixes' : '';
  count.hidden = !limit;
  count.className = over ? 'over' : '';
  count.textContent = limit ? `${chars.toLocaleString()} characters${withFixes}.` : '';
  // Too long for X sits in the fix list, where people look, not only in the small print under the copy.
  const lengthNote = $('length-note');
  lengthNote.hidden = !over;
  lengthNote.replaceChildren(
    ...(over
      ? [
          h('span', { class: 'also-label' }, 'Also check'),
          ...(texted
            ? [
                h('span', { class: 'item-title' }, `This message is ${chars.toLocaleString()} characters${withFixes}. A single text allows 160, so it would arrive in parts.`),
                h('span', { class: 'length-advice' }, 'Phones and app alerts show only the first part. Keep any warning in it, and shorten your own words, not the warning.'),
              ]
            : [
                h(
                  'span',
                  { class: 'item-title' },
                  chars <= LINKEDIN_POST
                    ? `This post is ${chars.toLocaleString()} characters${withFixes}. A standard post on X allows 280. A LinkedIn post allows up to 3,000.`
                    : `This post is ${chars.toLocaleString()} characters${withFixes}. That is over the limit for a standard post on X (280) and for a LinkedIn post (3,000).`,
                ),
                h(
                  'span',
                  { class: 'length-advice' },
                  chars <= LINKEDIN_POST
                    ? 'On LinkedIn only the opening lines show before \u201Csee more\u201D. Keep any warning at the start, and shorten your own words, not the warning.'
                    : 'Split it into a shorter post, or move the detail to a linked page. Keep any warning in the post itself, and shorten your own words, not the warning.',
                ),
              ]),
        ]
      : []),
  );
  $('mark-hint').hidden = !openFindings().some(isInline);
  $('copy-fixed').hidden = fixed.text === state.text;
  $('settings-summary').replaceChildren(
    `${settingsSentence()} ${rulesRun()} of ${PACKS.reduce((n, p) => n + p.rules.length, 0)} rules apply to this copy. `,
    h('button', { type: 'button', onclick: () => goTo(2) }, 'Change', h('span', { class: 'visually-hidden' }, ' these answers')),
  );
  $('image-note').hidden = !state.hasImages;
  // When the engine finds no English at all it says so in the coverage note, so this one is not shown twice.
  $('lang-note').hidden = report.language === 'none' || looksEnglish(state.text);
  // Say plainly what was not checked, so a clean result is never read as a clean bill of health.
  const crypto = /\b(?:crypto\w*|bitcoin|BTC|ethereum|ETH|solana|SOL|tokens?|stablecoins?|memecoins?|altcoins?|DeFi|staking)\b/i.test(state.text);
  // The engine names places and products with no rules. The notes below add what each pack leaves out.
  const notes: string[] = [...report.notCovered];
  const has = (code: string) => state.settings.countries.includes(code);
  if (crypto && has('US')) notes.push('FairPromo has no crypto-specific US rules yet. Only the general SEC and FINRA rules ran on the crypto claims.');
  const fund = /\b(?:funds?|ETFs?|unit\s+trusts?)\b/i.test(state.text);
  if (has('HK') && !crypto && !fund && report.products.includes('investments')) notes.push('The Hong Kong pack covers funds and crypto platforms only, so other products were not checked.');
  if (has('CA') && !crypto && report.products.includes('investments')) notes.push('The Canada pack uses the mutual fund dealer rules, so rules for investment dealers were not checked.');
  $('coverage-note').hidden = notes.length === 0;
  $('coverage-note').replaceChildren(...(notes.length ? [h('strong', {}, partial && !notEnglish() ? 'Not fully checked. ' : 'Not checked. '), notes.join(' ')] : []));
  renderLongNotes();
}

const shownAdded = new Set<string>();
function renderDoc() {
  const doc = $('doc');
  doc.replaceChildren();
  const lines = splitLines(state.text);
  // Problems your fixes have cleared stop being marked, so the copy shows only what is left.
  const inline = activeFindings().filter((f) => isInline(f) && (!isFixed(f) || state.rewrites[keyOf(f)] !== undefined));
  // Text you asked FairPromo to add shows in place, marked as added.
  const added = activeFindings().filter((f) => f.insert && state.added[keyOf(f)]);
  // A missing warning shows as a dashed gap where it belongs, until it is added. Selecting it opens its fix.
  const missing = activeFindings().filter((f) => f.missing && !state.added[keyOf(f)] && !isFixed(f));
  const addedAfter = (at: number) => {
    for (const f of added) {
      if (insertAfterLine(f, splitLines(state.text)[0]) === at) {
        // Text added a moment ago settles into place once. Later redraws leave it still.
        const fresh = !shownAdded.has(keyOf(f));
        shownAdded.add(keyOf(f));
        doc.append(h('li', { class: fresh ? 'added fresh' : 'added' }, h('span', { class: 'visually-hidden' }, 'Added: '), h('span', { class: 'line' }, h('ins', {}, f.insert ?? ''))));
      }
    }
    for (const f of missing) {
      if (insertAfterLine(f, splitLines(state.text)[0]) === at) {
        doc.append(
          h(
            'li',
            { class: `missing-here ${SEV[f.severity].cls}` },
            h('button', { type: 'button', onclick: () => openItem(keyOf(f)) }, h('b', {}, 'Missing here: '), h('span', {}, f.plain)),
          ),
        );
      }
    }
  };
  addedAfter(-1);

  lines.forEach((text, i) => {
    const body = h('span', { class: 'line' });
    const onLine = inline.filter((f) => f.line === i);
    const rewrites = onLine.filter((f) => state.rewrites[keyOf(f)] !== undefined);
    // Strongest severity per character, so overlapping findings show as one mark.
    const owner: (Finding | undefined)[] = Array.from({ length: text.length }, () => undefined);
    for (const f of onLine) {
      for (let c = f.start; c < Math.min(runOnEnd(text, f.start, f.end), text.length); c++) {
        const cur = owner[c];
        if (!cur || sevRank(f.severity) > sevRank(cur.severity)) owner[c] = f;
      }
    }
    let c = 0;
    while (c < text.length) {
      const rw = rewrites.find((f) => rwStart(f) === c);
      if (rw) {
        body.append(h('del', {}, text.slice(rwStart(rw), rwEnd(rw))), h('ins', {}, state.rewrites[keyOf(rw)] ?? ''));
        c = Math.max(rwEnd(rw), c + 1);
        continue;
      }
      // Touching or overlapping problems read as one phrase, so they get one mark, led by the strongest.
      let o = owner[c];
      let end = c + 1;
      while (end < text.length && (o ? !!owner[end] : !owner[end]) && !rewrites.some((f) => rwStart(f) === end)) {
        const next = owner[end];
        if (o && next && sevRank(next.severity) > sevRank(o.severity)) o = next;
        end++;
      }
      const chunk = text.slice(c, end);
      if (o) {
        const key = keyOf(o);
        body.append(
          h(
            'mark',
            {
              class: SEV[o.severity].cls,
              tabindex: '0',
              role: 'button',
              'aria-label': `${SEV[o.severity].word}: ${o.title}. Words: ${chunk}`,
              onclick: () => openItem(key),
              onkeydown: (e: Event) => {
                const k = (e as KeyboardEvent).key;
                if (k === 'Enter' || k === ' ') {
                  e.preventDefault();
                  openItem(key);
                }
              },
            },
            // The icon stays on the same line as the first word.
            h('span', { class: 'nw' }, icon(SEV[o.severity].shape, 'icon', true), chunk.split(/(?<=\S)(?=\s)/)[0] ?? chunk),
            chunk.slice((chunk.split(/(?<=\S)(?=\s)/)[0] ?? chunk).length),
          ),
        );
      } else body.append(chunk);
      c = end;
    }
    // A blank line is a gap between paragraphs, not a numbered line.
    doc.append(text.trim() ? h('li', {}, body) : h('li', { class: 'blank', 'aria-hidden': 'true' }));
    addedAfter(i);
  });
}
