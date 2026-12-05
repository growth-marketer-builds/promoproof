import { applyFixes, check, COUNTRY_PACKS, countryLabel, coverageGaps, detectProducts, DISCLAIMER, effectiveProducts, guessMarkets, insertAfterLine, longDate, PACKS, packsForCountries, ruleApplies, splitLines } from '../../src/core/index.js';
import type { CoverageGap } from '../../src/core/index.js';
import { CHANNEL_LABELS, CONTENT_TYPES, PRODUCT_LABELS, PRODUCTS } from '../../src/core/types.js';
import type { Audience, Channel, CheckSettings, ContentType, Finding, Product, Report, Severity } from '../../src/core/types.js';
import { addApproval, formatWhen, LOG_LIMITS, logToCsv, nextStage, normalise, sha256, STAGES, verifyLog } from '../../src/core/approval.js';
import type { ApprovalEntry, Decision, Stage } from '../../src/core/approval.js';
import { SAMPLES, SAMPLE_REWRITES } from './samples.js';
import { SECOND_READ_PROVIDERS, TOOK_TOO_LONG, askModel, rulesInPlay, secondRead } from '../../src/core/second-read.js';
import { REWRITE_SCHEMA, findingsIn, parseRewrites, rewritePrompt, rewriteTarget, ruleRewrites, vetRewrite } from '../../src/core/rewrite.js';
import type { Vetted } from '../../src/core/rewrite.js';
import { ROOM, ROOM_SCHEMA, fixedChallenges, parseRoom, replyPrompt, roomPrompt, runOnEnd, verifyChallenge } from '../../src/core/room.js';
import type { Challenge, Checked, RoomContext } from '../../src/core/room.js';
import type { SecondReadProvider } from '../../src/core/second-read.js';
import type { TextImage } from '../../src/export/approval-pdf.js';
import { ACCEPT, looksLikeHtml, parseFile, parseHtml, ReadError } from './parse.js';

// ---------- Small DOM helpers. User text is only ever set with textContent, never as HTML. ----------

type Child = Node | string | null | undefined | false;
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, string | boolean | ((e: Event) => void)> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, ''), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false) el.setAttribute(k, v);
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  // A screen reader user is told before a link opens a new tab.
  if (tag === 'a' && props.target === '_blank') el.append(h('span', { class: 'visually-hidden' }, ' (opens in a new tab)'));
  return el;
}
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// Icons are drawn from fixed path data in this file, never from user text.
const SVG = 'http://www.w3.org/2000/svg';
function icon(paths: string[], cls = 'icon', filled = false): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', d);
    if (filled) p.setAttribute('fill', 'currentColor');
    svg.append(p);
  }
  return svg;
}
const ICONS = {
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  copy: ['M9 9h10v11H9z', 'M5 15V4h10'],
  email: ['M3 6h18v12H3z', 'M3 7l9 6 9-6'],
  release: ['M5 3h10l4 4v14H5z', 'M8 11h8M8 15h8M8 7h4'],
  social: ['M4 5h16v11H9l-5 4z'],
  page: ['M3 5h18v14H3z', 'M3 9h18', 'M6 7h.01M8.5 7h.01'],
  faq: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7', 'M12 17h.01'],
  person: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21a8 8 0 0 1 16 0'],
  ad: ['M4 10v4h3l6 4V6L7 10z', 'M17 9a4 4 0 0 1 0 6'],
  pen: ['M4 20h4L19 9l-4-4L4 16z', 'M13 7l4 4'],
  deck: ['M3 4h18v12H3z', 'M12 16v4M8 20h8'],
  video: ['M3 6h13v12H3z', 'M16 10l5-3v10l-5-3'],
  phone: ['M7 2h10v20H7z', 'M11 18h2'],
  event: ['M4 5h16v15H4z', 'M4 10h16', 'M8 3v4M16 3v4'],
};
// Severity has a word, a colour and a shape, so it never relies on colour alone.
const SEV: Record<Severity, { word: string; cls: string; shape: string[] }> = {
  high: { word: 'Must fix', cls: 'must', shape: ['M12 3.5 21.5 20h-19z'] },
  medium: { word: 'Should fix', cls: 'should', shape: ['M12 2.5 21.5 12 12 21.5 2.5 12z'] },
  low: { word: 'Check', cls: 'check', shape: ['M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z'] },
};
const sevIcon = (s: Severity, cls = 'sev-icon') => icon(SEV[s].shape, `${cls} sev-${SEV[s].cls}`, true);

function store<T>(key: string, fallback: T): T {
  try {
    // Saved under the tool's earlier name before the rename, so nobody loses their sign-off record.
    const raw = localStorage.getItem(`fairpromo:${key}`) ?? localStorage.getItem(`promoproof:${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(`fairpromo:${key}`, JSON.stringify(value));
  } catch {
    // Private windows can block storage. The page still works; the record just will not survive a reload.
  }
}

function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Labels ----------

const TYPE_LABEL: Record<ContentType, string> = {
  'press-release': 'Press release',
  blog: 'Blog post',
  'social-post': 'Social post',
  'influencer-post': 'Influencer post',
  email: 'Email or newsletter',
  'app-message': 'Text or app message',
  ad: 'Ad',
  'landing-page': 'Web page',
  deck: 'Deck or factsheet',
  'video-script': 'Video or podcast script',
  event: 'Webinar or event',
  faq: 'FAQ',
};
/** "a press release", "an FAQ": lower case except acronyms, with the article that sounds right. */
function typePhrase(t: ContentType): string {
  const label = TYPE_LABEL[t];
  const acronym = /^[A-Z]{2,}\b/.test(label);
  const words = acronym ? label : label.toLowerCase();
  const an = acronym ? /^[AEFHILMNORSX]/.test(label) : /^[aeiou]/i.test(label);
  return `${an ? 'an' : 'a'} ${words}`;
}
const TYPE_ICON: Record<ContentType, string[]> = {
  email: ICONS.email,
  'app-message': ICONS.phone,
  event: ICONS.event,
  blog: ICONS.pen,
  deck: ICONS.deck,
  'video-script': ICONS.video,
  'press-release': ICONS.release,
  'social-post': ICONS.social,
  'influencer-post': ICONS.person,
  'landing-page': ICONS.page,
  ad: ICONS.ad,
  faq: ICONS.faq,
};
const AUDIENCES: [Audience, string, string][] = [
  ['retail', 'The public', 'Anyone could see it. The strictest rules apply.'],
  ['professional', 'Professional investors', 'People who invest for a living or meet the tests to opt in.'],
  ['institutional', 'Institutions', 'Funds, banks and other firms, not individuals.'],
];
const CHANNELS = Object.entries(CHANNEL_LABELS) as [Channel, string][];
const REGIONS: [string, string][] = [
  ['GB', 'United Kingdom'],
  ['US', 'United States'],
  ['EU', 'European Union'],
  ['CA', 'Canada'],
  ['SG', 'Singapore'],
  ['HK', 'Hong Kong'],
  ['AU', 'Australia'],
  ['AE', 'United Arab Emirates'],
  ['SA', 'Saudi Arabia'],
];
const EXCLUDABLE = ['US', 'GB', 'EU', 'CA', 'AU', 'SG', 'HK', 'AE', 'SA', 'JP'];
const STAGE_TEXT: Record<Stage, string> = { marketing: 'Marketing', compliance: 'Compliance', legal: 'Legal' };
const DECISIONS: [Decision, string][] = [
  ['approve', 'Approve'],
  ['request-changes', 'Ask for changes'],
  ['reject', 'Reject'],
];
const LOGGED: Record<Decision, string> = { approve: 'Approved', 'request-changes': 'Asked for changes', reject: 'Rejected' };
const DISMISS_REASONS = [
  'Not relevant to this piece',
  'Covered elsewhere in the communication',
  'Compliance has approved this wording',
  'False flag: the wording is accurate',
];
// The same names on every screen, so the steps never change shape as you move through them.
const HOME_TITLE = document.title;
const STEPS: [string, string][] = [
  ['Your copy', 'Your copy'],
  ['Questions', 'Questions'],
  ['Fix', 'Fix'],
  ['Sign-off', 'Sign-off'],
];
// The four examples most people will recognise go first; the rest sit behind "More examples".
const MAIN_EXAMPLES = ['priya-email', 'lena-post', 'marcus-ad', 'newsletter', 'institutional-blog', 'token-release'];

// ---------- State ----------

interface State {
  step: number;
  reached: number;
  docId: string;
  title: string;
  text: string;
  settings: CheckSettings;
  hasImages: boolean;
  editing: boolean;
  dismissed: Record<string, string>;
  rewrites: Record<string, string>;
  added: Record<string, true>;
  logs: Record<string, ApprovalEntry[]>;
  typeTouched: boolean;
  /** True once the person has ticked or unticked a product, so a guess never overwrites their answer. */
  productsTouched?: boolean;
  /** True when FairPromo could not guess the kind of copy, so the person has to pick one. */
  typeNeeded?: boolean;
  /** True once the person has ticked or unticked a country for this copy, so a guess never overwrites it. */
  countriesTouched?: boolean;
  open?: string;
}

const DEFAULT_SETTINGS: CheckSettings = { contentType: 'social-post', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: [] };
const state: State = {
  step: 1,
  reached: 1,
  docId: 'custom',
  title: 'Your copy',
  text: '',
  // Your own answers are remembered on this device, so the second check skips straight past them.
  settings: { ...DEFAULT_SETTINGS, ...store<Partial<CheckSettings>>('settings', {}) },
  hasImages: false,
  editing: false,
  dismissed: {},
  rewrites: {},
  added: {},
  logs: store<Record<string, ApprovalEntry[]>>('logs', {}),
  typeTouched: false,
};

const PRODUCT_CHOICE: Record<Product, string> = {
  investments: 'Investments or funds',
  crypto: 'Crypto',
  savings: 'Savings or bank accounts',
  payments: 'Payments or cards',
  credit: 'Loans or credit',
};
const PRODUCT_NONE = 'Nothing ticked, so every rule runs. Tick what it promotes to skip rules that do not fit.';
function readProducts() {
  state.productsTouched = true;
  state.settings.products = readChecked('product') as Product[];
  $('product-hint').textContent = state.settings.products.length ? '' : PRODUCT_NONE;
  renderCoverageWarn();
}

// A US investment adviser follows the SEC Marketing Rule, a broker-dealer follows FINRA Rule 2210.
type UsFirm = 'both' | 'adviser' | 'broker';
const PACKS_NOTE = 'FairPromo has rules for these places so far.';
let usFirm: UsFirm = store<UsFirm>('usFirm', 'both');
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
function gapWords(gaps: CoverageGap[]): string {
  return listAnd(gaps.map((g) => (g.kind === 'none' ? `no rules for ${g.place}` : `no ${g.place} rules for ${listOr(g.products.map((p) => PRODUCT_LABELS[p]))}`)));
}
const reportGaps = () => gapsFor(state.text, report.settings, report.packs, report.products);
const notFullyChecked = () => report.notCovered.length > 0;
/** One plain sentence on what was left out, naming the market and the product. */
function gapSentence(): string {
  const gaps = reportGaps();
  return gaps.length ? `FairPromo has ${gapWords(gaps)} yet, so only its general checks ran.` : report.notCovered.join(' ');
}
// On the questions step, before the check runs.
function renderCoverageWarn() {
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

const LONG_COPY = 15000;
// Past this, the page would take too long to check and show, so it asks for the copy in pieces.
const MAX_COPY = 50000;
const tooLong = () => state.text.length > MAX_COPY;
const TOO_LONG = `This is over ${MAX_COPY.toLocaleString('en-GB')} characters, more than FairPromo checks in one go. Split it into pieces, such as one email, page or script each, and check them one at a time.`;
// The words stay the same as the paste grows, so a screen reader says them once, not on every key.
function renderLongNotes() {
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
function runCheck(text: string): Report {
  return tidy(check(text, PACKS, runSettings()));
}
// The optional AI second read. Its extra findings belong to the piece it read. When the copy changes,
// each one stays only while the words it pointed at are still on that line.
let ai: { docId: string; findings: Finding[]; provider: string } | null = null;
function withAi(r: Report): Report {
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
function tidy(r: Report): Report {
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
let report: Report = withAi(runCheck(state.text));

// The writer's fixes (rewrites and added warnings) applied to the copy, and the copy checked again,
// so the page can say honestly which problems are now cleared.
interface Fixed {
  text: string;
  lineMap: number[];
  report: Report;
}
let fixed: Fixed = { text: '', lineMap: [], report };

function buildFixed(): Fixed {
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

function isFixed(f: Finding) {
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
function raisedByFixes() {
  if (fixed.report === report) return [];
  return fixed.report.findings.filter(
    (x) => !report.findings.some((f) => f.ruleId === x.ruleId && (!isInline(f) || !isInline(x) || sameSpot(f, x))),
  );
}
// Where each new problem sits in the original copy, for the Word file, which is built on the original with tracked changes.
function raisedOnOriginal() {
  return raisedByFixes().map((finding) => {
    const at = fixed.lineMap.findIndex((l) => l === finding.line);
    const before = fixed.lineMap.reduce((best, l, i) => (l !== undefined && l <= finding.line ? i : best), 0);
    return { line: finding.line < 0 ? 0 : at >= 0 ? at : before, finding };
  });
}
const actedOn = (f: Finding) => state.rewrites[keyOf(f)] !== undefined || !!state.added[keyOf(f)];

// A best guess at what the copy is, so most people never have to touch the first question.
function guessType(text: string): ContentType | undefined {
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
function lineNo(i: number): number {
  return splitLines(state.text)
    .slice(0, i + 1)
    .filter((t) => t.trim()).length;
}
const keyOf = (f: Finding) => `${f.ruleId}@${f.line}:${f.start}`;
const activeFindings = () => report.findings.filter((f) => !(keyOf(f) in state.dismissed));
const sevRank = (s: Severity) => (s === 'high' ? 3 : s === 'medium' ? 2 : 1);
const isInline = (f: Finding) => !f.missing && f.line >= 0 && f.end > f.start;
// A swap of prescribed wording replaces the rest of the sentence, so no stray words are left behind.
const rewriteEnds: Record<string, number> = {};
const rwEnd = (f: Finding) => rewriteEnds[keyOf(f)] ?? f.end;
// A suggested rewrite replaces the whole sentence, so it can start before the flagged words.
const rewriteStarts: Record<string, number> = {};
const rwStart = (f: Finding) => rewriteStarts[keyOf(f)] ?? f.start;
function sentenceEnd(line: string, from: number) {
  const m = /[.!?](?=\s|$)/.exec(line.slice(from));
  return m ? from + m.index + 1 : line.length;
}

// Most serious first, then top to bottom through the copy, so the list is a running order.
function ordered(findings: Finding[]) {
  return [...findings].sort((a, b) => sevRank(b.severity) - sevRank(a.severity) || a.line - b.line || a.start - b.start);
}

const uniqBy = <T,>(xs: T[], by: (x: T) => string) => xs.filter((x, i) => xs.findIndex((y) => by(y) === by(x)) === i);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// The opening sentence of a summary for the draft with the writer's fixes in it.
function draftLead(): string {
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
        : 'No open issues found by FairPromo in this draft.'
      : `FairPromo found ${plural(open.length, 'open issue', 'open issues')} in this draft: ${c.high} must fix, ${c.medium} should fix and ${c.low} to check.`) +
    (fixedN ? ` ${plural(fixedN, 'other was', 'others were')} fixed in this draft and ${fixedN === 1 ? 'is' : 'are'} marked "Fixed in this draft".` : '')
  );
}

function effectiveReport(lead?: string): Report {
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
const notEnglish = () => report.language === 'none';
const dismissedCount = () => report.findings.length - activeFindings().length;

// What a reviewer signs off: the copy with the writer's fixes in it, and what is still open in it.
function openFindings() {
  return [...activeFindings().filter((f) => !isFixed(f)), ...raisedByFixes()];
}
/** Counts in cards, as the list shows them, so every count on the page and in the record agrees. */
function cardCounts(findings: Finding[]) {
  const counts = { high: 0, medium: 0, low: 0 };
  for (const c of cardsOf(ordered(findings))) counts[c[0]!.severity]++;
  return counts;
}
function signoffReport(): Report {
  const findings = openFindings();
  return { ...effectiveReport(), findings, counts: cardCounts(findings) };
}

// One numbered list of every change still open, to paste into an email, a ticket or a brief,
// so the writer gets a single set of amends instead of a different set from each reviewer.
function amendsText(): string {
  const open = ordered(openFindings());
  const gapLine = notFullyChecked() ? [`Not fully checked: ${gapSentence()}`] : [];
  if (!open.length) return [...gapLine, `No open changes in the checks that ran. ${settingsSentence()}`].join('\n');
  const lines = open.map((f, i) => {
    const where = f.line >= 0 && !f.missing ? `Line ${lineNo(f.line)}, "${f.match}": ` : '';
    return `${i + 1}. ${SEV[f.severity].word}. ${where}${f.title}. ${f.plain} (${f.source.citation}, ${f.source.url})`;
  });
  return [`Changes to make, most serious first (checked by FairPromo on ${new Date().toISOString().slice(0, 10)}):`, ...lines, '', ...gapLine, settingsSentence(), 'An aid for the person who approves the copy, not a replacement for them.'].join('\n');
}

// ---------- Steps ----------

let checkingLong = false;
function goTo(step: number, focus = true, push = true) {
  if (step < 3) $('handoff-note').hidden = true;
  if (step > 1 && !state.text.trim()) {
    step = 1;
    $('file-status').textContent = 'Paste some copy first, or pick an example.';
    $('editor').focus();
    focus = false;
  }
  if (step > 1 && tooLong()) {
    step = 1;
    $('file-status').textContent = TOO_LONG;
    $('file-status').classList.add('error');
    $('editor').focus();
    focus = false;
  }
  // A long piece takes a moment to check, so the page says it is working before it starts.
  if (step >= 3 && state.text.length > LONG_COPY && !checkingLong) {
    checkingLong = true;
    $('check-status').textContent = `Checking a long piece of ${state.text.length.toLocaleString('en-GB')} characters. This can take a few seconds.`;
    $('to-3').setAttribute('aria-busy', 'true');
    $<HTMLButtonElement>('to-3').disabled = true;
    setTimeout(() => {
      try {
        goTo(step, focus, push);
      } finally {
        checkingLong = false;
        $('check-status').textContent = '';
        $('to-3').removeAttribute('aria-busy');
        $<HTMLButtonElement>('to-3').disabled = false;
      }
    }, 30);
    return;
  }
  if (step >= 3) rerun();
  // The browser's own Back button moves between steps instead of leaving the page.
  if (push && history.state?.step !== step) history.pushState({ step }, '');
  state.step = step;
  state.reached = Math.max(state.reached, step);
  keepWork();
  document.querySelectorAll<HTMLElement>('section.step').forEach((s) => (s.hidden = Number(s.dataset.step) !== step));
  if (step === 1) {
    fitEditor();
    fitShow();
  }
  if (step === 2) renderCoverageWarn();
  // A screen reader reads the page title on each change, so it names the step the visitor is on.
  document.title = step === 1 ? HOME_TITLE : `${STEPS[step - 1]![1]}, step ${step} of 4: FairPromo`;
  renderStepper();
  if (focus) {
    window.scrollTo({ top: 0 });
    $(`s${step}-h`).focus();
  }
}

function renderStepper() {
  // A first-time visitor sees the pitch, not an app halfway through. The steps appear once they start.
  document.querySelector<HTMLElement>('.steps')!.hidden = state.step === 1 && state.reached <= 1;
  $('stepper').replaceChildren(
    ...STEPS.map(([short, long], i) => {
      const n = i + 1;
      const current = n === state.step;
      const reachable = n <= state.reached || (n <= 3 && state.text.trim() !== '' && n <= state.reached + 1);
      return h(
        'li',
        { class: n < state.step || (n <= state.reached && !current) ? 'done' : '' },
        h(
          'button',
          { type: 'button', 'aria-current': current ? 'step' : false, disabled: !reachable, onclick: () => goTo(n) },
          h('span', { class: 'num', 'aria-hidden': 'true' }, String(n)),
          h('span', { class: 'visually-hidden' }, `Step ${n}: `),
          h('span', { class: 'label-long' }, current ? long : short),
        ),
      );
    }),
  );
}

// ---------- Setup ----------

function exampleTile(id: string) {
  const s = SAMPLES.find((x) => x.id === id);
  if (!s) return null;
  return h(
    'li',
    {},
    h(
      'button',
      { type: 'button', class: 'example', 'data-id': s.id, onclick: () => loadSample(s.id) },
      icon(TYPE_ICON[s.settings.contentType]),
      h('span', { class: 'example-text' }, h('strong', {}, s.label), h('span', {}, s.role)),
      icon(['M9 6l6 6-6 6'], 'icon chevron'),
    ),
  );
}

// The first screen cycles through the kinds of copy FairPromo checks, each one already marked up.
type Show = { tab: string; sample: string; open: string; audience?: string; head: () => HTMLElement[]; lines: number[] };
const SHOWS: Show[] = [
  {
    tab: 'Social post',
    sample: 'lena-post',
    open: 'Open this post in the checker',
    head: () => [h('span', { class: 'avatar', 'aria-hidden': 'true' }, 'K'), h('p', {}, h('b', {}, 'Kestrova'), h('span', {}, 'Crypto exchange · Post on LinkedIn'))],
    lines: [0, 1, 2, 3, 4],
  },
  {
    tab: 'Newsletter',
    sample: 'newsletter',
    open: 'Open this newsletter in the checker',
    head: () => [h('p', {}, h('span', { class: 'email-key' }, 'From'), 'Brindlemark Wealth'), h('p', {}, h('span', { class: 'email-key' }, 'Subject'), h('b', {}, 'Your December update'))],
    lines: [4, 5],
  },
  {
    tab: 'Script',
    sample: 'video-script',
    open: 'Open this script in the checker',
    head: () => [h('p', { class: 'show-kicker' }, 'Video ad script · 30 seconds'), h('p', { class: 'show-title' }, 'Moorvane Growth Pot')],
    lines: [2, 3, 4, 5, 6],
  },
  {
    tab: 'Blog',
    sample: 'institutional-blog',
    open: 'Open this blog post in the checker',
    audience: 'for professional clients',
    head: () => [h('p', { class: 'show-kicker' }, 'Halvexa blog · For funds and banks'), h('p', { class: 'show-title' }, 'Halvexa Prime: portfolio management and execution in one platform')],
    lines: [2, 4, 5],
  },
  {
    tab: 'Press release',
    sample: 'token-release',
    open: 'Open this press release in the checker',
    head: () => [h('p', { class: 'show-kicker' }, 'Press release · Berlin'), h('p', { class: 'show-title' }, 'Veltrano Labs launches the VTN token across the EU')],
    lines: [2, 3, 4],
  },
  {
    tab: 'Web page',
    sample: 'marcus-ad',
    open: 'Open this web page in the checker',
    head: () => [h('p', { class: 'show-url' }, 'hollowmerebank.co.uk/isa'), h('p', { class: 'show-title' }, 'The Hollowmere Bank Stocks and Shares ISA')],
    lines: [2, 3, 4],
  },
];
const SHOW_MS = 7000;
let showAt = 0;
let showTimer = 0;
// The examples never move on their own: moving content is hard to ignore for many people, ADHD and autistic
// readers above all. The play button starts them.
let showPaused = true;
let showHeld = false;
let fitShow = () => {};

// Words like "lock-in" never break at their hyphen.
function keepHyphens(text: string): (string | HTMLElement)[] {
  return text.split(/(\S+-\S+)/).map((t, i) => (i % 2 ? h('span', { class: 'nw' }, t) : t));
}
// In a script, the speaker or cue at the start of a line ("VO:", "ON SCREEN:") reads as a label, and stage directions as directions.
function scriptLine(text: string, first: boolean): (string | HTMLElement)[] {
  if (!first) return keepHyphens(text);
  if (/^\[.*\]$/.test(text.trim())) return [h('span', { class: 'cue-direction' }, ...keepHyphens(text))];
  const cue = /^([A-Z][A-Z /]{1,20}:)(\s*)/.exec(text);
  return cue ? [h('span', { class: 'cue' }, cue[1] ?? ''), cue[2] ?? '', ...keepHyphens(text.slice(cue[0].length))] : keepHyphens(text);
}

const SHORT_PACK: Record<string, string> = {
  'uk-fca': 'UK FCA',
  'uk-fca-credit': 'UK FCA credit',
  'us-credit': 'US Regulation Z',
  'us-sec': 'US SEC',
  'us-finra': 'US FINRA',
  'eu-mica': 'EU MiCA',
  'au-asic': 'Australia ASIC',
  'sg-mas': 'Singapore MAS',
  'hk-sfc': 'Hong Kong SFC',
  'ca-ciro': 'Canada CIRO and CSA',
  'saudi-cma': 'Saudi Arabia CMA',
  uae: 'UAE VARA, DFSA and FSRA',
  'ai-and-advertising-claims': 'AI and ad claims',
};

function renderShow(i: number, focusTab = false) {
  showAt = (i + SHOWS.length) % SHOWS.length;
  const show = SHOWS[showAt];
  const s = show && SAMPLES.find((x) => x.id === show.sample);
  if (!show || !s) return;
  const all = splitLines(s.text);
  const settings = { ...s.settings, packs: packsForCountries(s.settings.countries, PACKS.map((p) => p.id)) };
  // The same tidy list the checker shows, so the count here matches what opens there.
  const all_ = tidy(check(s.text, PACKS, settings)).findings;
  // A mark that stops inside a word such as "AI-driven" runs on to the end of the word, so a pin never splits it.
  const found = all_
    .filter((f) => !f.missing && show.lines.includes(f.line) && f.end > f.start)
    .map((f) => {
      const line = all[f.line] ?? '';
      const end = f.end + (/^[-\w]+/.exec(line.slice(f.end))?.[0].length ?? 0);
      // A mark that stops on "last" or "the" runs on to the end of the phrase, as the readers quote it.
      return { ...f, end: runOnEnd(line, f.start, end) };
    });
  // One mark per phrase: the longest span wins, then the most serious finding on it.
  const marks: Finding[] = [];
  for (const f of [...found].sort((a, b) => a.line - b.line || a.start - b.start || b.end - a.end || sevRank(b.severity) - sevRank(a.severity))) {
    if (marks.some((m) => m.line === f.line && f.start < m.end && f.end > m.start)) continue;
    marks.push(f);
  }
  const cls = (f: Finding) => (f.severity === 'high' ? 'must' : f.severity === 'medium' ? 'should' : 'check');
  document.querySelectorAll<HTMLButtonElement>('#show-tabs [role=tab]').forEach((t, n) => {
    const on = n === showAt;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    if (on && focusTab) t.focus();
  });
  $('show-panel').setAttribute('aria-labelledby', `show-tab-${showAt}`);
  $('show-head').className = `show-head head-${show.sample}`;
  $('show-head').replaceChildren(...show.head());
  const same = (a: Finding, b: Finding) => a.ruleId === b.ruleId && a.line === b.line && a.start === b.start;
  const rest = all_.filter((f) => !marks.some((m) => same(m, f)));
  // A problem about words that are already marked shares that mark, with its own number beside the first.
  const sharers = (m: Finding) => rest.filter((f) => !f.missing && f.line === m.line && f.start < m.end && f.end > m.start);
  const shared = new Set(marks.flatMap(sharers));
  // Anything else, such as a missing warning, gets a dashed line in the copy where it belongs, so every number can be found.
  const missingRows = rest.filter((f) => !shared.has(f));
  const rowAfter = (f: Finding) => {
    const at = insertAfterLine(f, all[0] ?? '');
    let j = -1;
    show.lines.forEach((li, k) => {
      if (li <= at) j = k;
    });
    return at < 0 ? -1 : j;
  };
  // Problems are numbered in reading order, top to bottom, so 1, 2, 3 run down the copy and the list alike.
  const markOf = (f: Finding) => marks.find((m) => same(m, f) || sharers(m).includes(f));
  const posOf = (f: Finding) => {
    const m = markOf(f);
    if (m) return 2 * show.lines.indexOf(m.line) + 1 + m.start / 1e5 + (same(m, f) ? 0 : 1e-6);
    return 2 * rowAfter(f) + 2;
  };
  const notes = [...all_].sort((a, b) => posOf(a) - posOf(b));
  const num = (f: Finding) => notes.findIndex((g) => same(g, f)) + 1;
  const missingRow = (f: Finding) =>
    h(
      'li',
      { class: `missing-line ${cls(f)}` },
      h('span', { class: `pin ${cls(f)} add`, 'aria-hidden': 'true' }, String(num(f))),
      h('span', { class: 'visually-hidden' }, `Problem ${num(f)}, ${SEV[f.severity].word.toLowerCase()}. `),
      h('span', { class: 'missing-label' }, f.missing ? 'Missing here' : 'About this copy'),
      h('span', { class: 'missing-text' }, ...keepHyphens(f.plain)),
    );
  const rowsAt = (k: number) => missingRows.filter((f) => rowAfter(f) === k).map(missingRow);
  const script = s.settings.contentType === 'video-script';
  $('show-doc').replaceChildren(
    ...rowsAt(-1),
    ...show.lines.flatMap((li, k) => [renderShowLine(li), ...rowsAt(k)]),
  );
  function renderShowLine(li: number) {
    {
      const line = all[li] ?? '';
      const parts: (string | HTMLElement)[] = [];
      const plain = (from: number, to?: number) => (script ? scriptLine(line.slice(from, to), from === 0) : keepHyphens(line.slice(from, to)));
      let at = 0;
      for (const f of marks.filter((m) => m.line === li)) {
        // Punctuation right after a mark stays on the same line as its pin.
        const tail = /^[.,;:!?)"']+/.exec(line.slice(f.end))?.[0] ?? '';
        // Long phrases may wrap, but the last word, its pin and any punctuation never part.
        const text = line.slice(f.start, f.end);
        const cut = text.search(/\S+$/);
        const lead = cut > 0 ? text.slice(0, cut) : '';
        parts.push(...plain(at, f.start));
        if (lead) parts.push(h('mark', { class: `${cls(f)} lead` }, lead));
        const pins = [f, ...sharers(f)].flatMap((g) => [
          h('span', { class: `pin ${cls(g)}`, 'aria-hidden': 'true' }, String(num(g))),
          h('span', { class: 'visually-hidden' }, ` (problem ${num(g)}, ${SEV[g.severity].word.toLowerCase()})`),
        ]);
        parts.push(h('span', { class: 'nw' }, h('mark', { class: lead ? `${cls(f)} end` : cls(f) }, text.slice(lead.length), ...pins), tail));
        at = f.end + tail.length;
      }
      parts.push(...plain(at));
      return h('li', {}, ...parts);
    }
  }
  // Marked words carry a filled pin. A missing warning gets an outlined pin, in the list and in the copy, so 1, 2, 3 always mean the same thing.
  const toCheck = notes.filter((f) => f.severity === 'low').length;
  const n = notes.length - toCheck;
  $('show-sum').textContent = `${n} ${n === 1 ? 'problem' : 'problems'} found${toCheck ? `, and ${toCheck} ${toCheck === 1 ? 'thing' : 'things'} to check` : ''}`;
  $('show-notes').replaceChildren(
    ...notes.map((f, i) => [f, !missingRows.includes(f)] as const).map(([f, marked], i) =>
      h(
        'li',
        {},
        h('span', { class: `pin ${cls(f)}${marked ? '' : ' add'}`, 'aria-hidden': 'true' }, String(i + 1)),
        h('p', {}, h('span', { class: 'visually-hidden' }, `${i + 1}. ${f.missing ? 'Missing: ' : ''}`), ...keepHyphens(f.plain)),
        h('span', { class: `tag ${cls(f)}` }, SEV[f.severity].word),
      ),
    ),
  );
  // The rules behind this example are named under it and light up in the list beside it, so the two always agree.
  const used = new Set(all_.map((f) => f.pack));
  const names = PACKS.filter((p) => used.has(p.id)).map((p) => SHORT_PACK[p.id] ?? p.name);
  $('show-rules').textContent = `Rules applied: ${names.join(', ')}${show.audience ? `, ${show.audience}` : ''}`;
  for (const li of document.querySelectorAll<HTMLElement>('#covers-list [data-pack]')) li.classList.toggle('on', used.has(li.dataset.pack ?? ''));
  $('show-open').replaceChildren(show.open, icon(['M9 6l6 6-6 6'], 'icon chevron'));
  const panel = $('show-panel');
  panel.classList.remove('swap');
  void panel.offsetWidth;
  panel.classList.add('swap');
  armShow();
}

function armShow() {
  clearTimeout(showTimer);
  const bar = $('show-tabs');
  bar.classList.toggle('running', !showPaused && !showHeld);
  bar.style.setProperty('--show-ms', `${SHOW_MS}ms`);
  bar.querySelectorAll('.tab-fill').forEach((f) => {
    const el = f as HTMLElement;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
  });
  if (!showPaused && !showHeld) showTimer = window.setTimeout(() => renderShow(showAt + 1), SHOW_MS);
}

// When the tabs do not fit on one row they sit in even columns, three and three or two by three,
// so no tab is ever left alone on a row of its own.
function balanceTabs() {
  const tabs = $('show-tabs');
  tabs.classList.remove('cols-3', 'cols-2');
  const rows = new Set([...tabs.children].map((t) => (t as HTMLElement).offsetTop)).size;
  if (rows <= 1) return;
  tabs.classList.add('cols-3');
  if (tabs.scrollWidth > tabs.clientWidth + 1) tabs.classList.replace('cols-3', 'cols-2');
}

function setupShow() {
  const tabs = $('show-tabs');
  tabs.replaceChildren(
    ...SHOWS.map((show, i) =>
      h(
        'button',
        { type: 'button', role: 'tab', id: `show-tab-${i}`, 'aria-controls': 'show-panel', class: 'show-tab', onclick: () => renderShow(i) },
        show.tab,
        h('span', { class: 'tab-fill', 'aria-hidden': 'true' }),
      ),
    ),
  );
  tabs.addEventListener('keydown', (e) => {
    const k = (e as KeyboardEvent).key;
    const step = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0;
    if (k === 'Home' || k === 'End') {
      e.preventDefault();
      renderShow(k === 'Home' ? 0 : SHOWS.length - 1, true);
    } else if (step) {
      e.preventDefault();
      renderShow(showAt + step, true);
    }
  });
  const pause = $('show-pause');
  const setPaused = (on: boolean) => {
    showPaused = on;
    // The name says what the button will do next, matching the icon it shows.
    pause.removeAttribute('aria-pressed');
    pause.title = on ? 'Play the examples' : 'Pause the examples';
    const label = pause.querySelector('.visually-hidden');
    if (label) label.textContent = pause.title;
    armShow();
  };
  pause.addEventListener('click', () => setPaused(!showPaused));
  // Hovering or tabbing into the examples holds them still, so nothing moves while someone reads.
  const area = pause.closest('.showcase') as HTMLElement;
  const hold = (on: boolean) => {
    showHeld = on;
    armShow();
  };
  area.addEventListener('mouseenter', () => hold(true));
  area.addEventListener('mouseleave', () => hold(false));
  area.addEventListener('focusin', () => hold(true));
  area.addEventListener('focusout', (e) => {
    if (!area.contains((e as FocusEvent).relatedTarget as Node)) hold(false);
  });
  document.addEventListener('visibilitychange', () => hold(document.hidden));
  $('show-open').addEventListener('click', () => loadSample(SHOWS[showAt]?.sample ?? 'lena-post'));
  // The sheet keeps the height of its tallest example, so the page never jumps as they change.
  const sheet = $('show-panel');
  const fit = (fitShow = () => {
    if (!sheet.offsetParent) return;
    balanceTabs();
    const keep = showAt;
    sheet.style.minHeight = '';
    let tallest = 0;
    for (let i = 0; i < SHOWS.length; i++) {
      renderShow(i);
      tallest = Math.max(tallest, sheet.offsetHeight);
    }
    sheet.style.minHeight = `${tallest}px`;
    renderShow(keep);
  });
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(fit, 150);
  });
  setPaused(showPaused);
  renderShow(0);
  void document.fonts.ready.then(fit);
}

function setupStatic() {
  $('disclaimer').textContent = DISCLAIMER;
  // Every rule, its severity and its official source, so anyone can see what is and is not checked.
  const total = PACKS.reduce((n, p) => n + p.rules.length, 0);
  $('all-rules').replaceChildren(
    h('summary', {}, `Every rule FairPromo checks (${total}), with its source`),
    ...PACKS.map((p) =>
      h(
        'section',
        {},
        h('h2', {}, p.name),
        h('p', { class: 'hint' }, p.description),
        h(
          'ul',
          { class: 'rule-list' },
          ...p.rules.map((r) =>
            h(
              'li',
              {},
              sevIcon(r.severity, 'icon'),
              h('span', {}, h('strong', {}, r.title), `. ${SEV[r.severity].word}. `, h('a', { href: r.source.url, target: '_blank', rel: 'noopener noreferrer' }, r.source.citation), `, checked ${longDate(r.source.checked)}.`),
            ),
          ),
        ),
      ),
    ),
  );
  $<HTMLInputElement>('file').accept = `${ACCEPT},.json`;
  $('log-limits').textContent = LOG_LIMITS;

  $('rule-total').textContent = String(total);
  $('covers-total').textContent = String(total);
  // "See all rules" opens the list it points to, rather than landing on a closed box.
  $('covers-all').addEventListener('click', () => {
    $<HTMLDetailsElement>('all-rules').open = true;
  });
  setupShow();
  $('examples').replaceChildren(...MAIN_EXAMPLES.map(exampleTile).filter((x): x is HTMLLIElement => !!x));
  $('more-examples').replaceChildren(
    ...SAMPLES.filter((s) => !MAIN_EXAMPLES.includes(s.id)).map((s) => exampleTile(s.id)).filter((x): x is HTMLLIElement => !!x),
  );

  // Picture buttons, so the kinds of copy can be seen at a glance instead of hidden in a menu.
  $('type').replaceChildren(
    ...CONTENT_TYPES.map((t) =>
      h(
        'label',
        { class: 'type-card' },
        h('input', { type: 'radio', name: 'type', value: t, onchange: () => {
          state.settings.contentType = t;
          state.typeTouched = true;
          state.typeNeeded = false;
          $('type-hint').textContent = '';
          $('type-hint').classList.remove('error');
        } }),
        icon(TYPE_ICON[t]),
        h('span', {}, TYPE_LABEL[t]),
      ),
    ),
  );

  $('products').replaceChildren(
    ...PRODUCTS.map((p) => h('label', {}, h('input', { type: 'checkbox', name: 'product', value: p, onchange: readProducts }), PRODUCT_CHOICE[p])),
  );

  $('audience').replaceChildren(
    ...AUDIENCES.map(([value, label, help]) =>
      h('label', {}, h('input', { type: 'radio', name: 'audience', value, onchange: () => (state.settings.audience = value) }), h('b', {}, label), h('span', {}, help)),
    ),
  );

  const available = PACKS.map((p) => p.id);
  const countries = $('countries');
  for (const [code, name] of REGIONS) {
    const codes = code === 'EU' ? ['FR'] : [code];
    const hasPack = packsForCountries(codes, available).some((p) => (COUNTRY_PACKS[codes[0]!] ?? []).includes(p));
    // Only places with rules are offered. The rest are named once in the note below.
    if (!hasPack) continue;
    countries.append(h('label', {}, h('input', { type: 'checkbox', name: 'country', value: code, onchange: readCountries }), name));
  }
  $('packs-note').textContent = PACKS_NOTE;
  const firm = $('us-firm');
  for (const [value, label] of [
    ['adviser', 'An investment adviser (SEC rules)'],
    ['broker', 'A broker-dealer (FINRA rules)'],
    ['both', 'Not sure, so check against both'],
  ] as [UsFirm, string][]) {
    firm.append(h('label', {}, h('input', { type: 'radio', name: 'us-firm', value, checked: value === usFirm, onchange: () => { usFirm = value; save('usFirm', value); renderCoverageWarn(); } }), label));
  }

  for (const code of EXCLUDABLE) {
    $('excluded').append(
      h('label', {}, h('input', { type: 'checkbox', name: 'excluded', value: code, onchange: () => (state.settings.excludedCountries = readChecked('excluded')) }), countryLabel(code).replace(/^the /, '')),
    );
  }
  for (const [value, text] of CHANNELS) {
    $('channels').append(
      h('label', {}, h('input', { type: 'checkbox', name: 'channel', value, onchange: () => (state.settings.channels = readChecked('channel') as Channel[]) }), text),
    );
  }
  for (const [value, text] of DECISIONS) {
    $('decision').append(h('label', {}, h('input', { type: 'radio', name: 'decision', value }), text));
  }

  // Step 1
  const editor = $<HTMLTextAreaElement>('editor');
  editor.addEventListener('input', () => {
    fitEditor();
    editor.removeAttribute('aria-invalid');
    if (state.docId !== 'custom') {
      // An example's settings (its channels, places it must not reach, audience) never carry over to your own copy.
      if (SAMPLES.some((x) => x.id === state.docId)) {
        state.settings = { ...DEFAULT_SETTINGS, countries: [...DEFAULT_SETTINGS.countries], excludedCountries: [], channels: [] };
        state.typeTouched = false;
        state.productsTouched = false;
        state.countriesTouched = false;
        syncSettingsForm();
      }
      state.docId = 'custom';
      state.title = 'Your copy';
    }
    setText(editor.value);
    if (!editor.value.trim()) state.countriesTouched = false;
    keepWork();
    $('file-status').textContent = '';
    $('file-status').classList.remove('error');
    renderLongNotes();
    $('clear-copy').hidden = !editor.value;
  });
  // Web page code pasted from a page source or an email builder becomes the words a reader sees:
  // tags dropped, entities such as &amp;nbsp; decoded, one line per paragraph.
  editor.addEventListener('paste', (e) => {
    const pasted = e.clipboardData?.getData('text/plain') ?? '';
    if (!looksLikeHtml(pasted)) return;
    const { text } = parseHtml(pasted);
    if (!text) return;
    e.preventDefault();
    editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, 'end');
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    $('file-status').textContent = 'You pasted web page code. FairPromo kept the words and dropped the tags.';
  });
  // Control or Command and Enter moves on, for people who live on the keyboard.
  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) toStep2();
  });
  $<HTMLInputElement>('file').addEventListener('change', () => {
    const input = $<HTMLInputElement>('file');
    const file = input.files?.[0];
    input.value = '';
    if (file) void readFile(file);
  });
  // A file can also be dropped anywhere on the first step.
  const drop = document.querySelector<HTMLElement>('section[data-step="1"]')!;
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('dropping');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('dropping'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('dropping');
    const file = e.dataTransfer?.files?.[0];
    if (file) void readFile(file);
  });
  $('to-2').addEventListener('click', toStep2);
  // On phones the opening screen starts with these two, above the list of rules.
  $('start-paste').addEventListener('click', () => {
    editor.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    editor.focus({ preventScroll: true });
  });
  $('start-example').addEventListener('click', () => {
    const panel = $('show-panel');
    panel.closest('.showcase')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    panel.focus({ preventScroll: true });
  });
  $('clear-copy').addEventListener('click', () => clearCopy('file-status'));
  $('clear-copy-top').addEventListener('click', () => {
    $<HTMLDetailsElement>('privacy').open = false;
    clearCopy('file-status');
  });

  // Step 2
  $('to-3').addEventListener('click', () => {
    // A missing answer is said in red next to its question, and the page goes to it.
    const ask = (hintId: string, text: string, group: string) => {
      const hint = $(hintId);
      hint.textContent = text;
      hint.classList.add('error');
      $(group).closest('fieldset')?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      $(group).querySelector<HTMLInputElement>('input:not(:disabled)')?.focus({ preventScroll: true });
    };
    if (state.typeNeeded) return ask('type-hint', 'Choose what kind of copy this is.', 'type');
    if (!state.settings.countries.length) return ask('packs-note', 'Choose at least one place it will run.', 'countries');
    if (!SAMPLES.some((s) => s.id === state.docId)) save('settings', state.settings);
    goTo(3);
  });

  // Step 3
  $('edit').addEventListener('click', toggleEdit);
  $('copy-fixed').addEventListener('click', (e) => copyText(fixed.text, e.currentTarget as HTMLButtonElement, 'Copy fixed text'));
  $('export-docx').addEventListener('click', exportDocx);
  $('copy-amends').addEventListener('click', (e) => copyText(amendsText(), e.currentTarget as HTMLButtonElement, 'Copy the list of changes'));
  $('export-json').addEventListener('click', () =>
    download(
      `${fileBase()}.fairpromo.json`,
      JSON.stringify(
        {
          tool: 'FairPromo',
          generatedAt: new Date().toISOString(),
          ...effectiveReport(),
          rulesChecked: rulesRun(),
          rulePacks: PACKS.filter((p) => report.packs.includes(p.id)).map((p) => ({ id: p.id, name: p.name, rules: p.rules.length })),
          dismissedCount: dismissedCount(),
          dismissed: report.findings.filter((f) => keyOf(f) in state.dismissed).map((f) => ({ ruleId: f.ruleId, line: f.line + 1, match: f.match, reason: state.dismissed[keyOf(f)] })),
          fixes: { rewrites: revisions().length, added: Object.keys(state.added).length },
          disclaimer: DISCLAIMER,
        },
        null,
        2,
      ),
      'application/json',
    ),
  );
  $('to-4').addEventListener('click', () => goTo(4));

  // Step 4
  $('signoff').addEventListener('submit', onSignoff);
  for (const id of ['reviewer', 'role']) $(id).addEventListener('input', () => $(id).removeAttribute('aria-invalid'));
  $('export-pdf').addEventListener('click', exportPdf);
  $('export-handoff').addEventListener('click', exportHandoff);
  $('export-csv').addEventListener('click', () => download(`${fileBase()}.signoff-record.csv`, `\ufeff${logToCsv(log())}`, 'text/csv;charset=utf-8'));
  $('clear-log').addEventListener('click', clearLog);

  document.querySelectorAll<HTMLButtonElement>('[data-go]').forEach((b) => b.addEventListener('click', () => goTo(Number(b.dataset.go))));

  // Larger text: bigger text and more space, remembered on this device.
  const comfort = $('comfort');
  const setComfort = (on: boolean) => {
    document.documentElement.classList.toggle('easy-read', on);
    fitShow();
    comfort.setAttribute('aria-pressed', String(on));
    save('comfort', on);
  };
  setComfort(store('comfort', false));
  comfort.addEventListener('click', () => setComfort(comfort.getAttribute('aria-pressed') !== 'true'));

  // Reading settings: an easy-reading font and calm colours, each remembered on this device.
  for (const [id, cls, key] of [['dys-font', 'dys-font', 'dysFont'], ['calm', 'calm', 'calm']] as const) {
    const box = $<HTMLInputElement>(id);
    const set = (on: boolean) => {
      document.documentElement.classList.toggle(cls, on);
      box.checked = on;
      save(key, on);
      fitShow();
    };
    set(store(key, false));
    box.addEventListener('change', () => set(box.checked));
  }
  // The dark background follows the device until the visitor picks one here, and then their pick is remembered.
  // The styles follow the device on their own too, so a dark device never shows a paper page while the script loads.
  const darkDevice = matchMedia('(prefers-color-scheme: dark)');
  const themeBox = $<HTMLInputElement>('theme');
  const picked = (): 'dark' | 'light' | null => {
    const t = store<string | null>('theme', null);
    if (t === 'dark' || t === 'light') return t;
    // Before this setting followed the device, a dark page was only ever saved when someone turned it on.
    return store<boolean>('dark', false) === true ? 'dark' : null;
  };
  const applyTheme = () => {
    const choice = picked();
    const dark = choice ? choice === 'dark' : darkDevice.matches;
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.classList.toggle('light', !dark);
    themeBox.checked = dark;
    fitShow();
  };
  applyTheme();
  darkDevice.addEventListener('change', applyTheme);
  themeBox.addEventListener('change', () => {
    save('theme', themeBox.checked ? 'dark' : 'light');
    applyTheme();
  });
  // The panels close with Escape or a click elsewhere, and focus goes back to their button.
  const panels = [$<HTMLDetailsElement>('reading'), $<HTMLDetailsElement>('privacy')];
  document.addEventListener('keydown', (e) => {
    for (const panel of panels) {
      if (e.key === 'Escape' && panel.open) {
        panel.open = false;
        panel.querySelector('summary')!.focus();
      }
    }
  });
  document.addEventListener('click', (e) => {
    for (const panel of panels) if (panel.open && !panel.contains(e.target as Node)) panel.open = false;
  });
}

function readChecked(name: string): string[] {
  return [...document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]:checked`)].map((i) => i.value);
}
function readCountries() {
  state.countriesTouched = true;
  state.settings.countries = readChecked('country').flatMap((c) => (c === 'EU' ? ['FR'] : [c]));
  $('us-firm-q').hidden = !state.settings.countries.includes('US');
  $('country-hint').textContent = '';
  if (state.settings.countries.length) {
    $('packs-note').textContent = PACKS_NOTE;
    $('packs-note').classList.remove('error');
  }
  renderCoverageWarn();
}

// Where the copy will run, read from its own words: a currency, a regulator or a product sold in one market.
// It is only ever a guess, said as one, and never overrides a country the person picked for this copy.
const regionOf = (code: string) => (COUNTRY_PACKS[code]?.includes('eu-mica') ? 'EU' : code);
function guessCountries() {
  const hint = $('country-hint');
  hint.textContent = '';
  if (state.countriesTouched) return;
  const offered = new Set(REGIONS.map(([code]) => code));
  const guess = guessMarkets(state.text).filter((c) => offered.has(c));
  if (!guess.length) return;
  const now = state.settings.countries.map(regionOf);
  if (guess.some((c) => now.includes(c))) return;
  state.settings.countries = guess.map((c) => (c === 'EU' ? 'FR' : c));
  syncSettingsForm();
  const names = listAnd(guess.map((c) => (c === 'EU' ? 'the European Union' : countryLabel(c))));
  hint.textContent = `Guessed from your copy: ${names}. Change it if that is wrong.`;
}

function syncSettingsForm() {
  const s = state.settings;
  // When the kind of copy could not be guessed, nothing is shown as picked, so what looks chosen is chosen.
  document.querySelectorAll<HTMLInputElement>('input[name="type"]').forEach((i) => (i.checked = !state.typeNeeded && i.value === s.contentType));
  document.querySelectorAll<HTMLInputElement>('input[name="audience"]').forEach((i) => (i.checked = i.value === s.audience));
  const shown = s.countries.map((c) => (COUNTRY_PACKS[c]?.includes('eu-mica') ? 'EU' : c));
  document.querySelectorAll<HTMLInputElement>('input[name="country"]').forEach((i) => (i.checked = shown.includes(i.value)));
  document.querySelectorAll<HTMLInputElement>('input[name="excluded"]').forEach((i) => (i.checked = s.excludedCountries.includes(i.value)));
  document.querySelectorAll<HTMLInputElement>('input[name="channel"]').forEach((i) => (i.checked = s.channels.includes(i.value as Channel)));
  document.querySelectorAll<HTMLInputElement>('input[name="product"]').forEach((i) => (i.checked = (s.products ?? []).includes(i.value as Product)));
  $('us-firm-q').hidden = !s.countries.includes('US');
}

// ---------- Loading copy ----------

function toStep2() {
  // Too little copy to check is said up front, rather than letting it through to an empty result.
  // Words, or for scripts written without spaces (Chinese, Japanese, Thai), characters.
  const spaced = state.text.trim().split(/\s+/).filter(Boolean).length;
  const words = Math.max(spaced, Math.floor((state.text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu) ?? []).length / 2));
  if (!SAMPLES.some((s) => s.id === state.docId) && words < 2) {
    const status = $('file-status');
    status.textContent = words ? 'That is very short. Paste the full copy so nothing is missed.' : 'Paste your copy first, or upload a file.';
    status.classList.add('error');
    $('editor').setAttribute('aria-invalid', 'true');
    $('editor').setAttribute('aria-describedby', 'editor-hint file-status');
    $('editor').focus();
    return;
  }
  $('file-status').classList.remove('error');
  $('editor').removeAttribute('aria-invalid');
  $('editor').setAttribute('aria-describedby', 'editor-hint');
  state.typeNeeded = false;
  if (state.text.trim() && !state.typeTouched && !SAMPLES.some((s) => s.id === state.docId)) {
    const guess = guessType(state.text);
    const hint = $('type-hint');
    hint.textContent = '';
    state.typeNeeded = !guess;
    if (guess) {
      state.settings.contentType = guess;
      syncSettingsForm();
      hint.textContent = `Guessed from your copy: ${typePhrase(guess)}. Change it if that is wrong.`;
    } else {
      document.querySelectorAll<HTMLInputElement>('input[name="type"]').forEach((i) => (i.checked = false));
      hint.textContent = 'Pick the closest match. The rules change with the kind of copy.';
    }
  }
  // What the copy promotes is read from its words, so the first answer is already filled in.
  if (!state.productsTouched) {
    state.settings.products = detectProducts(state.text);
    syncSettingsForm();
    $('product-hint').textContent = state.settings.products.length ? 'Picked from your words. Change it if that is wrong.' : PRODUCT_NONE;
  }
  if (!SAMPLES.some((s) => s.id === state.docId)) guessCountries();
  renderCoverageWarn();
  goTo(2);
}

function setText(text: string) {
  state.text = text;
  state.dismissed = {};
  state.rewrites = {};
  state.added = {};
  for (const k of Object.keys(rewriteEnds)) delete rewriteEnds[k];
  for (const k of Object.keys(rewriteStarts)) delete rewriteStarts[k];
  state.open = undefined;
  state.reached = Math.min(state.reached, 2);
  renderStepper();
}

function setDocument(id: string, title: string, text: string, hasImages: boolean, settings?: CheckSettings) {
  // A file opened after an example starts from the usual settings, not the example's.
  if (!settings && SAMPLES.some((x) => x.id === state.docId)) settings = DEFAULT_SETTINGS;
  state.docId = id;
  state.title = title;
  state.hasImages = hasImages;
  state.productsTouched = false;
  state.countriesTouched = false;
  if (settings) state.settings = { ...settings, countries: [...settings.countries], excludedCountries: [...settings.excludedCountries], channels: [...settings.channels] };
  setText(text);
  $<HTMLTextAreaElement>('editor').value = text;
  $('clear-copy').hidden = !text;
  fitEditor();
  syncSettingsForm();
  renderLongNotes();
}

// The paste box grows with its text, up to the cap set in the styles, then scrolls.
function fitEditor() {
  const area = $<HTMLTextAreaElement>('editor');
  area.style.height = 'auto';
  if (area.value) area.style.height = `${area.scrollHeight + 4}px`;
}

// An example already knows who it is for, so it goes straight to the results.
function loadSample(id: string) {
  const s = SAMPLES.find((x) => x.id === id);
  if (!s) return;
  if (state.editing) toggleEdit();
  setDocument(s.id, s.label, s.text, false, s.settings);
  state.reached = 3;
  goTo(3);
}

async function readFile(file: File) {
  const status = $('file-status');
  status.classList.remove('error');
  status.textContent = `Reading ${file.name} on your device...`;
  try {
    if (/\.json$/i.test(file.name)) {
      if (openHandoff(await file.text())) {
        status.textContent = `Opened ${file.name}, the copy and its sign-off record.`;
        return;
      }
      throw new ReadError('That is not a FairPromo sign-off file. Ask the person who sent it to save it again from the Sign-off step.');
    }
    const parsed = await parseFile(file);
    if (!parsed.text.trim()) throw new ReadError('No text was found in that file. If it is a scanned PDF, its text is a picture FairPromo cannot read. Paste the text instead.');
    state.typeTouched = false;
    setDocument(`file:${file.name}`, file.name, parsed.text, parsed.hasImages);
    status.textContent = `Read ${file.name}. Nothing was uploaded. The text is in the box above. Select Next when it looks right.`;
  } catch (e: unknown) {
    // Only FairPromo's own words reach the page. A library's error, such as a broken PDF, gets a plain message.
    status.textContent = e instanceof ReadError ? e.message : "We couldn't read that file. Try another file or paste the text.";
    status.classList.add('error');
  }
}

// Clearing takes the copy, its fixes and its answers out of this tab. Sign-off records stay until deleted on step 4.
function clearCopy(statusId: string) {
  if (state.editing) {
    state.editing = false;
    $('editor2').hidden = true;
    $('doc').hidden = false;
    $('doc-hint').hidden = false;
    $('edit').replaceChildren('Edit', h('span', { class: 'visually-hidden' }, ' your copy'));
  }
  ai = null;
  state.typeTouched = false;
  state.typeNeeded = false;
  setDocument('custom', 'Your copy', '', false, SAMPLES.some((x) => x.id === state.docId) ? DEFAULT_SETTINGS : undefined);
  state.reached = 1;
  try {
    sessionStorage.removeItem('fairpromo:work');
  } catch {
    // Storage can be blocked. Nothing was kept, so there is nothing to clear.
  }
  $('file-status').textContent = '';
  $('file-status').classList.remove('error');
  $('type-hint').textContent = '';
  $('country-hint').textContent = '';
  history.replaceState({ step: 1 }, '');
  goTo(1, false, false);
  $(statusId).textContent = 'Cleared. Your copy is no longer kept in this browser tab.';
  $('editor').focus();
}

// Editing starts from the copy with your fixes in it, so nothing you did is lost.
let editStart = '';
function toggleEdit() {
  const area = $<HTMLTextAreaElement>('editor2');
  state.editing = !state.editing;
  area.hidden = !state.editing;
  $('doc').hidden = state.editing;
  $('doc-hint').hidden = state.editing;
  // The hidden words tell a screen reader user what the button edits; sighted users see the panel heading.
  $('edit').replaceChildren(state.editing ? 'Done editing' : 'Edit', h('span', { class: 'visually-hidden' }, ' your copy'));
  if (state.editing) {
    editStart = fixed.text;
    area.value = editStart;
    area.rows = Math.min(24, Math.max(8, splitLines(editStart).length + 2));
    area.focus();
  } else {
    // Items you marked "not a problem" stay marked, with your reason, when the same rule still
    // fires on the same words after the edit. Line numbers move when you edit, words do not.
    const kept = report.findings
      .filter((f) => keyOf(f) in state.dismissed)
      .map((f) => ({ ruleId: f.ruleId, words: norm(f.match), reason: state.dismissed[keyOf(f)]! }));
    if (area.value !== editStart) {
      setText(area.value);
      $<HTMLTextAreaElement>('editor').value = area.value;
      state.reached = 3;
    }
    report = withAi(runCheck(state.text));
    for (const f of report.findings) {
      const k = kept.find((d) => d.ruleId === f.ruleId && d.words === norm(f.match));
      if (k && !(keyOf(f) in state.dismissed)) state.dismissed[keyOf(f)] = k.reason;
    }
    rerun();
    $('edit').focus();
  }
}

// ---------- Rendering ----------

// Wording marked as approved by compliance is remembered on this device. It is never skipped
// silently: the item still shows, says when it was marked, and a person chooses to skip it again.
interface Approved { ruleId: string; words: string; date: string }
let approved = store<Approved[]>('approved', []);
const APPROVED_REASON = 'Compliance has approved this wording';
const norm = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();
const approvalFor = (f: Finding) => approved.find((a) => a.ruleId === f.ruleId && a.words === norm(f.match));

function rerun() {
  report = withAi(runCheck(state.text));
  renderResults();
  void renderSignoff();
}

function renderResults() {
  fixed = buildFixed();
  renderHead();
  renderDoc();
  renderChecklist();
  renderReadability();
  keepWork();
}

const rulesRun = () =>
  PACKS.filter((p) => report.packs.includes(p.id)).reduce((n, p) => n + p.rules.filter((r) => ruleApplies(r, report.settings, report.products)).length, 0);
const REPO = 'https://github.com/growth-marketer-builds/fairpromo';

function listAnd(items: string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : (items[0] ?? '');
}

function settingsSentence() {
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

// The same rule flagging the same words more than once shows as one card with a count, so a long paste
// never becomes a wall of repeated cards. Each place is still marked in the copy, and a fix on the card
// applies to every place. groupOf maps each finding to its card; groups holds each card's findings.
let groupOf = new Map<string, string>();
let groups = new Map<string, Finding[]>();
function cardsOf(items: Finding[]): Finding[][] {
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

function openItem(key: string) {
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

function renderChecklist() {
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
              approved = approved.filter((a) => a !== approvalFor(f));
              save('approved', approved);
            }
            state.open = keyOf(f);
            renderResults();
          } }, approvalFor(f) ? 'Forget this approval' : 'Bring back'),
        ),
      ),
  );
}

function item(f: Finding, all: Finding[] = [f]): HTMLElement {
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
        approved = [...approved, { ruleId: f.ruleId, words: norm(f.match), date: new Date().toISOString().slice(0, 10) }];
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
function useSpan(f: Finding, start: number, end: number) {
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

// Suggest rewrites: the AI suggests, every rule checks each suggestion, and only what passes is offered.
async function suggestRewrites(body: HTMLElement, f: Finding, done: () => void, members: Finding[], button: HTMLButtonElement) {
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

function openRewrite(body: HTMLElement, f: Finding, done: () => void, members: Finding[] = [f], span?: { start: number; end: number; value: string }) {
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

async function copyText(text: string, button: HTMLButtonElement, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    button.replaceChildren(icon(ICONS.check), 'Copied');
  } catch {
    button.textContent = 'Select the text and copy it by hand';
  }
  setTimeout(() => button.replaceChildren(icon(ICONS.copy), label), 2500);
}

function renderReadability() {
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

// ---------- Exports ----------

function revisions() {
  return activeFindings()
    .filter((f) => isInline(f) && state.rewrites[keyOf(f)] !== undefined)
    .map((f) => ({ line: f.line, start: rwStart(f), end: rwEnd(f), replacement: state.rewrites[keyOf(f)] ?? '' }));
}

// Pasted copy has no file name, so files and records are named from its opening words instead of "Your copy".
function docTitle() {
  if (state.title && state.title !== 'Your copy') return state.title;
  const first = splitLines(state.text).find((l) => l.trim()) ?? '';
  const words = first.replace(/[^\p{L}\p{N}'’%£$€ -]+/gu, ' ').trim().split(/\s+/).filter(Boolean);
  return words.length ? words.slice(0, 6).join(' ') + (words.length > 6 ? '...' : '') : 'Your copy';
}

function fileBase() {
  return (docTitle() || 'copy').replace(/\.[a-z]+$/i, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'copy';
}

async function exportDocx() {
  const btn = $<HTMLButtonElement>('export-docx');
  btn.disabled = true;
  try {
    const { docxBlob } = await import('../../src/export/docx.js');
    download(`${fileBase()}.fairpromo.docx`, await docxBlob(state.text, effectiveReport(draftLead()), { revisions: revisions(), added: (f) => !!state.added[keyOf(f)], resolved: isFixed, raised: raisedOnOriginal() }), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  } finally {
    btn.disabled = false;
  }
}

// ---------- Sign-off ----------

const log = () => state.logs[state.docId] ?? [];

// The room: five readers push back before sign-off. Built from the findings, or written by the AI with the
// visitor's key. Either way every point is checked against the page each time it is shown.
let aiRoom: { docId: string; challenges: Challenge[] } | null = null;
const replies: Record<number, Challenge[]> = {};
function roomContext(): RoomContext {
  const lines = splitLines(state.text);
  return {
    text: state.text,
    findings: activeFindings().filter((f) => !isFixed(f)),
    rules: new Map(rulesInPlay(report, PACKS).map((r) => [r.id, r])),
    readability: report.readability,
    rewrites: revisions().map((r) => ({ line: r.line, original: (lines[r.line] ?? '').slice(r.start, r.end), replacement: r.replacement })),
  };
}
function renderRoom() {
  const ctx = roomContext();
  const fromAi = !!aiRoom && aiRoom.docId === state.docId;
  let checked: Checked[] = (fromAi ? aiRoom!.challenges : fixedChallenges(ctx)).map((c) => verifyChallenge(c, ctx));
  // Points built from the rules restate the page, so they say so; only an AI point can earn "Quote found".
  const fromChecks = new Set<Checked>(fromAi ? [] : checked);
  if (fromAi) {
    // A reader the AI gave nothing that checks out falls back to the points built from the rules.
    const built = fixedChallenges(ctx).map((c) => verifyChallenge(c, ctx));
    for (const p of ROOM) {
      if (checked.some((c) => c.persona === p.id && c.status !== 'dropped')) continue;
      const fallback = built.filter((c) => c.persona === p.id).slice(0, 1);
      for (const c of fallback) fromChecks.add(c);
      checked.push(...fallback);
    }
  }
  const kept = checked.filter((c) => c.status !== 'dropped');
  const dropped = checked.filter((c) => c.status === 'dropped');
  const order = (c: Checked) => ROOM.findIndex((p) => p.id === c.persona);
  kept.sort((a, b) => order(a) - order(b));
  const hasKey = !!($('ai-key') as HTMLInputElement).value.trim();
  const card = (c: Checked, i: number, reply = false): HTMLElement => {
    const who = ROOM.find((p) => p.id === c.persona)!;
    const answers = reply ? [] : (replies[i] ?? []).map((r) => verifyChallenge(r, ctx));
    const actions = h('div', { class: 'item-actions' });
    if (c.finding && !reply) {
      const f = c.finding;
      actions.append(h('button', { type: 'button', class: 'button secondary small', onclick: () => {
        goTo(3);
        openItem(keyOf(f));
      } }, 'Go to the fix', h('span', { class: 'visually-hidden' }, `: ${who.name}`)));
    }
    if (hasKey && !reply) {
      actions.append(h('button', { type: 'button', class: 'button ghost small', onclick: (e: Event) => openAnswer(li, c, i, e.currentTarget as HTMLButtonElement) }, 'Answer back', h('span', { class: 'visually-hidden' }, `: ${who.name}`)));
    }
    const li = h(
      reply ? 'div' : 'li',
      { class: `room-card ${c.status}${reply ? ' reply' : ''}` },
      h('p', { class: 'room-who' }, h('span', { class: 'avatar small', 'aria-hidden': 'true' }, who.short), ' ', h('strong', {}, reply ? `${who.name} replies` : who.name), ' ',
        fromChecks.has(c) && !reply ? h('span', { class: 'badge built' }, 'From the checks') : h('span', { class: `badge ${c.status}` }, c.status === 'checked' ? 'Quote found' : c.status === 'opinion' ? 'Opinion' : 'Dropped')),
      h('p', { class: 'says' }, c.says),
      c.ask ? h('p', { class: 'ask' }, h('strong', {}, 'What would settle it: '), c.ask) : null,
      h('p', { class: 'hint why' }, c.why),
      actions.childNodes.length ? actions : null,
      ...answers.map((r) => card(r, i, true)),
    );
    return li;
  };
  const voices = new Set(kept.map((c) => c.persona)).size;
  $('room-h').textContent = voices
    ? `Before you sign: ${plural(kept.length, 'point', 'points')} from ${voices} of ${ROOM.length} readers`
    : 'Before you sign: readers push back';
  const list = $('room-list');
  list.replaceChildren(...(kept.length ? kept.map((c, i) => card(c, i)) : [h('li', { class: 'room-card' }, h('p', {}, 'Nobody in the room has anything to push on. Every finding is fixed or set aside.'))]));
  $('room-dropped').replaceChildren(
    dropped.length
      ? h('details', { class: 'room-drop' }, h('summary', {}, `Dropped (${dropped.length}): points that were not tied to anything real`),
          h('ul', {}, ...dropped.map((c) => h('li', {}, h('strong', {}, `${ROOM.find((p) => p.id === c.persona)?.name ?? 'Someone'}: `), c.says, ' ', h('span', { class: 'hint' }, c.why)))))
      : '',
  );
  $('room-reset').hidden = !fromAi;
}

function openAnswer(li: HTMLElement, c: Checked, i: number, button: HTMLButtonElement) {
  if (li.querySelector('.answer')) return;
  const id = `answer-${i}`;
  const area = h('textarea', { id, rows: '2' });
  const status = h('p', { class: 'hint', role: 'status', 'aria-live': 'polite' });
  const box = h('div', { class: 'answer' },
    h('label', { for: id }, 'Your answer'),
    area,
    h('div', { class: 'item-actions' },
      h('button', { type: 'button', class: 'button primary small', onclick: async (e: Event) => {
        const send = e.currentTarget as HTMLButtonElement;
        if (!area.value.trim()) { area.focus(); return; }
        send.disabled = true;
        status.textContent = 'Waiting for their reply.';
        try {
          const { system, user } = replyPrompt(roomContext(), c, area.value.trim());
          const raw = await askModel(($('ai-provider') as HTMLSelectElement).value as SecondReadProvider['id'], ($('ai-key') as HTMLInputElement).value, ($('ai-model') as HTMLInputElement).value, system, user, ROOM_SCHEMA, 'room');
          const got = parseRoom(raw).filter((r) => r.persona === c.persona).slice(0, 1);
          if (!got.length) throw new Error('The AI reply could not be read');
          replies[i] = [...(replies[i] ?? []), ...got];
          renderRoom();
        } catch (err) {
          status.textContent = `No reply: ${(err as Error).message}`;
          send.disabled = false;
        }
      } }, 'Send'),
      h('button', { type: 'button', class: 'button ghost small', onclick: () => { box.remove(); button.focus(); } }, 'Cancel')),
    status);
  li.append(box);
  area.focus();
}

function setupRoom() {
  const status = $('room-status');
  $('room-ai').addEventListener('click', async () => {
    const key = ($('ai-key') as HTMLInputElement).value;
    if (!key.trim()) {
      status.textContent = 'The AI readers use your own key. Add it under the AI second read in step 3, then come back.';
      return;
    }
    const btn = $('room-ai') as HTMLButtonElement;
    btn.disabled = true;
    status.textContent = 'Asking the AI readers. Each point is checked against your copy before it is shown.';
    try {
      const { system, user } = roomPrompt(roomContext());
      const raw = await askModel(($('ai-provider') as HTMLSelectElement).value as SecondReadProvider['id'], key, ($('ai-model') as HTMLInputElement).value, system, user, ROOM_SCHEMA, 'room');
      aiRoom = { docId: state.docId, challenges: parseRoom(raw) };
      for (const k of Object.keys(replies)) delete replies[Number(k)];
      renderRoom();
      const all = aiRoom.challenges.map((c) => verifyChallenge(c, roomContext()));
      const lost = all.filter((c) => c.status === 'dropped').length;
      status.textContent = `The AI readers made ${plural(all.length, 'point', 'points')}.${lost ? ` ${lost} ${lost === 1 ? 'was' : 'were'} dropped because ${lost === 1 ? 'it was' : 'they were'} not tied to anything real.` : ''}`;
    } catch (e) {
      status.textContent = (e as Error).message === TOOK_TOO_LONG ? 'The AI took too long, so it was stopped. The readers built from the rules are still here.' : `The AI readers did not answer: ${(e as Error).message}. The readers built from the rules are still here.`;
    } finally {
      btn.disabled = false;
    }
  });
  $('room-reset').addEventListener('click', () => {
    aiRoom = null;
    for (const k of Object.keys(replies)) delete replies[Number(k)];
    renderRoom();
    status.textContent = 'Showing the readers built from the rules.';
  });
}
setupRoom();

async function renderSignoff() {
  renderRoom();
  const entries = log();
  const hash = await sha256(normalise(fixed.text));
  const next = nextStage(entries, hash);
  const cleared = next === 'done';

  const stages: HTMLElement[] = STAGES.map((s) => {
    const done = cleared || STAGES.indexOf(s) < STAGES.indexOf(next as Stage);
    const current = next === s;
    return h(
      'li',
      { class: done ? 'done' : current ? 'current' : '', 'aria-current': current ? 'step' : false },
      done ? icon(ICONS.check) : h('span', { class: 'q-num', 'aria-hidden': 'true' }, String(STAGES.indexOf(s) + 1)),
      `${STAGE_TEXT[s]}${done ? ' approved' : current ? ': up next' : ''}`,
    );
  });
  if (cleared) stages.push(h('li', { class: 'cleared' }, icon(ICONS.check), 'Signed off by all three reviewers'));
  $('stages').replaceChildren(...stages);

  // Sign-off is never blocked, but open must-fix items are said out loud before anyone approves.
  const openMust = cardCounts(openFindings()).high;
  const openNote = $('open-note');
  const items = `${openMust} must-fix ${openMust === 1 ? 'item' : 'items'}`;
  openNote.hidden = openMust === 0;
  openNote.textContent = cleared
    ? `Signed off with ${items} still open in FairPromo. The reasons each reviewer gave are in the record.`
    : `${items[0]!.toUpperCase()}${items.slice(1)} ${openMust === 1 ? 'is' : 'are'} still open in FairPromo. To approve anyway, give your reason in Comments. It goes into the record.`;

  $('coverage-note-4').hidden = !notFullyChecked();
  $('coverage-note-4').replaceChildren(...(notFullyChecked() ? [h('strong', {}, 'Not fully checked. '), `${gapSentence()} Approving here does not cover the rules FairPromo does not have.`] : []));

  document.querySelector('label[for="comments"]')!.textContent = openMust > 0 && !cleared
    ? 'Comments (needed if you approve with must-fix items open)'
    : 'Comments (optional)';

  const form = $<HTMLFormElement>('signoff');
  form.hidden = cleared;
  if (!cleared) {
    // When someone asks for changes, say plainly where it goes next and why.
    const last = entries[entries.length - 1];
    const sentBack = last && last.decision !== 'approve' && last.documentHash === hash;
    $('next-stage').textContent = sentBack
      ? `${STAGE_TEXT[last.stage]} ${last.decision === 'reject' ? 'rejected this version' : 'asked for changes'}. Make the changes, then ${STAGE_TEXT[next].toLowerCase()} signs off again.`
      : `${STAGE_TEXT[next]}: record your decision`;
  }

  const result = await verifyLog(entries, fixed.text);
  const lastApproval = [...entries].reverse().find((e) => e.decision === 'approve');
  const changed = !!lastApproval && !result.matchesLastApproval;
  const changedText = changed
    ? `This copy has changed since ${STAGE_TEXT[lastApproval.stage].toLowerCase()} approved it on ${formatWhen(lastApproval.timestamp)}. It needs sign-off again.`
    : '';
  for (const id of ['changed-note', 'changed-note-4']) {
    $(id).hidden = !changed;
    $(id).textContent = changedText;
  }

  const status = $('log-status');
  status.replaceChildren();
  if (entries.length) {
    status.append(
      result.intact
        ? h('span', { class: 'ok' }, 'Record checked: nothing has changed since each decision was saved.')
        : h('span', { class: 'bad' }, `Record problem: ${result.problems.filter((p) => p.startsWith('Entry')).join(' ')}`),
    );
  } else status.textContent = 'No decisions yet. The first one will show here.';

  $('log').replaceChildren(
    ...entries.map((e) =>
      h(
        'li',
        {},
        h('strong', {}, `${STAGE_TEXT[e.stage]}: ${LOGGED[e.decision] ?? e.decision}`),
        ` by ${e.reviewer}, ${e.role}, ${formatWhen(e.timestamp)}. Version ${e.documentVersion}. Open findings at the time: ${e.findings.high} must fix, ${e.findings.medium} should fix, ${e.findings.low} to check${e.findings.dismissed ? `, and ${e.findings.dismissed} dismissed by the writer` : ''}.`,
        e.comments ? h('div', {}, `Comments: ${e.comments}`) : null,
        h('div', { class: 'fingerprint' }, `Text fingerprint ${e.documentHash.slice(0, 16)}... Entry fingerprint ${e.entryHash.slice(0, 16)}...`),
      ),
    ),
  );
  for (const id of ['export-pdf', 'export-csv', 'clear-log']) $<HTMLButtonElement>(id).disabled = entries.length === 0;
}

async function onSignoff(e: Event) {
  e.preventDefault();
  const err = $('signoff-error');
  err.textContent = '';
  // Errors scroll into view, so a message under the fold is never missed.
  const say = (m: string) => {
    // A new error replaces the last "decision saved" note, so the two never sit side by side.
    $('log-status').querySelector(':scope > strong')?.remove();
    err.textContent = m;
    err.scrollIntoView({ block: 'nearest' });
  };
  const val = (id: string) => $<HTMLInputElement>(id).value.trim();
  const missing = (['reviewer', 'role'] as const).find((id) => !val(id));
  for (const id of ['reviewer', 'role']) {
    $(id).removeAttribute('aria-invalid');
    $(id).removeAttribute('aria-describedby');
  }
  if (missing) {
    say(missing === 'reviewer' ? 'Add your name.' : 'Add your role.');
    // The field is marked as wrong and linked to the message, so a screen reader reads both together.
    $(missing).setAttribute('aria-invalid', 'true');
    $(missing).setAttribute('aria-describedby', 'signoff-error');
    $(missing).focus();
    return;
  }
  const hash = await sha256(normalise(fixed.text));
  const next = nextStage(log(), hash);
  if (next === 'done') return;
  const decision = readChecked('decision')[0] as Decision | undefined;
  if (!decision) {
    say('Choose your decision: approve, ask for changes or reject.');
    document.querySelector<HTMLInputElement>('input[name="decision"]')?.focus();
    return;
  }
  const last = log()[log().length - 1];
  if (decision === 'approve' && last && last.decision !== 'approve' && last.documentHash === hash) {
    say(`${STAGE_TEXT[last.stage]} sent this version back, and it has not changed since. Make the changes first, then approve the new version.`);
    return;
  }
  const sameName = log().find((x) => x.decision === 'approve' && x.documentHash === hash && x.reviewer.trim().toLowerCase() === val('reviewer').toLowerCase());
  if (decision === 'approve' && sameName) {
    say(`${sameName.reviewer} already approved this version for ${STAGE_TEXT[sameName.stage].toLowerCase()}. Each stage needs a different person.`);
    $('reviewer').focus();
    return;
  }
  const openMust = cardCounts(openFindings()).high;
  if (decision === 'approve' && openMust > 0 && val('comments').split(/\s+/).filter(Boolean).length < 5) {
    say(`${openMust} must-fix ${openMust === 1 ? 'item is' : 'items are'} still open. To approve anyway, explain why in Comments, in a full sentence of at least five words.`);
    $('comments').focus();
    return;
  }
  try {
    state.logs[state.docId] = await addApproval(log(), fixed.text, signoffReport(), {
      stage: next,
      reviewer: val('reviewer'),
      role: val('role'),
      decision,
      comments: val('comments') || undefined,
      firstUse: val('first-use') || undefined,
      lastUse: val('last-use') || undefined,
    });
    save('logs', state.logs);
    for (const id of ['reviewer', 'role', 'comments']) $<HTMLInputElement>(id).value = '';
    // The next reviewer starts with a clean choice, never the last person's decision.
    document.querySelectorAll<HTMLInputElement>('input[name="decision"]').forEach((i) => (i.checked = false));
    await renderSignoff();
    const status = $('log-status');
    status.prepend(h('strong', {}, `${STAGE_TEXT[next]} decision saved. `));
    $('log-h').focus();
  } catch (x) {
    say((x as Error).message);
  }
}

/**
 * Draws a line the PDF font cannot show (for example a reviewer named 王伟) as a picture, using the fonts on
 * this device, so the record keeps every name as it was typed. Text wraps at spaces, or between characters
 * in scripts written without them.
 */
function drawText(text: string, sizePt: number, bold: boolean, maxWidthPt: number): TextImage[] | null {
  const scale = 4;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const font = `${bold ? '700 ' : ''}${sizePt * scale}px Helvetica, Arial, "Noto Sans", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.font = font;
  const max = maxWidthPt * scale;
  const lines: string[] = [];
  let cur = '';
  for (const token of text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]|\S+\s*|\s+/gu) ?? []) {
    if (cur && ctx.measureText(cur + token).width > max) {
      lines.push(cur.trimEnd());
      cur = token.trimStart();
    } else cur += token;
  }
  if (cur.trim()) lines.push(cur.trimEnd());
  return lines.map((line) => {
    canvas.width = Math.max(1, Math.ceil(ctx.measureText(line).width) + 2);
    canvas.height = Math.ceil(sizePt * 1.3 * scale);
    ctx.font = font;
    ctx.fillStyle = '#000000';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(line, 0, sizePt * scale);
    return { data: canvas.toDataURL('image/png'), w: canvas.width / scale, h: canvas.height / scale };
  });
}

async function exportPdf() {
  const { approvalLogPdf } = await import('../../src/export/approval-pdf.js');
  // Every problem found in the first check, plus any an edit raised, each with what happened to it.
  const outcome = (f: Finding) =>
    keyOf(f) in state.dismissed ? `Marked not an issue. Reason: ${state.dismissed[keyOf(f)]}.` : isFixed(f) ? 'Fixed in this draft.' : 'Still open.';
  const row = (f: Finding, out: string) => ({ title: f.title, severity: SEV[f.severity].word, source: f.source.citation, outcome: out, words: f.line >= 0 && !f.missing && !f.insert ? f.match.trim() : undefined });
  const changes = [...report.findings.map((f) => row(f, outcome(f))), ...raisedByFixes().map((f) => row(f, 'Still open. Raised by an edit.'))];
  const pdf = approvalLogPdf(log(), await verifyLog(log(), fixed.text), docTitle(), fixed.text, changes, drawText);
  download(`${fileBase()}.signoff-record.pdf`, pdf.output('arraybuffer'), 'application/pdf');
}

let clearArmed = false;
function clearLog() {
  const btn = $('clear-log');
  if (!clearArmed) {
    clearArmed = true;
    btn.textContent = 'Select again to delete it for good';
    setTimeout(() => {
      clearArmed = false;
      btn.textContent = 'Delete this record';
    }, 5000);
    return;
  }
  clearArmed = false;
  btn.textContent = 'Delete this record';
  delete state.logs[state.docId];
  save('logs', state.logs);
  void renderSignoff();
}

// ---------- Work kept while the tab is open ----------

// The copy and every decision on it are kept for this tab only, so a reload or the Back button never loses
// them, and nothing is left behind on a shared computer once the tab is closed.
interface Work {
  docId: string;
  title: string;
  text: string;
  hasImages: boolean;
  settings: CheckSettings;
  typeTouched: boolean;
  productsTouched?: boolean;
  countriesTouched?: boolean;
  dismissed: Record<string, string>;
  rewrites: Record<string, string>;
  rewriteEnds: Record<string, number>;
  added: Record<string, true>;
  step: number;
  reached: number;
}
let restoring = false;
function work(): Work {
  const { docId, title, text, hasImages, settings, typeTouched, productsTouched, countriesTouched, dismissed, rewrites, added, step, reached } = state;
  return { docId, title, text, hasImages, settings, typeTouched, productsTouched, countriesTouched, dismissed, rewrites, rewriteEnds: { ...rewriteEnds }, added, step, reached };
}
function keepWork() {
  if (restoring) return;
  try {
    // The AI second read's findings are kept with the copy for this tab, so a reload does not lose
    // what the user paid for. They are left out of the sign-off file, which holds only work().
    const aiNow = ai && ai.docId === state.docId ? { ai } : {};
    sessionStorage.setItem('fairpromo:work', JSON.stringify({ ...work(), ...aiNow }));
  } catch {
    // Private windows can block storage. The page still works; it just forgets on reload.
  }
}
/** Puts saved work back: the copy, the answers and every fix, skip and added warning. */
function applyWork(w: Partial<Work>): boolean {
  if (typeof w.text !== 'string' || !w.text.trim()) return false;
  restoring = true;
  setDocument(String(w.docId ?? 'custom'), String(w.title ?? 'Your copy'), w.text, !!w.hasImages, w.settings && Array.isArray(w.settings.countries) ? { ...DEFAULT_SETTINGS, ...w.settings } : undefined);
  state.typeTouched = !!w.typeTouched;
  state.productsTouched = !!w.productsTouched;
  state.countriesTouched = !!w.countriesTouched;
  state.dismissed = { ...(w.dismissed ?? {}) };
  state.rewrites = { ...(w.rewrites ?? {}) };
  state.added = { ...(w.added ?? {}) };
  Object.assign(rewriteEnds, w.rewriteEnds ?? {});
  state.reached = Math.max(1, Math.min(4, Number(w.reached) || 1));
  restoring = false;
  return true;
}
function restoreWork(): boolean {
  try {
    const raw = sessionStorage.getItem('fairpromo:work');
    const w = raw ? (JSON.parse(raw) as Partial<Work> & { ai?: typeof ai }) : null;
    if (!w || !applyWork(w)) return false;
    if (w.ai && w.ai.docId === state.docId && Array.isArray(w.ai.findings) && w.ai.findings.length) {
      ai = { docId: w.ai.docId, findings: w.ai.findings, provider: String(w.ai.provider ?? '') };
      const n = ai.findings.length;
      $('ai-status').textContent = `Kept from before the page reloaded: the AI second read found ${plural(n, 'more thing', 'more things')} to check, marked AI read. Run it again after you change the copy.`;
    }
    goTo(Math.max(1, Math.min(state.reached, Number(w.step) || 1)), false, false);
    // Rebuild the step history, so Back after a reload goes to the step before, not off the site.
    history.replaceState({ step: 1 }, '');
    for (let s = 2; s <= state.step; s++) history.pushState({ step: s }, '');
    return true;
  } catch {
    return false;
  }
}

// ---------- Passing the sign-off on ----------

// One file holds the copy, every decision on it and the sign-off record, so the next reviewer opens it
// on their own computer and carries on. The record's fingerprints show if the words changed on the way.
function exportHandoff() {
  // Pasted copy gets a name of its own, so its record never mixes with other pasted copy on the next computer.
  if (state.docId === 'custom') {
    const id = `copy:${Date.now().toString(36)}`;
    if (state.logs.custom) state.logs[id] = state.logs.custom;
    delete state.logs.custom;
    state.docId = id;
    save('logs', state.logs);
  }
  const file = { fairpromo: 1, saved: new Date().toISOString(), usFirm, work: work(), log: log() };
  download(`${fileBase()}.signoff-record.json`, JSON.stringify(file, null, 2), 'application/json');
  const next = log().length ? 'Send it to the next reviewer. They open it in FairPromo, by uploading it or dropping it on the first page.' : 'Send it to the first reviewer. They open it in FairPromo, by uploading it or dropping it on the first page.';
  $('handoff-status').textContent = `Saved ${fileBase()}.signoff-record.json. ${next}`;
}

function openHandoff(raw: string): boolean {
  try {
    const data = JSON.parse(raw) as { fairpromo?: number; promoproof?: number; usFirm?: UsFirm; work?: Partial<Work>; log?: ApprovalEntry[] };
    // Sign-off files saved before the rename carry the earlier name as their marker.
    if ((data.fairpromo ?? data.promoproof) !== 1 || !data.work || !applyWork(data.work)) return false;
    if (data.usFirm === 'adviser' || data.usFirm === 'broker' || data.usFirm === 'both') {
      usFirm = data.usFirm;
      document.querySelectorAll<HTMLInputElement>('input[name="us-firm"]').forEach((i) => (i.checked = i.value === usFirm));
    }
    const entries = Array.isArray(data.log) ? data.log : [];
    // The longer record wins, so opening an older copy never wipes decisions made since.
    if (entries.length >= log().length) {
      state.logs[state.docId] = entries;
      save('logs', state.logs);
    }
    // A reviewer sees the copy and what is still open before the sign-off form, not the form on its own.
    state.reached = 4;
    goTo(3);
    const last = entries[entries.length - 1];
    const note = $('handoff-note');
    note.textContent = last
      ? `Opened a sign-off file. ${entries.length === 1 ? 'One decision' : `${entries.length} decisions`} so far, the last by ${last.reviewer} (${last.role}). Read the copy and anything still open below, then press Next: sign-off to add yours.`
      : 'Opened a sign-off file. Nobody has signed off yet. Read the copy and anything still open below, then press Next: sign-off.';
    note.hidden = false;
    $('handoff-status').textContent = entries.length
      ? `Opened the sign-off file with ${entries.length} earlier ${entries.length === 1 ? 'decision' : 'decisions'}. Add yours above.`
      : 'Opened the sign-off file. Nobody has signed off yet.';
    return true;
  } catch {
    return false;
  }
}

// ---------- Start ----------

setupStatic();
syncSettingsForm();
window.addEventListener('popstate', (e) => {
  const step = Number((e.state as { step?: number } | null)?.step) || 1;
  goTo(Math.min(step, state.reached), true, false);
});
if (!restoreWork()) {
  history.replaceState({ step: 1 }, '');
  goTo(1, false, false);
}
// A shared link to the rule list opens it.
if (location.hash === '#all-rules') {
  $<HTMLDetailsElement>('all-rules').open = true;
  $('all-rules').scrollIntoView();
}

// The optional AI second read panel. Off unless the user runs it. The key is kept only in this page's
// memory for this visit and goes only to the company that issued it.
function setupSecondRead() {
  const sel = $('ai-provider') as HTMLSelectElement;
  const model = $('ai-model') as HTMLInputElement;
  const key = $('ai-key') as HTMLInputElement;
  const hint = $('ai-key-hint');
  const status = $('ai-status');
  const run = $('ai-run') as HTMLButtonElement;
  sel.replaceChildren(...SECOND_READ_PROVIDERS.map((p) => h('option', { value: p.id }, p.label)));
  const pick = () => {
    const p = SECOND_READ_PROVIDERS.find((x) => x.id === sel.value)!;
    model.value = p.model;
    hint.textContent = p.keyHint;
  };
  sel.addEventListener('change', pick);
  pick();
  run.addEventListener('click', async () => {
    if (!key.value.trim()) {
      status.textContent = 'Paste your key first.';
      key.focus();
      return;
    }
    run.disabled = true;
    status.textContent = 'Reading your copy. This can take a minute or two.';
    const provider = sel.value as SecondReadProvider['id'];
    try {
      const base = runCheck(state.text);
      const found = await secondRead(provider, key.value, model.value, state.text, base, PACKS);
      ai = { docId: state.docId, findings: found, provider };
      rerun();
      status.textContent = found.length
        ? `The AI found ${plural(found.length, 'more thing', 'more things')} to check. ${found.length === 1 ? 'It is' : 'They are'} in the list, marked AI read.`
        : 'The AI found nothing more than the rules did.';
    } catch (e) {
      const msg = (e as Error).message;
      // Plain words for the usual failures, the raw detail only when it is something else.
      status.textContent = msg === TOOK_TOO_LONG
        ? 'The AI second read took too long, so it was stopped after two minutes. Your rule results are still here. Try again, or try a shorter piece of copy.'
        : /\b404\b|not[_\s-]?found|does not exist|unknown model/i.test(msg)
        ? `The AI second read did not run: ${SECOND_READ_PROVIDERS.find((p) => p.id === provider)?.label ?? 'that company'} did not recognise the model name "${model.value.trim()}". Check the Model box.`
        : /\b401\b|\b403\b|api[- _]?key|authentication|unauthori[sz]ed|permission/i.test(msg)
        ? 'The AI second read did not run: the key was not accepted. Check that you copied the whole key, and that it belongs to the company picked above.'
        : /\b429\b|rate|quota|credit|billing/i.test(msg)
          ? 'The AI second read did not run: that key has hit its usage limit or has no credit left. Try again later or use another key.'
          : /failed to fetch|network|load failed|connection|timed?\s?out/i.test(msg)
            ? 'The AI second read did not run: the connection failed. Check you are online and try again.'
            : /\b5\d\d\b|server error|overloaded|unavailable/i.test(msg)
              ? 'The AI second read did not run: the AI company\'s service had a problem. Try again in a few minutes.'
              : /could not be read/i.test(msg)
                ? 'The AI second read did not finish: its reply could not be read. Try again.'
                : `The AI second read did not run: ${msg}`;
    } finally {
      run.disabled = false;
    }
  });
}
setupSecondRead();
