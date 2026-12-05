// Suggest rewrites. With the user's own key, the AI suggests a few ways to say the same thing that keep
// the selling point. None of them is trusted: each one goes back through every FairPromo rule, and it is
// only offered when the rules pass it, nothing new fires anywhere in the copy, and it brings in no
// number the copy did not already have. The page then shows what changed word by word and how much of
// the original it kept, so the writer can see the punch survived.
import { splitLines } from './engine.js';
import type { CheckSettings, Finding, Report, Rule } from './types.js';

/** The words the AI is asked to replace: the whole sentence, or only the flagged words when they repeat. */
export interface RewriteTarget {
  line: number;
  start: number;
  end: number;
  original: string;
  /** True when only the flagged words are replaced, so one rewrite fits every place they appear. */
  phrase: boolean;
}

// A speaker label or bullet at the start of a line stays as it is, so "VO:" or "- " is never rewritten away.
const LEAD = /^\s*(?:[-*•]\s+|\d+[.)]\s+|[A-Z][A-Za-z/ ]{0,20}:\s+)?/;

/** The sentence the finding sits in, or just its words when phrase is true. */
export function rewriteTarget(text: string, f: Finding, phrase = false): RewriteTarget {
  const line = splitLines(text)[f.line] ?? '';
  if (phrase) return { line: f.line, start: f.start, end: f.end, original: line.slice(f.start, f.end), phrase };
  let start = 0;
  const before = line.slice(0, f.start);
  const stop = /[.!?]["'”’)]*\s+/g;
  for (let m = stop.exec(before); m; m = stop.exec(before)) start = m.index + m[0].length;
  if (start === 0) {
    const lead = LEAD.exec(line)?.[0].length ?? 0;
    start = lead <= f.start ? lead : 0;
  }
  const after = /[.!?]["'”’)]*(?=\s|$)/.exec(line.slice(f.end));
  const end = after ? f.end + after.index + after[0].length : line.trimEnd().length;
  return { line: f.line, start, end: Math.max(end, f.end), original: line.slice(start, Math.max(end, f.end)), phrase };
}

export const REWRITE_SCHEMA = {
  type: 'object',
  properties: {
    options: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          keeps: { type: 'string' },
        },
        required: ['text', 'keeps'],
        additionalProperties: false,
      },
    },
  },
  required: ['options'],
  additionalProperties: false,
} as const;

export interface RewriteOption {
  text: string;
  /** The AI's one-line note on what selling point the option keeps. */
  keeps: string;
}

/** The findings whose flagged words sit inside the target, so one rewrite is asked to fix them all. */
export function findingsIn(target: RewriteTarget, findings: Finding[]): Finding[] {
  return findings.filter((f) => !f.missing && f.line === target.line && f.end > f.start && f.start < target.end && target.start < f.end);
}

export function rewritePrompt(
  copy: string,
  target: RewriteTarget,
  problems: Finding[],
  rules: Map<string, Rule>,
  settings: CheckSettings,
): { system: string; user: string } {
  const why = problems
    .map((f) => {
      const r = rules.get(f.ruleId);
      return `- "${f.match}": ${f.title}. ${f.plain} ${r?.explanation ?? f.explanation} [${f.source.citation}]`;
    })
    .join('\n');
  const system =
    'You rewrite marketing copy for financial products so it stays persuasive and stops breaking the rules listed. ' +
    'Keep the selling point, the tone, the reading level and every true fact, number and name in the original. ' +
    'Do not add any new number, rate, date, promise, product feature, award or claim that the original does not make. ' +
    'If the fix needs a fact only the brand knows, such as a time period, a source, a date or a fee, write a short placeholder in square brackets, like [period] or [source], and never make the fact up. ' +
    'Do not soften it into legal language; write it the way the brand would. ' +
    (target.phrase
      ? 'Replace only the words given, so the result still reads correctly in the sentence around them. '
      : 'Rewrite the whole sentence given, as one sentence or two short ones. ') +
    'Give three options that differ in approach. For each, say in one short sentence what selling point it keeps.';
  const s = settings;
  const context = copy.length > 6000 ? `${copy.slice(0, 6000)}\n[copy continues]` : copy;
  const user =
    `Settings: ${s.contentType}, ${s.audience} audience, for ${s.countries.join(', ') || 'no country'}.\n\n` +
    `The whole copy, for context:\n${context}\n\n` +
    `${target.phrase ? 'The words to replace' : 'The sentence to rewrite'}:\n${target.original}\n\n` +
    `What is wrong with it:\n${why}\n\n` +
    'Return JSON: {"options":[{"text":"...","keeps":"one short sentence"}]}';
  return { system, user };
}

/** Pulls the options out of a reply, even one wrapped in a code fence or a sentence. */
export function parseRewrites(raw: string): RewriteOption[] {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The AI reply could not be read');
  let data: { options?: unknown };
  try {
    data = JSON.parse(raw.slice(start, end + 1)) as { options?: unknown };
  } catch {
    throw new Error('The AI reply could not be read');
  }
  if (!Array.isArray(data.options)) throw new Error('The AI reply could not be read');
  const seen = new Set<string>();
  return data.options.flatMap((o) => {
    const x = o as Record<string, unknown>;
    if (typeof x.text !== 'string') return [];
    const text = x.text.replace(/\s*\n+\s*/g, ' ').trim();
    if (!text || seen.has(text.toLowerCase())) return [];
    seen.add(text.toLowerCase());
    return [{ text, keeps: typeof x.keeps === 'string' ? x.keeps.trim() : '' }];
  });
}

const numKey = (n: string) => n.replace(/,/g, '').replace(/\.0+$/, '');
// A number in words is still a number: "over five years" makes up a holding period as surely as "over 5 years".
// "One" and the like count only before a unit, so "one fund" or "no one" is not read as a figure; a multiplier such
// as "double" always counts.
const WORDS: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12',
  fifteen: '15', twenty: '20', thirty: '30', forty: '40', fifty: '50', sixty: '60', seventy: '70', eighty: '80', ninety: '90', hundred: '100', thousand: '1000', million: '1000000', billion: '1000000000',
};
const UNIT = '(?:(?:or\\s+more|plus)\\s+)?(?:years?|months?|weeks?|days?|decades?|per\\s*cent|percent|times|fold|pounds|dollars|euros|customers|clients|investors|people|members|users|savers|stars|funds|countries)\\b';
const WORD_NUMBER = new RegExp(`\\b(${Object.keys(WORDS).join('|')})(?:[- ](${Object.keys(WORDS).join('|')}))?\\s+(?=${UNIT})|\\b(double|twice|triple|treble|half|a\\s+decade|a\\s+dozen)\\b`, 'gi');
const MULTIPLIER: Record<string, string> = { double: 'x2', twice: 'x2', triple: 'x3', treble: 'x3', half: '0.5', 'a decade': '10', 'a dozen': '12' };
const numbersIn = (s: string) => [
  ...(s.match(/\d+(?:[.,]\d+)*/g) ?? []).map(numKey),
  ...[...s.matchAll(WORD_NUMBER)].map((m) => (m[3] ? MULTIPLIER[m[3].toLowerCase().replace(/\s+/g, ' ')]! : m[2] ? String(Number(WORDS[m[1]!.toLowerCase()]) + Number(WORDS[m[2].toLowerCase()])) : WORDS[m[1]!.toLowerCase()]!)),
];

/** Numbers in the rewrite that appear nowhere in the copy. Any one of them means the AI made up a figure. */
export function newNumbers(candidate: string, copy: string): string[] {
  const known = new Set(numbersIn(copy));
  return [...new Set(numbersIn(candidate).filter((n) => !known.has(n)))];
}

export type DiffPart = { kind: 'same' | 'del' | 'ins'; text: string };

/** A word-by-word diff (longest common run of words), for the before and after view. */
export function wordDiff(a: string, b: string): DiffPart[] {
  const x = a.split(/\s+/).filter(Boolean);
  const y = b.split(/\s+/).filter(Boolean);
  const key = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}%£$€]/gu, '');
  const n = x.length;
  const m = y.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) dp[i]![j] = key(x[i]!) === key(y[j]!) ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  const out: DiffPart[] = [];
  const push = (kind: DiffPart['kind'], w: string) => {
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.text += ` ${w}`;
    else out.push({ kind, text: w });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (key(x[i]!) === key(y[j]!)) {
      push('same', y[j]!);
      i++;
      j++;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) push('del', x[i++]!);
    else push('ins', y[j++]!);
  }
  while (i < n) push('del', x[i++]!);
  while (j < m) push('ins', y[j++]!);
  // A lone small word kept between two changes ("a", "of") reads as noise, so it joins the change around it.
  const tidy: DiffPart[] = [];
  out.forEach((d, k) => {
    const lone = d.kind === 'same' && !d.text.includes(' ') && STOP.has(d.text.toLowerCase().replace(/[^\p{L}]/gu, '')) && k > 0 && k < out.length - 1;
    if (!lone) return tidy.push({ ...d });
    tidy.push({ kind: 'del', text: d.text }, { kind: 'ins', text: d.text });
  });
  // Within each run of changes, show everything removed first, then everything added.
  const merged: DiffPart[] = [];
  for (let k = 0; k < tidy.length; ) {
    if (tidy[k]!.kind === 'same') {
      merged.push(tidy[k++]!);
      continue;
    }
    const del: string[] = [];
    const ins: string[] = [];
    while (k < tidy.length && tidy[k]!.kind !== 'same') (tidy[k]!.kind === 'del' ? del : ins).push(tidy[k++]!.text);
    if (del.length) merged.push({ kind: 'del', text: del.join(' ') });
    if (ins.length) merged.push({ kind: 'ins', text: ins.join(' ') });
  }
  // A word taken out in one place and put back in another has moved, not gone: it is shown once, unmarked, where it
  // now sits, so "hand-picked" is never struck through beside a note that says it was kept.
  const words = (kind: DiffPart['kind']) => merged.filter((d) => d.kind === kind).flatMap((d) => d.text.split(' ').map(key)).filter((w) => w && !STOP.has(w));
  const outs = words('del');
  const moved = new Map<string, number>();
  for (const w of words('ins')) if (w.length >= 6 && outs.includes(w)) moved.set(w, Math.min((moved.get(w) ?? 0) + 1, outs.filter((x) => x === w).length));
  if (!moved.size) return merged;
  const left = new Map(moved);
  const right = new Map(moved);
  const split: DiffPart[] = [];
  for (const d of merged) {
    if (d.kind === 'same') {
      split.push({ ...d });
      continue;
    }
    for (const w of d.text.split(' ')) {
      const k = key(w);
      const pool = d.kind === 'del' ? left : right;
      if ((pool.get(k) ?? 0) > 0) {
        pool.set(k, pool.get(k)! - 1);
        if (d.kind === 'ins') split.push({ kind: 'same', text: w });
        continue;
      }
      split.push({ kind: d.kind, text: w });
    }
  }
  const joined: DiffPart[] = [];
  for (const d of split) {
    const last = joined[joined.length - 1];
    if (last && last.kind === d.kind) last.text += ` ${d.text}`;
    else joined.push({ ...d });
  }
  // Keep the order: within a run of changes, removed words before added ones.
  const tidyRun: DiffPart[] = [];
  for (let k = 0; k < joined.length; ) {
    if (joined[k]!.kind === 'same') {
      tidyRun.push(joined[k++]!);
      continue;
    }
    const del: string[] = [];
    const ins: string[] = [];
    while (k < joined.length && joined[k]!.kind !== 'same') (joined[k]!.kind === 'del' ? del : ins).push(joined[k++]!.text);
    if (del.length) tidyRun.push({ kind: 'del', text: del.join(' ') });
    if (ins.length) tidyRun.push({ kind: 'ins', text: ins.join(' ') });
  }
  return tidyRun;
}

const STOP = new Set(
  'a all also an and any are as at be but by can every for from has have here how in into is it its just more most now of on or our so some than that the their them then there these they this to up very was we were what when which while who will with you your'.split(' '),
);

/**
 * How much of the original's punch a rewrite keeps: the numbers, and the main words that were not the
 * problem. The flagged words are left out of the count, since dropping them is the point.
 */
export function punchKept(original: string, rewritten: string, flagged: string[]): { numbers: [number, number]; words: [number, number]; lost: string[] } {
  const stem = (w: string) => w.replace(/(?:ing|ed|es|s)$/, '');
  // The flagged words, and other forms of them ("guarantee" for "guaranteed"), are what the rewrite is meant to drop.
  const bad = new Set(flagged.flatMap((f) => (f.toLowerCase().match(/[\p{L}'-]+/gu) ?? []).map(stem)));
  // Names (a capital letter after the first word, such as "Moorvane Growth Pot") are not the pitch, so they are left out.
  const names = new Set((original.match(/(?<=\S\s+)\p{Lu}[\p{L}'-]*/gu) ?? []).map((w) => w.toLowerCase()));
  const words = (s: string) => (s.toLowerCase().match(/[\p{L}'-]+/gu) ?? []).map((w) => w.replace(/^[-']+|[-']+$/g, '')).filter((w) => w.length > 2 && !STOP.has(w));
  const main = [...new Set(words(original).filter((w) => !bad.has(stem(w)) && !names.has(w)))];
  const now = new Set(words(rewritten));
  const nowStems = new Set([...now].map(stem));
  const keptWords = main.filter((w) => now.has(w) || nowStems.has(stem(w)));
  // A number inside the flagged words ("guaranteed returns of 7%") goes with them, so it is not counted as lost.
  const badNums = new Set(flagged.flatMap((f) => numbersIn(f)));
  const nums = [...new Set(numbersIn(original))].filter((n) => !badNums.has(n));
  const nowNums = new Set(numbersIn(rewritten));
  return {
    numbers: [nums.filter((n) => nowNums.has(n)).length, nums.length],
    words: [keptWords.length, main.length],
    lost: [...nums.filter((n) => !nowNums.has(n)), ...main.filter((w) => !keptWords.includes(w))],
  };
}

export interface Vetted extends RewriteOption {
  /**
   * pass: every rule passes it. fill: it has [placeholders] the writer fills in first, and it is checked
   * again then. held: it is not offered, for the reason given.
   */
  status: 'pass' | 'fill' | 'held';
  placeholders: string[];
  /** Plain reason an option was held back. */
  reason?: string;
  /** Findings still inside the rewritten words. */
  still: Finding[];
  /** Rules that now fire anywhere in the copy and did not before. */
  raised: Finding[];
  diff: DiffPart[];
  punch: ReturnType<typeof punchKept>;
}

/** The copy with the target replaced by the candidate. */
export function withRewrite(text: string, target: RewriteTarget, candidate: string): string {
  const lines = splitLines(text);
  const line = lines[target.line] ?? '';
  lines[target.line] = line.slice(0, target.start) + candidate + line.slice(target.end);
  return lines.join('\n');
}

/**
 * Puts one option back through every rule. It passes only when nothing fires inside the new words, no
 * rule fires anywhere that did not fire before (so a rewrite cannot drop a warning the copy needed), and it
 * brings in no new number.
 */
export function vetRewrite(
  text: string,
  target: RewriteTarget,
  option: RewriteOption,
  check: (t: string) => Report,
  before: Report,
  flagged: string[],
): Vetted {
  const diff = wordDiff(target.original, option.text);
  const punch = punchKept(target.original, option.text, flagged);
  const placeholders = [...new Set(option.text.match(/\[[^\]\n]{1,40}\]/g) ?? [])];
  const base = { ...option, diff, punch, placeholders, still: [] as Finding[], raised: [] as Finding[] };
  const held = (reason: string): Vetted => ({ ...base, status: 'held', reason });
  if (option.text.trim().toLowerCase() === target.original.trim().toLowerCase()) return held('It is the same as the original.');
  // Words in [brackets] are for the writer to fill in, so only the numbers outside them count.
  const made = newNumbers(option.text.replace(/\[[^\]\n]*\]/g, ' '), text);
  if (made.length) return held(`It brings in ${made.length === 1 ? 'a number' : 'numbers'} your copy does not have (${made.join(', ')}).`);
  const after = check(withRewrite(text, target, option.text));
  const end = target.start + option.text.length;
  const still = after.findings.filter((f) => !f.missing && f.line === target.line && f.end > f.start && f.start < end && target.start < f.end);
  // Counted rule by rule outside the rewritten words, so a second hit of a rule that already fired elsewhere is caught too.
  const inside = (f: Finding, from: number, to: number) => !f.missing && f.line === target.line && f.end > f.start && f.start < to && from < f.end;
  const count = (fs: Finding[]) => fs.reduce((m, f) => m.set(f.ruleId, (m.get(f.ruleId) ?? 0) + 1), new Map<string, number>());
  const had = count(before.findings.filter((f) => !inside(f, target.start, target.end)));
  const outside = after.findings.filter((f) => !inside(f, target.start, end));
  const now = count(outside);
  // Inside the new words, a rule the original words did not break is new too.
  const was = new Set(before.findings.filter((f) => inside(f, target.start, target.end)).map((f) => f.ruleId));
  const raised = [...outside.filter((f) => (now.get(f.ruleId) ?? 0) > (had.get(f.ruleId) ?? 0)), ...still.filter((f) => !was.has(f.ruleId) && !had.has(f.ruleId))];
  if (raised.length) return { ...held(`It sets off a rule that did not fire before: ${[...new Set(raised.map((f) => f.title))].join('; ')}.`), raised };
  // With placeholders in, the rules can only judge it once the real facts are there.
  if (placeholders.length) return { ...base, status: 'fill', still };
  if (still.length) return { ...held(`The rules still flag it: ${[...new Set(still.map((f) => f.title))].join('; ')}.`), still };
  return { ...base, status: 'pass' };
}

/**
 * Rewrites written by rules, not an AI, so a first visit with no key still gets something to take. Each takes
 * the promise out of the writer's own words: the promise words go, "will earn" becomes "could earn", and a
 * return figure asks for its period and source. They go through vetRewrite like any other option, so only
 * what every rule passes is offered.
 */
export function ruleRewrites(original: string): RewriteOption[] {
  const tidy = (t: string) =>
    t
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([,.;!?])/g, '$1')
      .replace(/,\s*([,.;!?])/g, '$1')
      .replace(/^\s*,\s*/, '')
      .replace(/^([a-z])/, (c) => c.toUpperCase())
      .trim();
  const PROMISE = String.raw`(?:guaranteed|assured|certain|risk[- ]free|riskless|sure[- ]?fire|locked[- ]in|safe|secure|fixed|stable|steady)`;
  const NOUN = String.raw`(?:returns?|profits?|gains?|income|yields?|growth|interest|payouts?)`;
  const strip = (t: string) =>
    t
      .replace(new RegExp(String.raw`\b${PROMISE}\s+(?=(?:(?:[\w%.£$€]+\s+){0,2})${NOUN}\b)`, 'gi'), '')
      .replace(/,?\s*\b(?:fully\s+|100%\s+)?(?:guaranteed|assured|risk[- ]free)\b,?/gi, ',')
      .replace(/,?\s*\b(?:so\s+)?(?:and\s+)?(?:you\s+)?(?:can(?:'|’)?t|cannot|won(?:'|’)?t|will\s+never)\s+lose(?:\s+(?:money|a\s+penny|out))?\b/gi, '')
      .replace(/,?\s*\b(?:with\s+)?(?:no|zero)\s+risk\b(?:\s+at\s+all)?/gi, '')
      .replace(/,?\s*\bso\s+you\s+can\s+relax\b/gi, '');
  const could = (t: string) => t.replace(/\b(you|it|your\s+money|your\s+savings|your\s+investment)\s+(?:will|shall)\s+(earn|make|grow|double|triple|return|beat)\b/gi, '$1 could $2');
  const figure = (t: string) =>
    t.replace(/([.!?]?)\s*$/, (_m, stop: string) => ` [over what period, and from what source]${stop || '.'}`);
  const seen = new Set<string>([original.trim().toLowerCase()]);
  const out: RewriteOption[] = [];
  const add = (text: string, keeps: string) => {
    const t = tidy(text);
    if (!t || seen.has(t.toLowerCase())) return;
    seen.add(t.toLowerCase());
    out.push({ text: t, keeps });
  };
  add(strip(original), 'Your own words, with the promise taken out.');
  add(could(strip(original)), 'Your own words, saying what could happen, not what will.');
  if (/\d\s?%/.test(original)) add(figure(could(strip(original))), 'Your figure, once you say what period it covers and where it comes from.');
  return out;
}
