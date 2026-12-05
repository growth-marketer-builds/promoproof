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
    expect(new Set(c.map((x) => x.persona))).toEqual(new Set(['compliance', 'regulator', 'customer', 'journalist']));
    const v = c.map((x) => verifyChallenge(x, ctx()));
    expect(v.filter((x) => x.status !== 'checked')).toEqual([]);
    expect(v.find((x) => x.persona === 'customer')!.says).toContain('"guaranteed"');
    const dash = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);
    expect(c.every((x) => !dash.test(x.says + x.ask))).toBe(true);
  });

  it('raises the missing risk warning', () => {
    const c = fixedChallenges(ctx());
    expect(c.some((x) => x.evidence?.kind === 'missing' && x.evidence.ruleId === 'uk-fca/past-performance-warning')).toBe(true);
  });

  it('gives marketing a say when a rewrite drops the figure', () => {
    const c = fixedChallenges(ctx({ rewrites: [{ line: 0, original: 'Our funds have returned 9% a year, guaranteed, so you can relax.', replacement: 'Our funds are built for the long run.' }] }));
    const mk = c.find((x) => x.persona === 'marketing')!;
    expect(mk.says).toContain('"9%"');
    expect(verifyChallenge(mk, ctx({ rewrites: [{ line: 0, original: 'Our funds have returned 9% a year, guaranteed, so you can relax.', replacement: 'Our funds are built for the long run.' }] })).status).toBe('checked');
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
});
