// Suggest rewrites: the AI suggests, the rules decide. Nothing is offered that a rule still flags, that sets
// off a new rule, or that makes up a number.
import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import { findingsIn, newNumbers, parseRewrites, punchKept, rewritePrompt, rewriteTarget, vetRewrite, wordDiff, withRewrite } from '../src/core/rewrite.js';
import { rulesInPlay } from '../src/core/second-read.js';
import type { CheckSettings } from '../src/core/types.js';

const s: CheckSettings = { contentType: 'social-post', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: ['public-social'] };
const text =
  'Grow your money with the Moorvane Growth Pot. Our funds have returned 9% a year, guaranteed, so you can relax.\n' +
  'Capital at risk. Past performance is not a reliable indicator of future results.';
const run = (t: string) => check(t, PACKS, s);
const before = run(text);
const guaranteed = before.findings.find((f) => f.ruleId === 'uk-fca/guaranteed-protected-secure')!;
const target = rewriteTarget(text, guaranteed);
const flagged = findingsIn(target, before.findings).map((f) => f.match);

describe('Suggest rewrites', () => {
  it('targets the whole sentence the problem sits in, and every problem inside it', () => {
    expect(target.original).toBe('Our funds have returned 9% a year, guaranteed, so you can relax.');
    expect(findingsIn(target, before.findings).map((f) => f.ruleId).sort()).toEqual(['uk-fca/guaranteed-protected-secure', 'uk-fca/past-performance-period-source', 'uk-fca/promised-returns']);
  });

  it('leaves a speaker label or bullet out of the sentence', () => {
    const t = 'VO: Returns are guaranteed with Moorvane.';
    const f = { ...guaranteed, line: 0, start: t.indexOf('guaranteed'), end: t.indexOf('guaranteed') + 10 };
    expect(rewriteTarget(t, f).original).toBe('Returns are guaranteed with Moorvane.');
    expect(rewriteTarget(t, f, true).original).toBe('guaranteed');
  });

  it('asks for the brand voice, placeholders for unknown facts and no new numbers', () => {
    const rules = new Map(rulesInPlay(before, PACKS).map((r) => [r.id, r]));
    const { system, user } = rewritePrompt(text, target, findingsIn(target, before.findings), rules, s);
    expect(system).toMatch(/never make the fact up/);
    expect(system).toMatch(/Do not add any new number/);
    expect(user).toContain(target.original);
    expect(user).toContain('"guaranteed"');
  });

  it('reads options, even in a fence, and drops blanks and repeats', () => {
    const raw = '```json\n{"options":[{"text":"A","keeps":"x"},{"text":"a","keeps":"y"},{"text":"  ","keeps":"z"},{"text":"B\\nC","keeps":"w"}]}\n```';
    expect(parseRewrites(raw)).toEqual([{ text: 'A', keeps: 'x' }, { text: 'B C', keeps: 'w' }]);
    expect(() => parseRewrites('nothing')).toThrow('could not be read');
  });

  it('holds back a fix that makes up a date', () => {
    const v = vetRewrite(text, target, { text: 'Our funds returned 9% a year over the five years to December 2025 (source: Moorvane), after fees.', keeps: 'Keeps the 9% figure.' }, run, before, flagged);
    // 2025 is not in the copy, so the made-up date holds it back.
    expect(v.status).toBe('held');
    expect(v.reason).toMatch(/2025/);
  });

  it('offers a placeholder option to fill in, and never calls it passed', () => {
    const v = vetRewrite(text, target, { text: 'Our funds returned 9% a year over [period] (source: [source]), and you can see every holding in the app.', keeps: 'Keeps the 9% figure.' }, run, before, flagged);
    expect(v.status).toBe('fill');
    expect(v.placeholders).toEqual(['[period]', '[source]']);
  });

  it('holds back a rewrite the rules still flag', () => {
    const v = vetRewrite(text, target, { text: 'Our funds have returned 9% a year, totally risk-free, so you can relax.', keeps: '' }, run, before, flagged);
    expect(v.status).toBe('held');
    expect(v.reason).toMatch(/still flag|did not fire before/);
  });

  it('holds back a rewrite that sets off a rule that was quiet before', () => {
    const v = vetRewrite(text, target, { text: 'Our funds are the best in the UK, so you can relax.', keeps: '' }, run, before, flagged);
    expect(v.status).toBe('held');
    expect(v.reason).toMatch(/did not fire before/);
    expect(v.raised.map((f) => f.ruleId)).toEqual(['uk-fca/comparisons-rankings']);
  });

  it('passes a fair rewrite and shows what it kept', () => {
    const v = vetRewrite(text, target, { text: 'Our funds are built for the long run, so you can relax.', keeps: 'Keeps the calm, long-term promise.' }, run, before, flagged);
    expect(v.status).toBe('pass');
    expect(v.still).toEqual([]);
    expect(v.raised).toEqual([]);
    // The 9% sat inside the flagged promise ("9% a year, guaranteed"), so dropping it is the fix, not a loss.
    expect(v.punch.numbers).toEqual([0, 0]);
    expect(v.punch.lost).not.toContain('9');
    expect(v.punch.lost.some((w) => /guarant/.test(w))).toBe(false);
    expect(withRewrite(text, target, v.text).split('\n')[0]).toBe('Grow your money with the Moorvane Growth Pot. Our funds are built for the long run, so you can relax.');
  });

  it('holds back a rewrite that deletes the risk warning the copy needs', () => {
    const t = 'Capital at risk. Invest in the Moorvane Growth Fund, built for the long run.';
    const r = run(t);
    const tg = { line: 0, start: 0, end: 16, original: 'Capital at risk.', phrase: false };
    const v = vetRewrite(t, tg, { text: 'Start today.', keeps: '' }, run, r, []);
    expect(v.status).toBe('held');
    expect(v.reason).toMatch(/did not fire before/);
  });

  it('finds made-up numbers and ignores ones the copy already has', () => {
    expect(newNumbers('Earn 9% a year, 1,000 customers', 'We pay 9% to 1000 savers')).toEqual([]);
    expect(newNumbers('Earn 12% a year', 'We pay 9%')).toEqual(['12']);
  });

  it('diffs word by word and counts what survived', () => {
    expect(wordDiff('Returns are guaranteed every year.', 'Returns can vary every year.')).toEqual([
      { kind: 'same', text: 'Returns' },
      { kind: 'del', text: 'are guaranteed' },
      { kind: 'ins', text: 'can vary' },
      { kind: 'same', text: 'every year.' },
    ]);
    const p = punchKept('Earn 4.5% on easy-access savings, guaranteed.', 'Earn 4.5% on easy-access savings, with no lock-in.', ['guaranteed']);
    expect(p.numbers).toEqual([1, 1]);
    expect(p.words[0]).toBe(p.words[1]);
    expect(p.lost).toEqual([]);
  });

  it('reads a number written in words as a made-up figure, but not a plain word', () => {
    expect(newNumbers('Our fund returned twelve per cent last year.', 'Our fund returned 9% last year.')).toEqual(['12']);
    expect(newNumbers('Double your savings in five years.', 'Grow your savings.')).toEqual(['x2', '5']);
    expect(newNumbers('One of our team will call you back.', 'Call us.')).toEqual([]);
    expect(newNumbers('Earn 5% over five years.', 'Earn 5% over 5 years.')).toEqual([]);
  });

  it('shows a word that only moved as kept, not as deleted and added', () => {
    const d = wordDiff('Guaranteed returns, built for retirement.', 'Built for retirement, with returns that can vary.');
    expect(d.filter((p) => p.kind === 'del').map((p) => p.text).join(' ')).not.toMatch(/retirement/i);
    expect(d.filter((p) => p.kind === 'ins').map((p) => p.text).join(' ')).not.toMatch(/retirement/i);
  });

  it('does not count the product name as punch the rewrite lost', () => {
    const p = punchKept('Invest in the Moorvane Growth Pot for guaranteed growth.', 'Invest for long-term growth.', ['guaranteed']);
    expect(p.lost).not.toContain('moorvane');
    expect(p.lost).not.toContain('pot');
  });

  it('never sends the same sentence back as a fix', () => {
    expect(vetRewrite(text, target, { text: target.original, keeps: '' }, run, before, flagged).status).toBe('held');
  });
});

describe('sample rewrites for the examples', () => {
  it('every rewrite the README quotes passes the rules in the demo', async () => {
    const { readFileSync } = await import('node:fs');
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    const { SAMPLES, SAMPLE_REWRITES } = await import('../site/src/samples.js');
    let quoted = 0;
    for (const [id, sets] of Object.entries(SAMPLE_REWRITES)) {
      const sample = SAMPLES.find((x) => x.id === id)!;
      const runS = (t: string) => check(t, PACKS, sample.settings);
      const r = runS(sample.text);
      for (const [sentence, opts] of Object.entries(sets)) {
        const f = r.findings.find((x) => !x.missing && rewriteTarget(sample.text, x).original === sentence);
        if (!f) continue;
        const t = rewriteTarget(sample.text, f);
        for (const o of opts.filter((x) => readme.includes(x.text))) {
          quoted++;
          expect(vetRewrite(sample.text, t, o, runS, r, findingsIn(t, r.findings).map((x) => x.match)).status, o.text).not.toBe('held');
        }
      }
    }
    expect(quoted).toBeGreaterThan(0);
  });

  it('each one replaces a flagged sentence, and each set offers at least one the rules pass', async () => {
    const { SAMPLES, SAMPLE_REWRITES } = await import('../site/src/samples.js');
    for (const [id, sets] of Object.entries(SAMPLE_REWRITES)) {
      const sample = SAMPLES.find((x) => x.id === id)!;
      const runS = (t: string) => check(t, PACKS, sample.settings);
      const r = runS(sample.text);
      for (const [sentence, opts] of Object.entries(sets)) {
        const f = r.findings.find((x) => !x.missing && rewriteTarget(sample.text, x).original === sentence);
        expect(f, `${id}: ${sentence}`).toBeDefined();
        const t = rewriteTarget(sample.text, f!);
        const v = opts.map((o) => vetRewrite(sample.text, t, o, runS, r, findingsIn(t, r.findings).map((x) => x.match)));
        expect(v.some((x) => x.status !== 'held'), `${id}: ${sentence}`).toBe(true);
      }
    }
  });
});
