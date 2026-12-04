// The optional AI second read: only rules FairPromo has, only words really in the copy, nothing twice.
import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import { parseSecondRead, rulesInPlay, secondReadFindings, secondReadPrompt } from '../src/core/second-read.js';
import type { CheckSettings } from '../src/core/types.js';

const s: CheckSettings = { contentType: 'social-post', audience: 'retail', countries: ['US'], excludedCountries: [], channels: ['website'] };
const text = 'Park your savings in the Brackwell Growth Fund.\nThere is honestly no way this goes down, mate.\nBrackwell Securities LLC, Member FINRA/SIPC.';
const report = check(text, PACKS, s);

describe('AI second read', () => {
  it('sends the copy with line numbers, the rules in play and what the rules already found', () => {
    const { user } = secondReadPrompt(text, report, PACKS);
    expect(user).toContain('2: There is honestly no way this goes down, mate.');
    expect(user).toContain('us-finra/promissory-claims');
    expect(rulesInPlay(report, PACKS).length).toBeGreaterThan(5);
  });

  it('reads JSON even inside a code fence', () => {
    expect(parseSecondRead('```json\n{"problems":[{"ruleId":"a","quote":"b","why":"c"}]}\n```')).toEqual([{ ruleId: 'a', quote: 'b', why: 'c' }]);
    expect(parseSecondRead('{"problems": []}')).toEqual([]);
    expect(() => parseSecondRead('no json here')).toThrow('could not be read');
    expect(() => parseSecondRead('{"problems": "nope"}')).toThrow('could not be read');
  });

  it('keeps a real catch and marks it as from the AI', () => {
    const out = secondReadFindings(
      [{ ruleId: 'us-finra/promissory-claims', quote: 'no way this goes down', why: 'Says the fund cannot fall.' }],
      text, report, PACKS, 'Anthropic (Claude)',
    );
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ ruleId: 'us-finra/promissory-claims', line: 1, match: 'no way this goes down', ai: { why: 'Says the fund cannot fall.' } });
    expect(out[0]!.source.citation).toBeTruthy();
  });

  it('drops made-up rules, quotes not in the copy and repeats of what the rules found', () => {
    const already = report.findings.find((f) => f.line >= 0);
    const items = [
      { ruleId: 'us-finra/made-up-rule', quote: 'Park your savings', why: 'x' },
      { ruleId: 'us-finra/promissory-claims', quote: 'triple your money', why: 'x' },
      { ruleId: 'uk-fca/capital-at-risk', quote: 'Park your savings', why: 'not in play for the US' },
      ...(already ? [{ ruleId: already.ruleId, quote: text.split('\n')[already.line]!.slice(already.start, already.end), why: 'x' }] : []),
    ];
    expect(secondReadFindings(items, text, report, PACKS, 'x')).toEqual([]);
  });

  it('matches curly quotes and case in the quote', () => {
    const t = 'You can’t lose with Brackwell.';
    const r = check('Invest with Brackwell.', PACKS, s);
    const out = secondReadFindings([{ ruleId: 'us-finra/promissory-claims', quote: "YOU CAN'T LOSE", why: 'x' }], t, r, PACKS, 'x');
    expect(out[0]?.match).toBe('You can’t lose');
  });
});
