// Reading the settings, running the check, what could not be checked, fixes and what is left to do.
import { applyFixes, check, coverageGaps, effectiveProducts, insertAfterLine, PACKS, packsForCountries, splitLines, COUNTRY_PACKS, countryLabel, type CoverageGap } from '../../src/core/index.js';
import { PRODUCT_LABELS, PRODUCTS, type CheckSettings, type ContentType, type Finding, type Product, type Report, type Severity } from '../../src/core/types.js';
import { h, $, SEV, store, norm, listAnd, readChecked, typePhrase, AUDIENCES } from './ui.js';
import { state, PRODUCT_NONE } from './state.js';

export function readProducts() {
  state.productsTouched = true;
  state.settings.products = readChecked('product') as Product[];
  $('product-hint').textContent = state.settings.products.length ? '' : PRODUCT_NONE;
  renderCoverageWarn();
}

// A US investment adviser follows the SEC Marketing Rule, a broker-dealer follows FINRA Rule 2210.
export type UsFirm = 'both' | 'adviser' | 'broker';
export const PACKS_NOTE = 'FairPromo has rules for these places so far.';
export let usFirm: UsFirm = store<UsFirm>('usFirm', 'both');
export const setUsFirm = (v: UsFirm) => { usFirm = v; };
function runSettings(): CheckSettings {
  const s = state.settings;
  const all = packsForCountries(s.countries, PACKS.map((p) => p.id));
  const drop = usFirm === 'adviser' ? 'us-finra' : usFirm === 'broker' ? 'us-sec' : '';
  return { ...s, packs: all.filter((p) => p !== drop) };
}
const COVERS: [string, string][] = [['uk-fca/crypto-warning-wording', 'uk-fca/crypto-risk-warning']];

// ---------- What could not be checked ----------

// A market or a product with no rules is never shown as a pass: the page says "Not fully checked" and names both,
// on the questions step before the check and on the result after it.
function gapsFor(text: string, settings: CheckSettings, packIds: string[], products?: Product[]): CoverageGap[] {
  return coverageGaps(PACKS.filter((p) => packIds.includes(p.id)), settings, products ?? effectiveProducts(text, settings));
}
const listOr = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}` : (items[0] ?? ''));
/** "no UK rules for savings and bank accounts", "no rules for Japan". */
export function gapWords(gaps: CoverageGap[]): string {
  return listAnd(gaps.map((g) => (g.kind === 'none' ? `no rules for ${g.place}` : `no ${g.place} rules for ${listOr(g.products.map((p) => PRODUCT_LABELS[p]))}`)));
}
export const reportGaps = () => gapsFor(state.text, report.settings, report.packs, report.products);
export const notFullyChecked = () => report.notCovered.length > 0;
// Lines about money that no rule matched. A draft with any of them is never called clean: it is "Not fully read".
export const unreadLines = () => (notEnglish() ? [] : report.unread ?? []);
export const unreadSentence = () => {
  const n = unreadLines().length;
  return `No rule matched ${n === 1 ? 'one line' : `${n} lines`} about money, so FairPromo has not fully read ${n === 1 ? 'it' : 'them'}. Have a person or the AI second read look before it goes out.`;
};
/** One plain sentence on what was left out, naming the market and the product. */
export function gapSentence(): string {
  const gaps = reportGaps();
  return gaps.length ? `FairPromo has ${gapWords(gaps)} yet, so only its general checks ran.` : report.notCovered.join(' ');
}
// On the questions step, before the check runs.
export function renderCoverageWarn() {
  const warn = $('coverage-warn');
  if (!state.settings.countries.length) {
    warn.hidden = true;
    return;
  }
  const run = runSettings();
  const gaps = gapsFor(state.text, run, run.packs ?? []);
  warn.hidden = gaps.length === 0;
  warn.replaceChildren(
    ...(gaps.length
      ? [h('strong', {}, 'Not fully checked. '), `FairPromo has ${gapWords(gaps)} yet. Only its general checks will run, so the result will be marked Not fully checked.`]
      : []),
  );
}

// ---------- Very long copy ----------

export const LONG_COPY = 15000;
// Past this, the page would take too long to check and show, so it asks for the copy in pieces.
const MAX_COPY = 50000;
export const tooLong = () => state.text.length > MAX_COPY;
export const TOO_LONG = `This is over ${MAX_COPY.toLocaleString('en-GB')} characters, more than FairPromo checks in one go. Split it into pieces, such as one email, page or script each, and check them one at a time.`;
// The words stay the same as the paste grows, so a screen reader says them once, not on every key.
export function renderLongNotes() {
  const long = state.text.length > LONG_COPY;
  for (const id of ['long-note', 'long-note-3']) {
    $(id).hidden = !long;
    $(id).textContent = tooLong()
      ? TOO_LONG
      : long
        ? `This is a long piece, over ${LONG_COPY.toLocaleString('en-GB')} characters. FairPromo checks all of it and groups repeated problems into one card. One piece at a time gives the best result.`
        : '';
  }
}
// Run the packs, then tidy the result for this page: one card per problem, and the FINRA
// "name the member firm" reminder only for people who said they are a broker-dealer.
export function runCheck(text: string): Report {
  return tidy(check(text, PACKS, runSettings()));
}
// The optional AI second read. Its extra findings belong to the piece it read. When the copy changes,
// each one stays only while the words it pointed at are still on that line.
export let ai: { docId: string; findings: Finding[]; provider: string } | null = null;
export const setAi = (v: { docId: string; findings: Finding[]; provider: string } | null) => { ai = v; };
export function withAi(r: Report): Report {
  if (!ai || ai.docId !== state.docId) return r;
  const lines = splitLines(state.text);
  const keep = ai.findings.filter(
    (f) => (f.line < 0 || lines[f.line]?.slice(f.start, f.end) === f.match) && !r.findings.some((x) => x.ruleId === f.ruleId && (x.line === f.line || x.line < 0)),
  );
  if (!keep.length) return r;
  const findings = [...r.findings, ...keep];
  const counts = { high: 0, medium: 0, low: 0 };
  for (const f of findings) counts[f.severity]++;
  return { ...r, findings, counts };
}
export function tidy(r: Report): Report {
  const kept: Finding[] = [];
  for (const f of r.findings) {
    if (f.ruleId === 'us-finra/member-name' && usFirm !== 'broker') continue;
    const same = kept.find((k) => k.pack !== f.pack && !k.missing && !f.missing && k.line >= 0 && k.line === f.line && k.start === f.start && k.end === f.end);
    if (same) {
      same.also = [...(same.also ?? []), { ruleId: f.ruleId, title: f.title, source: f.source }];
      const rank = (x: Severity) => ['low', 'medium', 'high'].indexOf(x);
      if (rank(f.severity) > rank(same.severity)) same.severity = f.severity;
      continue;
    }
    kept.push({ ...f });
  }
  // A reworded crypto warning and a missing crypto warning are one problem with one fix (swap in
  // the exact wording), so they show as one card. Both rules still run and both stay cited.
  for (const [shown, folded] of COVERS) {
    const keep = kept.find((k) => k.ruleId === shown);
    const i = kept.findIndex((k) => k.ruleId === folded);
    if (!keep || i < 0) continue;
    const [f] = kept.splice(i, 1);
    keep.also = [...(keep.also ?? []), { ruleId: f!.ruleId, title: f!.title, source: f!.source }];
    // Swap in the full prescribed text, link line included, so the one fix covers both rules.
    if (f!.insert) keep.insert = f!.insert;
    if (f!.alsoCheck) keep.alsoCheck = f!.alsoCheck;
  }
  const counts = { high: 0, medium: 0, low: 0 };
  for (const f of kept) counts[f.severity]++;
  return { ...r, findings: kept, counts };
}
// Credit promotions follow their own rules, which FairPromo does not cover yet.
export let report: Report = withAi(runCheck(state.text));
export const setReport = (v: Report) => { report = v; };

// The writer's fixes (rewrites and added warnings) applied to the copy, and the copy checked again,
// so the page can say honestly which problems are now cleared.
export interface Fixed {
  text: string;
  lineMap: number[];
  report: Report;
}
export let fixed: Fixed = { text: '', lineMap: [], report };
export const setFixed = (v: Fixed) => { fixed = v; };

export function buildFixed(): Fixed {
  const first = splitLines(state.text)[0];
  // An added warning stays only while the copy still needs it: rewrite away the 18% claim, and the past-performance
  // warning added for it goes too, so it is never left behind on its own.
  const edited = applyFixes(state.text, revisions(), []).text;
  const needs = edited === state.text ? report : runCheck(edited);
  const adds = activeFindings()
    .filter((f) => f.insert && state.added[keyOf(f)] && (!f.missing || needs.findings.some((x) => x.ruleId === f.ruleId && x.missing)))
    .map((f) => ({ after: insertAfterLine(f, first), text: f.insert ?? '' }));
  const { text, lineMap } = applyFixes(state.text, revisions(), adds);
  return { text, lineMap, report: text === state.text ? report : runCheck(text) };
}

export function isFixed(f: Finding) {
  if (f.ai) {
    if (f.missing) return !!state.added[keyOf(f)];
    if (fixed.text === state.text) return false;
    const now = splitLines(fixed.text)[fixed.lineMap[f.line] ?? -1] ?? '';
    return !now.toLowerCase().includes(f.match.toLowerCase());
  }
  if (fixed.report === report) return false;
  const same = fixed.report.findings.filter((x) => x.ruleId === f.ruleId);
  return isInline(f) ? !same.some((x) => sameSpot(f, x)) : same.length === 0;
}
// The same words on the same line, so rewriting one of two problems on a line counts as fixing that one.
const sameSpot = (f: Finding, x: Finding) => x.line === fixed.lineMap[f.line] && norm(x.match) === norm(f.match);
// A problem in the fixed copy is new unless an original finding of the same rule flagged the same
// words on the same line (or, for a missing warning, anywhere). So a rewrite that brings in fresh risky words on
// another rule's line is flagged straight away, even when that rule fired elsewhere in the copy.
export function raisedByFixes() {
  if (fixed.report === report) return [];
  return fixed.report.findings.filter(
    (x) => !report.findings.some((f) => f.ruleId === x.ruleId && (!isInline(f) || !isInline(x) || sameSpot(f, x))),
  );
}
// Where each new problem sits in the original copy, for the Word file, which is built on the original with tracked changes.
export function raisedOnOriginal() {
  return raisedByFixes().map((finding) => {
    const at = fixed.lineMap.findIndex((l) => l === finding.line);
    const before = fixed.lineMap.reduce((best, l, i) => (l !== undefined && l <= finding.line ? i : best), 0);
    return { line: finding.line < 0 ? 0 : at >= 0 ? at : before, finding };
  });
}
export const actedOn = (f: Finding) => state.rewrites[keyOf(f)] !== undefined || !!state.added[keyOf(f)];

// A best guess at what the copy is, so most people never have to touch the first question.
export function guessType(text: string): ContentType | undefined {
  if (/^\s*subject\s*:/im.test(text)) return 'email';
  if (/(?:^|\s)#ad\b|paid\s+partnership|\bgifted\b/i.test(text)) return 'influencer-post';
  if (/for immediate release|notes to editors|media (?:contact|enquiries)|press release/i.test(text)) return 'press-release';
  if (/^\s*(?:VO|V\/O|voice-?over|narrator|host|presenter|SFX|music|super|on screen)\s*:|^\s*\[(?:scene|music|sfx|cut to|open on)|^\s*(?:INT|EXT)\.\s/im.test(text)) return 'video-script';
  if (/\b(?:webinar|seminar|roundtable|fireside chat|live (?:session|q&a|event))\b/i.test(text)) return 'event';
  if (/\b(?:reply|text|txt)\s+stop\b|\bstop\s+to\s+(?:opt|unsub|end)/i.test(text)) return 'app-message';
  if (/\bfaqs?\b|frequently asked/i.test(text) || (text.match(/\?\s*$/gm) ?? []).length >= 3) return 'faq';
  if (text.length <= 700 && /(?:^|\s)[#@]\w/.test(text)) return 'social-post';
  return undefined;
}
// The copy panel numbers only lines with words on them, so every "Line N" here matches the number you see.
export function lineNo(i: number): number {
  return splitLines(state.text)
    .slice(0, i + 1)
    .filter((t) => t.trim()).length;
}
export const keyOf = (f: Finding) => `${f.ruleId}@${f.line}:${f.start}`;
export const activeFindings = () => report.findings.filter((f) => !(keyOf(f) in state.dismissed));
export const sevRank = (s: Severity) => (s === 'high' ? 3 : s === 'medium' ? 2 : 1);
export const isInline = (f: Finding) => !f.missing && f.line >= 0 && f.end > f.start;
// A swap of prescribed wording replaces the rest of the sentence, so no stray words are left behind.
export const rewriteEnds: Record<string, number> = {};
export const rwEnd = (f: Finding) => rewriteEnds[keyOf(f)] ?? f.end;
// A suggested rewrite replaces the whole sentence, so it can start before the flagged words.
export const rewriteStarts: Record<string, number> = {};
export const rwStart = (f: Finding) => rewriteStarts[keyOf(f)] ?? f.start;
export function sentenceEnd(line: string, from: number) {
  const m = /[.!?](?=\s|$)/.exec(line.slice(from));
  return m ? from + m.index + 1 : line.length;
}

// Most serious first, then top to bottom through the copy, so the list is a running order.
export function ordered(findings: Finding[]) {
  return [...findings].sort((a, b) => sevRank(b.severity) - sevRank(a.severity) || a.line - b.line || a.start - b.start);
}

export const uniqBy = <T,>(xs: T[], by: (x: T) => string) => xs.filter((x, i) => xs.findIndex((y) => by(y) === by(x)) === i);
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// The opening sentence of a summary for the draft with the writer's fixes in it.
export function draftLead(): string {
  const open = openFindings();
  const fixedN = activeFindings().filter(isFixed).length;
  const c = { high: 0, medium: 0, low: 0 };
  for (const f of open) c[f.severity]++;
  const dismissedN = dismissedCount();
  if (notEnglish()) return report.summary;
  return (
    (open.length === 0 && dismissedN
      ? `0 open, ${dismissedN} dismissed by you.${notFullyChecked() ? ` Not fully checked. ${gapSentence()}` : ''}`
      : open.length === 0
      ? notFullyChecked()
        ? `Not fully checked. ${gapSentence()} The checks that ran have nothing left open in this draft.`
        : unreadLines().length
        ? `Not fully read. ${unreadSentence()}`
        : 'No open issues found by FairPromo in this draft.'
      : `FairPromo found ${plural(open.length, 'open issue', 'open issues')} in this draft: ${c.high} must fix, ${c.medium} should fix and ${c.low} to check.`) +
    (fixedN ? ` ${plural(fixedN, 'other was', 'others were')} fixed in this draft and ${fixedN === 1 ? 'is' : 'are'} marked "Fixed in this draft".` : '')
  );
}

export function effectiveReport(lead?: string): Report {
  const findings = activeFindings();
  const counts = { high: 0, medium: 0, low: 0 };
  for (const f of findings) counts[f.severity]++;
  const n = findings.length;
  const dismissed = report.findings.length - n;
  const summary =
    (lead ??
      (notEnglish()
        ? report.summary
        : n === 0 && dismissed
        ? `0 open, ${dismissed} dismissed by you.${notFullyChecked() ? ` Not fully checked. ${gapSentence()}` : ''}`
        : n === 0
        ? notFullyChecked()
          ? `Not fully checked. ${gapSentence()}`
          : unreadLines().length
          ? `Not fully read. ${unreadSentence()}`
          : 'No issues found by FairPromo in the packs that ran.'
        : `FairPromo found ${n} possible issue${n === 1 ? '' : 's'}: ${counts.high} must fix, ${counts.medium} should fix and ${counts.low} to check.`)) +
    (dismissed
      ? ` Dismissed by the writer: ${report.findings
          .filter((f) => keyOf(f) in state.dismissed)
          .map((f) => `${f.title} (${state.dismissed[keyOf(f)]})`)
          .join('; ')}.`
      : '') +
    // The reviewer sees what it was checked against, so nobody has to ask which market or audience.
    ` ${settingsSentence()}`;
  return { ...report, findings, counts, summary, ...(dismissed ? { dismissed } : {}) };
}
/** True when the copy is not in English, which is all the rules read, so it was not checked. */
export const notEnglish = () => report.language === 'none';
export const dismissedCount = () => report.findings.length - activeFindings().length;

// What a reviewer signs off: the copy with the writer's fixes in it, and what is still open in it.
export function openFindings() {
  return [...activeFindings().filter((f) => !isFixed(f)), ...raisedByFixes()];
}
/** Counts in cards, as the list shows them, so every count on the page and in the record agrees. */
export function cardCounts(findings: Finding[]) {
  const counts = { high: 0, medium: 0, low: 0 };
  for (const c of cardsOf(ordered(findings))) counts[c[0]!.severity]++;
  return counts;
}
export function signoffReport(): Report {
  const findings = openFindings();
  return { ...effectiveReport(), findings, counts: cardCounts(findings) };
}

// One numbered list of every change still open, to paste into an email, a ticket or a brief,
// so the writer gets a single set of amends instead of a different set from each reviewer.
export function amendsText(): string {
  const open = ordered(openFindings());
  const gapLine = notFullyChecked() ? [`Not fully checked: ${gapSentence()}`] : [];
  if (!open.length) return [...gapLine, `No open changes in the checks that ran. ${settingsSentence()}`].join('\n');
  const lines = open.map((f, i) => {
    const where = f.line >= 0 && !f.missing ? `Line ${lineNo(f.line)}, "${f.match}": ` : '';
    return `${i + 1}. ${SEV[f.severity].word}. ${where}${f.title}. ${f.plain} (${f.source.citation}, ${f.source.url})`;
  });
  return [`Changes to make, most serious first (checked by FairPromo on ${new Date().toISOString().slice(0, 10)}):`, ...lines, '', ...gapLine, settingsSentence(), 'An aid for the person who approves the copy, not a replacement for them.'].join('\n');
}

// Wording marked as approved by compliance is remembered on this device. It is never skipped
// silently: the item still shows, says when it was marked, and a person chooses to skip it again.
export interface Approved { ruleId: string; words: string; date: string }
export let approved = store<Approved[]>('approved', []);
export const setApproved = (v: Approved[]) => { approved = v; };
export const APPROVED_REASON = 'Compliance has approved this wording';
export const approvalFor = (f: Finding) => approved.find((a) => a.ruleId === f.ruleId && a.words === norm(f.match));

/** The settings the check ran with, in one sentence. */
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

/** Findings grouped into cards: the same rule on the same words, and rules on overlapping words. */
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

/** The rewrites the writer kept, as edits to the copy. */
export function revisions() {
  return activeFindings()
    .filter((f) => isInline(f) && state.rewrites[keyOf(f)] !== undefined)
    .map((f) => ({ line: f.line, start: rwStart(f), end: rwEnd(f), replacement: state.rewrites[keyOf(f)] ?? '' }));
}
