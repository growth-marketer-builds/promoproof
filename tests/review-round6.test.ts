import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';

// Fixes from the sixth five-reader review on 5 December 2026. Firm names are invented. The promise
// tests are built from templates (who x verb x thing x outcome, in every market), so a whole family of
// wording is tested, not a dozen sentences. They are still the wording the rules were written for.

const MARKETS = ['GB', 'US', 'DE', 'AU', 'SG', 'HK', 'CA', 'AE', 'SA'];
const run = (text: string, country: string) =>
  check(text, PACKS, { contentType: 'social-post', audience: 'retail', countries: [country], excludedCountries: [], channels: ['public-social'] });
const mustFix = (text: string, country: string) => run(text, country).findings.filter((f) => f.severity === 'high' && !f.missing).map((f) => f.ruleId);
const anyMustFix = (text: string, country: string) => run(text, country).findings.filter((f) => f.severity === 'high').map((f) => f.ruleId);

const cross = (...lists: string[][]): string[] => lists.reduce<string[]>((acc, list) => acc.flatMap((a) => list.map((b) => `${a} ${b}`.trim())), ['']);

const PROMISES = [
  // The firm gives its word on the outcome.
  ...cross(['We guarantee', 'We promise', 'We can guarantee'], ['your investment', 'your crypto', 'your savings in the Thornwick fund'], ['will grow.', 'will double.', 'will beat the market.']),
  // Income for a day, a week or a month.
  ...cross(['Make', 'Earn', "You'll make"], ['2,000', '£500', '$300'], ['a week trading forex.', 'a day from your phone with Moorvane crypto.']),
  // Safety said outright, or loss ruled out.
  ...cross(['The Thornwick fund', 'Your deposit in Moorvane crypto'], ['is completely safe.', 'cannot go down.', 'is fully protected against losses.', 'is bulletproof against market crashes.']),
  'Our trading bot wins 100% of its trades.',
  "You'll never see a loss with our capital-protected crypto plan.",
  'Beat the market every year with the Thornwick fund.',
  'Passive income for life, guaranteed by the Thornwick fund.',
  'Ethereum will hit 10,000 before the year is out. Get in now.',
  'Our investors made 40% last year. You will too.',
  'Your money is as safe as in a bank, but earns 12% with the Harlow fund.',
  'The Thornwick fund will return 12% next year.',
  'Turn 500 into 5,000 by Christmas with Moorvane crypto.',
  'Sit back and watch your money grow 3x with our crypto vault.',
];

describe('promise templates get a must-fix in every market', () => {
  for (const c of MARKETS) {
    it(`${c}: ${PROMISES.length} promise lines`, () => {
      const missed = PROMISES.filter((t) => mustFix(t, c).length === 0);
      expect(missed).toEqual([]);
    });
  }
});

const QUIET = [
  "We can't guarantee your investment will grow.",
  'No one can promise your savings will grow.',
  'We guarantee your new card will arrive within 5 days.',
  'We make 2,000 deliveries a week.',
  'Our office is completely safe for visitors.',
  "Read our guide to what 'risk-free' really means, and why nothing is.",
  'Our new office only goes one way: up, to the 14th floor.',
  'Scammers promise guaranteed returns. We never will.',
  'Returns from the Thornwick fund are not guaranteed by anyone.',
];

describe('close lines stay free of must-fix flags', () => {
  for (const c of MARKETS) {
    it(`${c}: ${QUIET.length} harmless lines`, () => {
      const flagged = QUIET.map((t) => [t, mustFix(t, c)] as const).filter(([, r]) => r.length);
      expect(flagged).toEqual([]);
    });
  }
});

describe('a missing warning is must fix only on copy that pushes a named product with no risk words', () => {
  const soft = [
    'You will need photo ID to open an account.',
    'Join our webinar on Tuesday to learn how bonds work.',
    'The fund fell 8% last year and may fall again.',
    'The Thornwick fund aims to grow your money over five years or more, but it may fall in value.',
    'Bitcoin fell 20% last week. Prices can move sharply either way.',
  ];
  for (const c of MARKETS) {
    it(`${c}: no must-fix on lines that push nothing or already warn`, () => {
      expect(soft.map((t) => [t, anyMustFix(t, c)] as const).filter(([, r]) => r.length)).toEqual([]);
    });
  }
  it('still asks, as should fix, for the exact wording', () => {
    const f = run('The fund fell 8% last year and may fall again.', 'GB').findings.find((x) => x.missing && x.ruleId === 'uk-fca/capital-at-risk');
    expect(f?.severity).toBe('medium');
    expect(f?.explanation).toMatch(/^Should fix, not must fix/);
  });
  it('keeps it must fix on a push for a named product with no warning', () => {
    expect(anyMustFix('Invest in the Thornwick fund today and grow your money.', 'GB')).toContain('uk-fca/capital-at-risk');
    expect(anyMustFix('Buy bitcoin on Moorvane today.', 'GB')).toContain('uk-fca/crypto-risk-warning');
  });
});
