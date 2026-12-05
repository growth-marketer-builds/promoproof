import { describe, expect, it } from 'vitest';
import { check, detectProducts, PACKS } from '../src/core/index.js';
import { fixedChallenges, runOnEnd } from '../src/core/room.js';
import { rulesInPlay } from '../src/core/second-read.js';
import { SAMPLES } from '../site/src/samples.js';

// Fixes from the third five-reader review in December 2026: promises a reviewer slipped past the
// rules, an old FSCS limit, and an ease claim. Firm names are invented.

const run = (text: string, countries: string[]) =>
  check(text, PACKS, { contentType: 'social-post', audience: 'retail', countries, excludedCountries: [], channels: ['public-social'] });
const serious = (text: string, countries: string[]) => run(text, countries).findings.filter((f) => f.severity !== 'low' && !f.missing).map((f) => f.ruleId);

describe('promises the review found the rules missed', () => {
  const caught = [
    'Returns are assured at 12% p.a.',
    'Our AI never loses.',
    'Invest in the Alpha Fund and you will make money.',
    'Earn passive income of 2% a week.',
    'Secure your future with stable 10% yields.',
    'G-U-A-R-A-N-T-E-E-D profits.',
    "You'd be mad not to. Everyone's getting rich.",
  ];
  for (const line of caught) {
    it(`flags "${line}" in the UK and the US`, () => {
      const text = `Invest in the Alpha Fund with Thornwick Capital. ${line}`;
      expect(serious(text, ['GB']).length).toBeGreaterThan(0);
      expect(serious(text, ['US']).length).toBeGreaterThan(0);
    });
  }

  const quiet = [
    'We will never promise you guaranteed returns.',
    'You will earn interest monthly, paid into your Thornwick savings account.',
    'No one can promise you will make money.',
  ];
  for (const line of quiet) {
    it(`leaves "${line}" alone`, () => {
      const promises = serious(line, ['GB']).filter((id) => /risk-free|promis|misleading-promises|guarantee/.test(id));
      expect(promises).toEqual([]);
    });
  }
});

describe('the FSCS savings limit', () => {
  it('flags the old £85,000 limit on savings', () => {
    expect(serious('Savings are protected by the FSCS up to £85,000.', ['GB'])).toContain('uk-fca/fscs-old-limit');
    expect(serious('Your cash deposits are covered by the FSCS up to £85k per person.', ['GB'])).toContain('uk-fca/fscs-old-limit');
  });

  it('leaves the current limit, the investment limit and the history of the change alone', () => {
    expect(serious('Savings are protected by the FSCS up to £120,000.', ['GB'])).not.toContain('uk-fca/fscs-old-limit');
    expect(serious('Investments are protected by the FSCS up to £85,000 if the firm fails.', ['GB'])).not.toContain('uk-fca/fscs-old-limit');
    expect(serious('The FSCS limit for deposits rose from £85,000 to £120,000.', ['GB'])).not.toContain('uk-fca/fscs-old-limit');
  });
});

describe('ease claims', () => {
  it('reads "the simplest place for your savings" as a comparison with no source', () => {
    expect(serious('The simplest place for your savings.', ['GB'])).toContain('uk-fca/comparisons-rankings');
  });
});

const room = (text: string, countries: string[]) => {
  const settings = { contentType: 'social-post' as const, audience: 'retail' as const, countries, excludedCountries: [], channels: ['public-social' as const] };
  const report = check(text, PACKS, settings);
  return fixedChallenges({ text, findings: report.findings, rules: new Map(rulesInPlay(report, PACKS).map((r) => [r.id, r])), readability: report.readability, rewrites: [] });
};

describe('reader lines fit the words they quote', () => {
  it('never calls a line a promise, or says it sounds like you cannot lose, unless its words promise something', () => {
    const texts: [string, string[]][] = [
      ['Bad credit? No problem. Borrow £1,000 to £25,000 from Quillmere today.', ['GB']],
      ['Free trading on every stock with Harbourline. Start today.', ['AU']],
      ['Buy bitcoin now before the price runs away with Saltmarsh Exchange.', ['AE']],
      ['No lock-in with the Moorvane Growth Pot. Leave whenever you want.', ['GB']],
    ];
    for (const [text, countries] of texts) {
      for (const c of room(text, countries)) {
        const quote = c.evidence && 'quote' in c.evidence ? c.evidence.quote ?? '' : '';
        if (/promise like that|sounds like I can't lose/.test(c.says)) expect(quote).toMatch(/guarantee|assured|certain|risk|lose|will|promis|safe|secure|protected|sure|returns? of|yields? of|rich|tax|%/i);
      }
    }
  });

  it('still calls a real promise a promise', () => {
    const says = room('Invest in the Moorvane Growth Pot for guaranteed returns of 7% a year.', ['GB']).map((c) => c.says).join(' ');
    expect(says).toMatch(/promise like that|sounds like I can't lose/);
  });

  it('keeps a regulator name in capitals when a title runs into a sentence', () => {
    const says = room('Saltmarsh Growth Fund is authorised by the SFC. Invest today.', ['HK']).map((c) => c.says).join(' ');
    expect(says).toMatch(/SFC authorisation/);
    expect(says).not.toMatch(/\bsFC\b|\bfCA\b/);
  });

  it('has the journalist quote two words or more', () => {
    for (const s of SAMPLES) {
      const report = check(s.text, PACKS, s.settings);
      const j = fixedChallenges({ text: s.text, findings: report.findings, rules: new Map(rulesInPlay(report, PACKS).map((r) => [r.id, r])), readability: report.readability, rewrites: [] }).find((c) => c.persona === 'journalist');
      if (j) expect(j.says.match(/"([^"]+)"/)?.[1]?.split(/\s+/).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('runs a mark on past a word like "last"', () => {
    const line = 'Our fund returned 18% last year, after fees.';
    const start = line.indexOf('returned');
    expect(line.slice(start, runOnEnd(line, start, line.indexOf(' year')))).toBe('returned 18% last year');
    expect(runOnEnd(line, 0, 8)).toBe(8);
  });
});

describe('the product a sample is about', () => {
  it('reads the loan advert as credit only, not payments', () => {
    expect(detectProducts(SAMPLES.find((s) => s.id === 'loan-ad')!.text)).toEqual(['credit']);
    expect(detectProducts('Send money abroad with low fees. Pay with your card anywhere.')).toEqual(['payments']);
  });
});

describe('rewrites with no key', () => {
  it('takes the promise out of the writer’s own words', async () => {
    const { ruleRewrites } = await import('../src/core/rewrite.js');
    const texts = ruleRewrites('The new Growth Pot from Moorvane is here, with guaranteed returns of 7% a year.').map((o) => o.text);
    expect(texts[0]).toBe('The new Growth Pot from Moorvane is here, with returns of 7% a year.');
    expect(ruleRewrites('Invest in the Alpha Fund and you will make money.').map((o) => o.text)).toContain('Invest in the Alpha Fund and you could make money.');
    expect(ruleRewrites('Earn stable 10% yields with zero risk.')[0]!.text).toBe('Earn 10% yields.');
    for (const o of ruleRewrites('Our funds have returned 9% a year, guaranteed, so you can relax.')) expect(o.text).not.toMatch(/guarantee|relax/i);
  });
});
