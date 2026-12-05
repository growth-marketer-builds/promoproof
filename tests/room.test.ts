// The room: every challenge points at something real on the page, or it is dropped.
import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import { fixedChallenges, parseRoom, roomPrompt, verifyChallenge } from '../src/core/room.js';
import type { RoomContext } from '../src/core/room.js';
import { rulesInPlay } from '../src/core/second-read.js';
import type { CheckSettings } from '../src/core/types.js';

const s: CheckSettings = { contentType: 'social-post', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: ['public-social'] };
const text = 'Grow your money with the Moorvane Growth Pot from £100. Our funds have returned 9% a year, guaranteed, so you can relax.';
const report = check(text, PACKS, s);
const ctx = (over: Partial<RoomContext> = {}): RoomContext => ({
  text,
  findings: report.findings,
  rules: new Map(rulesInPlay(report, PACKS).map((r) => [r.id, r])),
  readability: report.readability,
  rewrites: [],
  ...over,
});

describe('the room', () => {
  it('builds challenges from the findings alone, and every one checks out', () => {
    const c = fixedChallenges(ctx());
    expect(c.map((x) => x.persona)).toContain('compliance');
    const v = c.map((x) => verifyChallenge(x, ctx()));
    expect(v.filter((x) => x.status !== 'checked')).toEqual([]);
    // No two readers quote the same or overlapping words.
    const quotes = c.flatMap((x) => (x.evidence?.kind === 'finding' ? [x.evidence.quote] : []));
    expect(quotes.every((q, i) => quotes.every((o, j) => i === j || (!q.includes(o) && !o.includes(q))))).toBe(true);
    const dash = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);
    expect(c.every((x) => !dash.test(x.says + x.ask))).toBe(true);
  });

  it('raises the missing risk warning', () => {
    const c = fixedChallenges(ctx());
    expect(c.some((x) => x.evidence?.kind === 'missing' && x.evidence.ruleId === 'uk-fca/past-performance-warning')).toBe(true);
  });

  it('gives marketing a say when a rewrite drops a past figure, never a promised one', () => {
    const past = [{ line: 0, original: 'Our funds returned 9% last year, so you can relax.', replacement: 'Our funds are built for the long run.' }];
    const mk = fixedChallenges(ctx({ rewrites: past })).find((x) => x.persona === 'marketing')!;
    expect(mk.says).toContain('"9%"');
    expect(mk.ask).toMatch(/past result/);
    expect(verifyChallenge(mk, ctx({ rewrites: past })).status).toBe('checked');
    const promised = [{ line: 0, original: 'Our funds have returned 9% a year, guaranteed, so you can relax.', replacement: 'Our funds are built for the long run.' }];
    expect(fixedChallenges(ctx({ rewrites: promised })).some((x) => x.evidence?.kind === 'rewrite')).toBe(false);
  });

  it('drops numbers written in words, and quotes too short to mean anything', () => {
    const v = (c: Parameters<typeof verifyChallenge>[0]) => verifyChallenge(c, ctx());
    expect(v({ persona: 'marketing', says: 'We lost thirty sign-ups to this.', ask: '', evidence: { kind: 'quote', quote: 'Moorvane Growth Pot' } }).status).toBe('dropped');
    expect(v({ persona: 'marketing', says: 'Line 1 is fine.', ask: 'Split it into two or three short sentences.', evidence: { kind: 'quote', quote: 'Moorvane Growth Pot' } }).status).toBe('opinion');
    expect(v({ persona: 'marketing', says: 'Odd.', ask: '', evidence: { kind: 'quote', quote: 'Pot' } }).status).toBe('dropped');
  });

  it('drops made-up quotes, made-up numbers, unknown rules and unknown readers', () => {
    const v = (c: Parameters<typeof verifyChallenge>[0]) => verifyChallenge(c, ctx());
    expect(v({ persona: 'compliance', says: 'x', ask: '', evidence: { kind: 'finding', ruleId: 'uk-fca/guaranteed-protected-secure', quote: 'triple your money' } }).status).toBe('dropped');
    expect(v({ persona: 'customer', says: 'Your fees are 37% higher than rivals.', ask: '', evidence: { kind: 'quote', quote: 'Moorvane Growth Pot' } }).why).toMatch(/\(37\)/);
    expect(v({ persona: 'compliance', says: 'x', ask: '', evidence: { kind: 'finding', ruleId: 'us-finra/made-up', quote: 'guaranteed' } }).status).toBe('dropped');
    expect(v({ persona: 'ceo' as never, says: 'x', ask: '' }).status).toBe('dropped');
    expect(v({ persona: 'marketing', says: 'x', ask: '', evidence: { kind: 'rewrite', quote: '9%' } }).status).toBe('dropped');
    expect(v({ persona: 'marketing', says: 'x', ask: '', evidence: { kind: 'readability', line: 0 } }).status).toBe('dropped');
    expect(v({ persona: 'compliance', says: 'x', ask: '', evidence: { kind: 'missing', ruleId: 'uk-fca/guaranteed-protected-secure' } }).status).toBe('dropped');
  });

  it('marks words with no rule behind them as one reader’s view', () => {
    const v = verifyChallenge({ persona: 'marketing', says: 'Pot sounds like a kitchen word.', ask: 'Try another name.', evidence: { kind: 'quote', quote: 'Growth Pot' } }, ctx());
    expect(v.status).toBe('opinion');
    expect(verifyChallenge({ persona: 'marketing', says: 'Feels flat.', ask: '' }, ctx()).status).toBe('opinion');
  });

  it('allows the copy’s own numbers and line numbers', () => {
    const v = verifyChallenge({ persona: 'regulator', says: 'Line 1 says 9% a year from £100.', ask: '', evidence: { kind: 'finding', ruleId: 'uk-fca/guaranteed-protected-secure', quote: 'guaranteed' } }, ctx());
    expect(v.status).toBe('checked');
    expect(v.finding?.ruleId).toBe('uk-fca/guaranteed-protected-secure');
  });

  it('sends the evidence list and reads the reply back', () => {
    const { user } = roomPrompt(ctx());
    expect(user).toContain('uk-fca/guaranteed-protected-secure');
    expect(user).toContain('missing uk-fca/past-performance-warning');
    const got = parseRoom('{"challenges":[{"persona":"customer","says":"Can I lose money?","ask":"Say so.","kind":"finding","ruleId":"uk-fca/guaranteed-protected-secure","quote":"guaranteed","line":0},{"persona":"regulator","says":"Hm.","ask":"","kind":"none","ruleId":"","quote":"","line":0},{"says":"no persona"}]}');
    expect(got).toHaveLength(2);
    expect(got[0]!.evidence).toEqual({ kind: 'finding', ruleId: 'uk-fca/guaranteed-protected-secure', quote: 'guaranteed' });
    expect(got[1]!.evidence).toBeUndefined();
    expect(() => parseRoom('nope')).toThrow('could not be read');
  });

  it('fits each reader line to the kind of problem, and never quotes half a phrase', () => {
    const crypto = 'Get £25 in free BTC when you sign up. Our ISA returned 11% last year. Crypto is high risk and you may lose all your money.';
    const r = check(crypto, PACKS, s);
    const c2: RoomContext = { text: crypto, findings: r.findings, rules: new Map(rulesInPlay(r, PACKS).map((x) => [x.id, x])), readability: r.readability, rewrites: [] };
    const room = fixedChallenges(c2);
    for (const x of room) {
      const e = x.evidence;
      const f = e?.kind === 'finding' ? r.findings.find((y) => y.ruleId === e.ruleId) : undefined;
      // Only a claim is asked for its evidence: a banned reward or a reworded warning is not.
      if (f && ['incentives', 'prominence', 'restricted-products', 'audience-legend'].includes(f.check)) expect(x.says + x.ask).not.toMatch(/what is that based on|show the evidence/i);
      if (x.persona === 'journalist' && f) expect(f.check).not.toBe('prominence');
      if (e?.kind === 'finding') expect(e.quote).not.toMatch(/\b(?:last|first|your|the|of|for)$/i);
      expect(verifyChallenge(x, c2).status).not.toBe('dropped');
    }
  });
});

