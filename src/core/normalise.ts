/**
 * Puts copy into the plain form the rules are written for, and keeps a map back to the original so
 * every quote and highlight still lands on the words as the person wrote them.
 *
 * - Unicode compatibility forms are folded (NFKC), so fullwidth "ＧＵＡＲＡＮＴＥＥＤ" reads as
 *   "GUARANTEED" and a non-breaking space as a space.
 * - Zero-width characters and soft hyphens are dropped, so "guaran", a zero-width space and "teed" read as one word.
 * - Hyphen look-alikes (U+2010, U+2011, U+2012, U+2043, U+2212, U+FE63) become "-".
 * - Letters spaced out one by one ("G U A R A N T E E D", "G-U-A-R-A-N-T-E-E-D") are joined.
 * - Footnote marks on a word ("GUARANTEED*", "safe†", "returns¹", "[1]") are dropped, so the word is read.
 * - Digits for letters in a claim word ("gu4ranteed", "r1sk-free", "pr0fits") are read as the word.
 * - Cyrillic and Greek look-alike letters inside a Latin word ("guaranteеd" with a Cyrillic е) read as Latin.
 * - A claim word split by a hyphen ("Guaran-teed returns") is read as the word.
 * - Common misspellings of "guarantee" ("guarenteed", "garanteed", "garunteed") are read as the word.
 * - Percentages in words ("twenty-two percent", "nineteen point nine per cent") become figures.
 * - HTML tags are dropped and entities decoded, when the copy is HTML.
 *
 * Line breaks are never added or removed, so line numbers stay the same.
 */

export interface Normalised {
  text: string;
  /** For each line and each character of the normalised line, where its source starts in the original line. */
  starts: number[][];
  /** And where that source ends. */
  ends: number[][];
  /** The original lines. */
  original: string[];
}

const ZERO_WIDTH = /[\u200B\u200C\u200D\u2060\uFEFF\u00AD\u180E]/;
const HYPHENS = /[\u2010\u2011\u2012\u2043\u2212\uFE63]/;
const SUPERSCRIPT = /[\u00B9\u00B2\u00B3\u2070\u2074-\u2079]/;
/** Footnote marks on a word: "GUARANTEED*", "returns†", "safe[1]", and "*" or "†" at the start of a footnote. */
const FOOTNOTE_MARK = /(?<=[\p{L}%])(?:[*†‡§¶]+|\[(?:\d{1,2}|[a-z])\])(?=[\s.,;:!?)\]"'”’]|$)|(?<=^|[\s(\["“])[*†‡§¶]+(?=\p{L})/gu;
/** Digits written for letters inside a word: "gu4ranteed", "r1sk-free", "s4fe", "pr0fit". */
const LEET_WORD = /\b(?=[\p{L}\d@$]*\p{L})(?=[\p{L}\d@$]*[013457@$])[\p{L}013457@$]*\p{L}[\p{L}013457@$]*\b/gu;
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's' };
/** Words worth unscrambling: a digit-for-letter spelling of one of these is read as the word. */
/** A claim word split by a hyphen inside it ("Guaran-teed", "pro-fits") is read as the word. */
const SPLIT_WORD = /\b(\p{L}{2,})-(\p{L}{2,})\b/gu;
const SPLIT_TARGETS = /^(?:guarantee[ds]?|guaranteed|guaranteeing|profits?|profitable|returns?|gains?|certain|certainty|promised?|secure[ds]?|safest|wealth|income|riskless)$/i;
/** Latin look-alikes from Cyrillic and Greek, used inside a Latin word to hide it: "guaranteеd" with a Cyrillic е. */
const LOOKALIKE: Record<string, string> = {
  а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', һ: 'h', ӏ: 'l', ԛ: 'q', ԝ: 'w', ү: 'y',
  А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', І: 'I', Ј: 'J', Ѕ: 'S',
  α: 'a', ε: 'e', ο: 'o', ρ: 'p', τ: 't', υ: 'u', ι: 'i', κ: 'k', ν: 'v', Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Υ: 'Y', Χ: 'X',
};
/** A word that mixes Latin letters with Cyrillic or Greek ones. A word wholly in another script is left alone. */
const MIXED_SCRIPT = /(?=[\p{L}]*\p{Script=Latin})(?=[\p{L}]*[\p{Script=Cyrillic}\p{Script=Greek}])[\p{L}]+/gu;
const LEET_TARGETS = new RegExp(
  String.raw`^(?:guarantee[ds]?|guaranteed|risk|riskfree|risk-free|safe|safest|secure|profits?|returns?` +
    String.raw`|gains?|income|rich|money|certain|promised?|lose|loss|wealth|passive|double|triple|moon|lambo` +
    String.raw`|free)$`,
  'i',
);

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const UNIT = Object.keys(UNITS).sort((a, b) => b.length - a.length).join('|');
const TEN = Object.keys(TENS).join('|');
const UNDER_100 = String.raw`(?:(?:${TEN})(?:[- ](?:${UNIT}))?|(?:${UNIT}))`;
const NUMBER_WORDS = String.raw`(?:(?:${UNIT}|a|one)\s+hundred(?:\s+and)?(?:\s+${UNDER_100})?|${UNDER_100})(?:\s+point(?:\s+(?:${UNIT}))+)?`;
const PERCENT_IN_WORDS = new RegExp(String.raw`\b(${NUMBER_WORDS})(?=\s*(?:per\s?cent\b|percent\b|%))`, 'gi');

function wordsToNumber(words: string): string | undefined {
  const [whole, frac] = words.toLowerCase().split(/\s+point\s+/);
  let total = 0;
  let current = 0;
  for (const w of (whole ?? '').split(/[\s-]+/).filter((x) => x && x !== 'and')) {
    if (w in UNITS) current += UNITS[w]!;
    else if (w in TENS) current += TENS[w]!;
    else if (w === 'a') current += 1;
    else if (w === 'hundred') current = (current || 1) * 100;
    else return undefined;
  }
  total += current;
  if (!frac) return String(total);
  const digits = frac.split(/\s+/).map((w) => UNITS[w]);
  if (digits.some((d) => d === undefined || d > 9)) return undefined;
  return `${total}.${digits.join('')}`;
}

const MISSPELT_GUARANTEE = /\bg(?:ua|au|a|u)r(?:a|e|u|)n(?:t|tt)e{1,4}(d|s|ing)?\b/gi;

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '\u2013', mdash: '\u2014', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', pound: '£', euro: '€', copy: '©', reg: '®', trade: '™' };
const looksLikeHtml = (text: string) => /<\/?(?:p|div|span|b|i|em|strong|h[1-6]|a|br|ul|ol|li|img|script|style|table|tr|td|section|article|header|footer|body|html)\b[^>]*>/i.test(text);

/** A line being normalised: for each character, where its source starts and ends in the original line. */
type Track = { line: string; starts: number[]; ends: number[] };

/** Replaces each match of a pattern; every new character points at the whole source it replaced. */
function rewrite(cur: Track, pattern: RegExp, replace: (m: RegExpExecArray) => string | undefined): Track {
  const { line, starts, ends } = cur;
  const out: Track = { line: '', starts: [], ends: [] };
  const chars: string[] = [];
  let last = 0;
  pattern.lastIndex = 0;
  let m: RegExpExecArray | null;
  const keep = (i: number) => (chars.push(line[i]!), out.starts.push(starts[i]!), out.ends.push(ends[i]!));
  while ((m = pattern.exec(line))) {
    if (m[0].length === 0) {
      pattern.lastIndex++;
      continue;
    }
    const r = replace(m);
    if (r === undefined || r === m[0]) continue;
    for (let i = last; i < m.index; i++) keep(i);
    const from = starts[m.index]!;
    const to = ends[m.index + m[0].length - 1]!;
    for (let k = 0; k < r.length; k++) chars.push(r[k]!), out.starts.push(from), out.ends.push(to);
    last = m.index + m[0].length;
  }
  for (let i = last; i < line.length; i++) keep(i);
  out.line = chars.join('');
  return out;
}

function normaliseLine(original: string, html: boolean): Track {
  // Character by character: fold, drop and map hyphens.
  let cur: Track = { line: '', starts: [], ends: [] };
  const chars: string[] = [];
  let i = 0;
  for (const cp of original) {
    const at = i;
    i += cp.length;
    if (ZERO_WIDTH.test(cp)) continue;
    // A superscript footnote mark straight after a word ("guaranteed¹") is dropped before NFKC turns it into a digit.
    if (SUPERSCRIPT.test(cp) && /[\p{L}%]/u.test(chars[chars.length - 1] ?? '')) continue;
    const folded = HYPHENS.test(cp) ? '-' : cp.normalize('NFKC');
    // By UTF-16 unit, as strings index, so an emoji or other two-unit character keeps the map in step.
    for (let k = 0; k < folded.length; k++) chars.push(folded[k]!), cur.starts.push(at), cur.ends.push(i);
  }
  cur.line = chars.join('');
  if (html) {
    cur = rewrite(cur, /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->|<\/?[A-Za-z][^>]*>/g, (m) =>
      /^<\/?(?:p|div|h[1-6]|li|br|tr|td|section|article|header|footer)\b/i.test(m[0]) ? ' ' : '',
    );
    cur = rewrite(cur, /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m) => {
      const e = m[1]!;
      const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : /^#/.test(e) ? parseInt(e.slice(1), 10) : undefined;
      const ch = code !== undefined && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ENTITIES[e.toLowerCase()];
      if (ch === undefined) return undefined;
      return HYPHENS.test(ch) ? '-' : ZERO_WIDTH.test(ch) ? '' : ch.normalize('NFKC');
    });
  }
  // Letters spaced out one by one, five or more, with spaces, hyphens, dots or underscores: "G U A R A N T E E D",
  // "G-U-A-R-A-N-T-E-E-D". The same mark between every pair, so "U.S." or "e-mail" is left alone.
  cur = rewrite(cur, /\b[A-Za-z]([ .\-_])(?:[A-Za-z]\1){3,}[A-Za-z]\b/g, (m) => m[0].replace(/[ .\-_]/g, ''));
  cur = rewrite(cur, FOOTNOTE_MARK, () => '');
  cur = rewrite(cur, MIXED_SCRIPT, (m) => m[0].replace(/./gu, (c) => LOOKALIKE[c] ?? c));
  cur = rewrite(cur, SPLIT_WORD, (m) => (SPLIT_TARGETS.test(m[1]! + m[2]!) ? m[1]! + m[2]! : undefined));
  cur = rewrite(cur, LEET_WORD, (m) => {
    const plain = m[0].replace(/[013457@$]/g, (c) => LEET[c]!);
    return /\d|[@$]/.test(m[0]) && LEET_TARGETS.test(plain.replace(/-/g, '')) ? plain : undefined;
  });
  cur = rewrite(cur, MISSPELT_GUARANTEE, (m) => {
    const word = `guarantee${(m[1] ?? '').toLowerCase()}`;
    return m[0] === m[0].toUpperCase() ? word.toUpperCase() : /^[A-Z]/.test(m[0]) ? `G${word.slice(1)}` : word;
  });
  cur = rewrite(cur, PERCENT_IN_WORDS, (m) => wordsToNumber(m[1]!));
  // "12 percent" and "12 per cent" read as "12%", the form the rules are written for.
  cur = rewrite(cur, /(\d)\s*(?:per\s?cent|percent)\b/gi, (m) => `${m[1]}%`);
  return cur;
}

export function normalise(text: string): Normalised {
  const original = text.replace(/\r\n?/g, '\n').split('\n');
  const html = looksLikeHtml(text);
  const lines: string[] = [];
  const starts: number[][] = [];
  const ends: number[][] = [];
  for (const l of original) {
    const n = normaliseLine(l, html);
    lines.push(n.line);
    starts.push(n.starts);
    ends.push(n.ends);
  }
  return { text: lines.join('\n'), starts, ends, original };
}

/** Maps a span on a normalised line back to the original line. */
export function toOriginal(n: Normalised, line: number, start: number, end: number): { start: number; end: number; match: string } {
  const orig = n.original[line] ?? '';
  const st = n.starts[line];
  const en = n.ends[line];
  if (!st || !en || !st.length) return { start, end, match: orig.slice(start, end) };
  const s = start < st.length ? st[start]! : orig.length;
  const e = end > start ? en[Math.min(end, en.length) - 1]! : s;
  return { start: s, end: Math.max(s, e), match: orig.slice(s, Math.max(s, e)) };
}
