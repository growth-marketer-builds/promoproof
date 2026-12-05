// The room: five readers push back on the copy before it is signed off. Every challenge has to point at
// something on the page: a finding the rules raised, a warning that is missing, a hard sentence, or a word
// a rewrite dropped. A challenge that points at nothing real, or quotes words or numbers the copy does
// not have, is dropped and listed. Without a key the challenges are built from the findings alone; with
// the visitor's own key an AI writes them and can answer back, and the same checks apply to every line.
import { splitLines } from './engine.js';
import type { Finding, Report, Rule } from './types.js';

export type RoomPersona = 'compliance' | 'regulator' | 'customer' | 'marketing' | 'journalist';

export const ROOM: { id: RoomPersona; name: string; short: string; cares: string }[] = [
  { id: 'compliance', name: 'Your compliance reviewer', short: 'CR', cares: 'whether each claim can be backed up and the right warnings are there' },
  { id: 'regulator', name: 'The regulator', short: 'RG', cares: 'whether an ordinary reader would be misled' },
  { id: 'customer', name: 'A first-time customer', short: 'CU', cares: 'what they think they are being promised' },
  { id: 'marketing', name: 'Your head of marketing', short: 'MK', cares: 'whether the fixed copy still sells' },
  { id: 'journalist', name: 'A consumer journalist', short: 'JN', cares: 'the line that would make a headline' },
];

export type Evidence =
  | { kind: 'finding'; ruleId: string; quote: string }
  | { kind: 'missing'; ruleId: string }
  | { kind: 'quote'; quote: string }
  | { kind: 'readability'; line: number }
  | { kind: 'rewrite'; quote: string };

export interface Challenge {
  persona: RoomPersona;
  says: string;
  /** What would settle it, in one line. */
  ask: string;
  evidence?: Evidence;
}

export type RoomStatus = 'checked' | 'opinion' | 'dropped';

export interface Checked extends Challenge {
  status: RoomStatus;
  /** What the challenge was checked against, or why it was dropped. */
  why: string;
  /** The finding it points at, so the page can open its fix. */
  finding?: Finding;
}

export interface RoomContext {
  text: string;
  /** Open findings only: dismissed ones are not up for debate. */
  findings: Finding[];
  rules: Map<string, Rule>;
  readability: Report['readability'];
  /** The writer's rewrites so far. */
  rewrites: { line: number; original: string; replacement: string }[];
}

const squash = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase();
const numKey = (n: string) => n.replace(/,/g, '').replace(/\.0+$/, '');
const numbersIn = (s: string) => (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map(numKey);
// Numbers written as words count as numbers, so "we lost three deals" cannot slip past the digit check.
const WORD_NUMBERS: Record<string, string> = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12',
  fifteen: '15', twenty: '20', thirty: '30', forty: '40', fifty: '50', sixty: '60', seventy: '70', eighty: '80', ninety: '90', hundred: '100',
  thousand: '1000', million: '1000000', billion: '1000000000', half: '0.5', twice: '2', double: '2', triple: '3', dozen: '12', dozens: '12',
  hundreds: '100', thousands: '1000', millions: '1000000',
};
const NUMBER_RE = new RegExp(`\\d+(?:[.,]\\d+)*|\\b(?:${Object.keys(WORD_NUMBERS).join('|')})\\b`, 'gi');
/** Each number in a point, in digits or words, with the words just before and after it. */
const numberSpots = (s: string) => [...s.matchAll(NUMBER_RE)].map((m) => ({ n: WORD_NUMBERS[m[0].toLowerCase()] ?? numKey(m[0]), before: s.slice(Math.max(0, m.index! - 12), m.index!), after: s.slice(m.index! + m[0].length, m.index! + m[0].length + 24) }));
/** A quote has to be real words: at least two words or six letters, so "is" proves nothing. */
const realQuote = (q: string) => q.trim().split(/\s+/).length >= 2 || q.trim().replace(/\W/g, '').length >= 6;
const lineOf = (lines: string[], i: number) => lines.slice(0, i + 1).filter((t) => t.trim()).length;
const matches = (f: Finding, ruleId: string) => f.ruleId === ruleId || !!f.also?.some((a) => a.ruleId === ruleId);

/** Numbers a line may quote: those in the copy, the line numbers, and the reading figures shown on the page. */
function allowedNumbers(ctx: RoomContext): Set<string> {
  const all = (t: string) => numberSpots(t).map((x) => x.n);
  const ok = new Set(all(ctx.text));
  ok.add(String(ctx.readability.score));
  ok.add(String(ctx.readability.averageSentenceLength));
  for (const h of ctx.readability.hardSentences) ok.add(String(h.words));
  for (const r of ctx.rewrites) for (const n of all(`${r.original} ${r.replacement}`)) ok.add(n);
  // Rule citations and the rules' own words carry numbers (COBS 4.6.2R, "the last five years"), and quoting them is fair.
  for (const f of ctx.findings) for (const n of all(`${f.source.citation} ${f.title} ${f.plain} ${f.suggestion}`)) ok.add(n);
  ok.add('100');
  return ok;
}

/** Numbers in a point that nothing on the page has. A line number counts only as a line number ("line 3"). */
function madeUp(text: string, ctx: RoomContext): string[] {
  const ok = allowedNumbers(ctx);
  const lines = Math.max(splitLines(ctx.text).filter((t) => t.trim()).length, 1);
  return numberSpots(text)
    .filter((x) => !ok.has(x.n) && !(/\blines?\s+(?:\d+\s*(?:,|and|to)\s*)*$/i.test(x.before) && Number(x.n) <= lines) && !/^\s*(?:or\s+[a-z]+\s+)?(?:short\s+)?sentences\b/i.test(x.after))
    .map((x) => x.n);
}

/** Checks one challenge against the page, and says what it was checked against or why it was dropped. */
export function verifyChallenge(c: Challenge, ctx: RoomContext): Checked {
  const lines = splitLines(ctx.text);
  const drop = (why: string): Checked => ({ ...c, status: 'dropped', why });
  if (!ROOM.some((p) => p.id === c.persona)) return drop('It came from a reader who is not in the room.');
  if (!c.says.trim()) return drop('It was empty.');
  const made = [...new Set([...madeUp(c.says, ctx), ...madeUp(c.ask, ctx)])];
  if (made.length) return drop(`It quotes ${made.length === 1 ? 'a number' : 'numbers'} your copy does not have (${made.join(', ')}).`);
  const e = c.evidence;
  if (!e) return { ...c, status: 'opinion', why: 'It does not point at anything on the page, so it is one reader’s view.' };
  const inCopy = (q: string) => !!q.trim() && squash(ctx.text).includes(squash(q));
  switch (e.kind) {
    case 'finding': {
      if (!inCopy(e.quote)) return drop(`It quotes words that are not in your copy ("${e.quote}").`);
      const f = ctx.findings.find((x) => matches(x, e.ruleId) && !x.missing && (squash(x.match).includes(squash(e.quote)) || squash(e.quote).includes(squash(x.match)) || squash(lines[x.line] ?? '').includes(squash(e.quote))));
      if (f) return { ...c, status: 'checked', why: `Matches the finding on line ${lineOf(lines, f.line)}: ${f.title}.`, finding: f };
      if (!ctx.rules.has(e.ruleId)) return drop('It names a rule that does not apply to this copy.');
      return { ...c, status: 'opinion', why: 'The words are in your copy, but the rules do not flag them there.' };
    }
    case 'missing': {
      const f = ctx.findings.find((x) => matches(x, e.ruleId) && x.missing);
      if (f) return { ...c, status: 'checked', why: `Matches the finding for the whole piece: ${f.title}.`, finding: f };
      return drop('It says something is missing that the rules found in place.');
    }
    case 'quote':
      if (!realQuote(e.quote)) return drop(`Its quote ("${e.quote}") is too short to point at anything.`);
      return inCopy(e.quote)
        ? { ...c, status: 'opinion', why: 'The words are in your copy. No rule covers this point, so it is one reader’s view.' }
        : drop(`It quotes words that are not in your copy ("${e.quote}").`);
    case 'readability': {
      const h = ctx.readability.hardSentences.find((x) => x.line === e.line);
      return h
        ? { ...c, status: 'checked', why: `Line ${lineOf(lines, h.line)} has a ${h.words}-word sentence.` }
        : drop('It says a sentence is hard to read, but that line has no long sentence.');
    }
    case 'rewrite': {
      const r = ctx.rewrites.find((x) => squash(x.original).includes(squash(e.quote)) && !squash(x.replacement).includes(squash(e.quote)));
      return r
        ? { ...c, status: 'checked', why: `Your rewrite on line ${lineOf(lines, r.line)} took out "${e.quote}".` }
        : drop('It says a rewrite took words out, but no rewrite did.');
    }
  }
}

// The flagged words, run on when they stop mid-phrase, so a reader never quotes half a thought and a mark
// never cuts one: "returned 11% last" reads as "returned 11% last year". Up to three more words, never past
// punctuation.
const DANGLING = /\b(?:last|first|next|your|our|my|the|a|an|of|for|to|in|on|with|by|per|over|than|and|or|at|from|every|each|this|that|its|their)$/i;
/** Where a flagged span should end so it does not stop on a word like "last" or "the". */
export function runOnEnd(line: string, start: number, end: number): number {
  let stop = end;
  const rest = line.slice(end).match(/^(?:\s+[^\s.,;:!?"“”()]+){1,3}/)?.[0] ?? '';
  const words = [...rest.matchAll(/\s+[^\s.,;:!?"“”()]+/g)];
  let i = 0;
  while (DANGLING.test(line.slice(start, stop).trim()) && i < words.length) stop += words[i++]![0].length;
  return stop;
}

const SAFE = new Set(['promissory-language', 'tax-guaranteed-income']);
/**
 * Words that read as a promise. Some rules in the promise checks catch other things (urgency, "suitable for
 * everyone", credit "regardless of status", "free"), so a reader only calls a line a promise, or says it sounds
 * like they can't lose, when its own words do.
 */
const PROMISE_WORDS = new RegExp(
  String.raw`\b(?:guarantee\w*|assured|certain(?:ty)?|risk[- ]free|no[- ]risk|can(?:'|’)?t\s+lose` +
    String.raw`|never\s+lose\w*|won(?:'|’)?t\s+lose` +
    String.raw`|(?:will|shall)\s+(?:earn|make|grow|double|triple|pay|return|beat)|promis\w*|safe(?:st)?` +
    String.raw`|secure[ds]?|protected|sure|locked[- ]in\s+(?:returns?|gains?|profits?)|returns?\s+of` +
    String.raw`|yields?\s+of|getting\s+rich|tax[- ]free)\b|\d+(?:\.\d+)?\s?%`,
  'i',
);
/** Lower-cases the first letter of a title to run it into a sentence, but leaves "SFC" or "FCA" as written. */
const runOn = (t: string) => (/^[A-Z][A-Z0-9]/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1));
const PAST = new Set(['performance-claims', 'forward-looking']);

/**
 * Challenges built from the findings alone, so the room works with no key. Each restates a finding, a rewrite or a
 * reading figure in one reader's words, so it agrees with the page by construction and is shown as built from the
 * checks, not as checked.
 */
export function fixedChallenges(ctx: RoomContext): Challenge[] {
  const lines = splitLines(ctx.text);
  const rank = (f: Finding) => (f.severity === 'high' ? 0 : f.severity === 'medium' ? 1 : 2);
  const open = [...ctx.findings].sort((a, b) => rank(a) - rank(b) || a.line - b.line);
  const inline = open.filter((f) => !f.missing && f.line >= 0 && f.end > f.start);
  const missing = open.filter((f) => f.missing);
  const at = (f: Finding) => `line ${lineOf(lines, f.line)}`;
  const quoted = (f: Finding) => (lines[f.line] ?? f.match).slice(f.start, runOnEnd(lines[f.line] ?? '', f.start, f.end)).trim() || f.match.trim();
  // What a reader can fairly say depends on the kind of problem: only a claim can be asked for its evidence.
  const EVIDENCE = new Set(['comparisons-rankings', 'performance-claims', 'ai-claims', 'testimonials-endorsements', 'forward-looking']);
  const CLAIM = new Set([...EVIDENCE, 'promissory-language', 'tax-guaranteed-income', 'incentives']);
  const out: Challenge[] = [];

  const first = inline[0];
  if (first) {
    const q = quoted(first);
    const says = EVIDENCE.has(first.check)
      ? `On ${at(first)} you say "${q}". What is that based on, and where would I find it?`
      : first.check === 'incentives'
        ? `${at(first).replace(/^l/, 'L')} offers "${q}". The rules do not allow that reward here, so I can't sign it off.`
        : SAFE.has(first.check) && PROMISE_WORDS.test(q)
          ? `On ${at(first)} you say "${q}". I can't sign off a promise like that.`
          : `I can't sign off "${q}" on ${at(first)} as it stands: ${runOn(first.title)}.`;
    out.push({ persona: 'compliance', says, ask: first.plain, evidence: { kind: 'finding', ruleId: first.ruleId, quote: q } });
  }
  // The customer takes a risk warning where there is one, so the compliance reviewer names a different gap.
  const risk = missing.find((f) => f.check === 'missing-disclosure' && /risk|lose|loss|capital/i.test(`${f.title} ${f.plain}`));
  const m = missing.find((f) => f !== risk) ?? (risk && !missing.some((f) => f !== risk) ? risk : undefined);
  if (m) out.push({ persona: 'compliance', says: `I can't sign this off yet: ${runOn(m.title)}.`, ask: m.plain, evidence: { kind: 'missing', ruleId: m.ruleId } });

  // Each reader takes different words where there are any, so the room does not repeat itself: two findings on
  // overlapping words ("guaranteed" and "guaranteed returns of 7%") count as the same words.
  const used = new Set<Finding>();
  const overlap = (a: Finding, b: Finding) => a.line === b.line && a.start < b.end && b.start < a.end;
  const taken = (f: Finding) => [...used].some((u) => u === f || overlap(u, f));
  const pick = (...prefs: (Finding | undefined)[]) => {
    const f = prefs.find((x) => x && !taken(x));
    if (f) used.add(f);
    return f;
  };
  if (first) used.add(first);
  const top = pick(...inline.filter((f) => f.severity === 'high'), ...inline);
  if (top) {
    const q = quoted(top);
    // The rule's title follows unless it only says back the words already quoted ("Guaranteed" used to describe a product).
    const named = [...top.title.matchAll(/["“]([^"”]+)["”]/g)].map((x) => x[1]!.toLowerCase());
    const restates = top.title.toLowerCase().includes(q.toLowerCase()) || named.some((w) => q.toLowerCase().includes(w));
    const why = restates ? '' : ` ${top.title}.`;
    const says = CLAIM.has(top.check)
      ? `Read the way an ordinary customer would read it, "${q}" on ${at(top)} is the line I would ask you about.${why}`
      : `"${q}" on ${at(top)} is where I would start.${why}`;
    const ask = EVIDENCE.has(top.check) ? `Show the evidence behind it, or change the words. The rule is ${top.source.citation}.` : `${top.plain} The rule is ${top.source.citation}.`;
    out.push({ persona: 'regulator', says, ask, evidence: { kind: 'finding', ruleId: top.ruleId, quote: q } });
  }

  const promise = pick(...inline.filter((f) => SAFE.has(f.check) && PROMISE_WORDS.test(quoted(f))));
  const past = promise ? undefined : pick(...inline.filter((f) => PAST.has(f.check)));
  if (promise) out.push({ persona: 'customer', says: `"${quoted(promise)}" sounds like I can't lose. Is that what you're telling me?`, ask: 'Say plainly what could go wrong, in the same place as the claim.', evidence: { kind: 'finding', ruleId: promise.ruleId, quote: quoted(promise) } });
  else if (past) out.push({ persona: 'customer', says: `You say "${quoted(past)}". So that is what I will get?`, ask: 'Say over what period and from what source, and that past results are no promise of future ones.', evidence: { kind: 'finding', ruleId: past.ruleId, quote: quoted(past) } });
  const warn = risk && risk !== m ? risk : missing.find((f) => f.check === 'missing-disclosure' && f !== m);
  if (warn) {
    const says = /past performance|past returns/i.test(`${warn.title} ${warn.plain}`)
      ? 'Nothing here tells me the past returns might not happen again.'
      : /tax/i.test(warn.title)
        ? 'Nothing here tells me whether the tax benefit applies to me.'
        : 'Nothing here tells me what happens if it goes wrong for me.';
    out.push({ persona: 'customer', says, ask: warn.plain, evidence: { kind: 'missing', ruleId: warn.ruleId } });
  }

  // A figure taken out of a promise ("guaranteed returns of 7%") should stay out, so only a past result is argued for.
  const PROMISE = /\b(?:guarantee\w*|promis\w*|risk[- ]free|zero[- ]risk|no[- ]risk|can(?:'|’)?t\s+lose|assured|certain|fixed\s+returns?)\b/i;
  for (const r of ctx.rewrites) {
    if (PROMISE.test(r.original)) continue;
    const lost = numbersIn(r.original).find((n) => !numbersIn(r.replacement).includes(n));
    if (!lost) continue;
    const quote = r.original.match(new RegExp(`[^\\s]*${lost.replace('.', '\\.')}[^\\s]*`))?.[0] ?? lost;
    out.push({ persona: 'marketing', says: `The rewrite on line ${lineOf(lines, r.line)} took out "${quote}". That was the hook. Can we keep it and add what the rules need around it?`, ask: 'If it is a past result, keep it with the period, the source and the past-performance warning the rule asks for.', evidence: { kind: 'rewrite', quote } });
    break;
  }
  const hard = [...ctx.readability.hardSentences].sort((a, b) => b.words - a.words)[0];
  if (hard) out.push({ persona: 'marketing', says: `Line ${lineOf(lines, hard.line)} runs to ${hard.words} words in one sentence. Most people will stop reading before the end.`, ask: 'Split it into two or three short sentences.', evidence: { kind: 'readability', line: hard.line } });

  // The journalist quotes a claim, never a warning that is in the wrong place or a missing legend.
  // A one-word quote ("cashback") is not a line anyone would print, so the journalist needs two words or more.
  const claims = inline.filter((f) => CLAIM.has(f.check) && quoted(f).split(/\s+/).length >= 2);
  const head = pick(...claims.filter((f) => f.line === lines.findIndex((l) => l.trim())), ...claims);
  if (head) out.push({ persona: 'journalist', says: `If I were writing about misleading money ads, "${quoted(head)}" is the line I would quote.`, ask: 'Change it so the claim would stand up if it were quoted on its own.', evidence: { kind: 'finding', ruleId: head.ruleId, quote: quoted(head) } });
  return out;
}

export const ROOM_SCHEMA = {
  type: 'object',
  properties: {
    challenges: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          persona: { type: 'string', enum: ROOM.map((p) => p.id) },
          says: { type: 'string' },
          ask: { type: 'string' },
          kind: { type: 'string', enum: ['finding', 'missing', 'quote', 'readability', 'rewrite', 'none'] },
          ruleId: { type: 'string' },
          quote: { type: 'string' },
          line: { type: 'integer' },
        },
        required: ['persona', 'says', 'ask', 'kind', 'ruleId', 'quote', 'line'],
        additionalProperties: false,
      },
    },
  },
  required: ['challenges'],
  additionalProperties: false,
} as const;

function evidenceBrief(ctx: RoomContext): string {
  const lines = splitLines(ctx.text);
  const f = ctx.findings.map((x) =>
    x.missing ? `- missing ${x.ruleId}: ${x.title}` : `- finding ${x.ruleId} on line ${lineOf(lines, x.line)} (index ${x.line}): "${x.match}". ${x.title}`,
  );
  const h = ctx.readability.hardSentences.map((x) => `- readability line index ${x.line}: ${x.words} words in one sentence`);
  const r = ctx.rewrites.map((x) => `- rewrite on line index ${x.line}: "${x.original}" became "${x.replacement}"`);
  return [...f, ...h, ...r].join('\n') || '- nothing flagged';
}

export function roomPrompt(ctx: RoomContext): { system: string; user: string } {
  const people = ROOM.map((p) => `- ${p.id}: ${p.name}, who cares about ${p.cares}`).join('\n');
  const system =
    'You play five readers who push back on a piece of financial marketing before it is signed off. ' +
    'Each reader gives one or two short, specific challenges in their own voice, and says in one line what would settle it. ' +
    'Every challenge must point at one item from the evidence list: kind finding (give its ruleId and quote the flagged words exactly), ' +
    'missing (give its ruleId), readability (give the line index), rewrite (quote the words the rewrite took out), ' +
    'or quote (words copied exactly from the copy, for a point no rule covers). Use kind none only for a pure opinion. ' +
    'Never quote a number that is not in the copy or the evidence list. Write plain, everyday sentences.';
  const numbered = splitLines(ctx.text).map((l, i) => `${i}: ${l}`).join('\n');
  const user =
    `The readers:\n${people}\n\nThe copy, with line indexes:\n${numbered}\n\nThe evidence list:\n${evidenceBrief(ctx)}\n\n` +
    'Return JSON: {"challenges":[{"persona":"...","says":"...","ask":"...","kind":"...","ruleId":"","quote":"","line":0}]}';
  return { system, user };
}

export function replyPrompt(ctx: RoomContext, c: Challenge, answer: string): { system: string; user: string } {
  const p = ROOM.find((x) => x.id === c.persona)!;
  const system =
    `You are ${p.name}, who cares about ${p.cares}. The writer has answered your challenge. ` +
    'Reply in two or three plain sentences: say whether the answer settles it and, if not, exactly what is still missing. ' +
    'Point at one item from the evidence list the same way as before (kind, ruleId, quote, line). Never quote a number that is not in the copy or the evidence list.';
  const user =
    `The copy:\n${ctx.text}\n\nThe evidence list:\n${evidenceBrief(ctx)}\n\nYour challenge: ${c.says}\nThe writer's answer: ${answer}\n\n` +
    `Return JSON: {"challenges":[{"persona":"${c.persona}","says":"...","ask":"...","kind":"...","ruleId":"","quote":"","line":0}]}`;
  return { system, user };
}

/** Reads the AI's challenges into the shared shape. Anything malformed is skipped. */
export function parseRoom(raw: string): Challenge[] {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('The AI reply could not be read');
  let data: { challenges?: unknown };
  try {
    data = JSON.parse(raw.slice(start, end + 1)) as { challenges?: unknown };
  } catch {
    throw new Error('The AI reply could not be read');
  }
  if (!Array.isArray(data.challenges)) throw new Error('The AI reply could not be read');
  return data.challenges.flatMap((x) => {
    const o = x as Record<string, unknown>;
    if (typeof o.persona !== 'string' || typeof o.says !== 'string') return [];
    const str = (k: string) => (typeof o[k] === 'string' ? (o[k] as string).trim() : '');
    const kind = str('kind');
    const evidence: Evidence | undefined =
      kind === 'finding' ? { kind, ruleId: str('ruleId'), quote: str('quote') }
      : kind === 'missing' ? { kind, ruleId: str('ruleId') }
      : kind === 'quote' ? { kind, quote: str('quote') }
      : kind === 'readability' ? { kind, line: typeof o.line === 'number' ? o.line : -1 }
      : kind === 'rewrite' ? { kind, quote: str('quote') }
      : undefined;
    return [{ persona: o.persona as RoomPersona, says: o.says.trim(), ask: str('ask'), evidence }];
  });
}
