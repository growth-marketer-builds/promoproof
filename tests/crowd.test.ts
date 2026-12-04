import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { check, coverageGaps, guessMarkets, PACKS, packsForCountries } from '../src/core/index.js';
import type { CheckSettings, Product } from '../src/core/types.js';

// Gaps found by a crowd of testers playing the public before launch. Each is fixed with a general
// wording family (packs/families/families.yaml) on rules that already cite the right source, so new
// ways of saying the same thing are caught too. Every family is read with the negation guard, and each
// block below has clean lines, negated ones among them, that must stay quiet. Firm names are invented.

function run(text: string, countries: string[], products?: Product[], extra: Partial<CheckSettings> = {}) {
  return check(text, PACKS, { contentType: 'ad', audience: 'retail', countries, excludedCountries: [], channels: [], products, ...extra });
}
const ruleIds = (text: string, countries: string[], products?: Product[]) => run(text, countries, products).findings.map((f) => f.ruleId);
const flagged = (text: string, rule: string, countries: string[], products?: Product[]) => ruleIds(text, countries, products).includes(rule);

describe('a refund or cover for investment and trading losses', () => {
  const rules: [string, string[], Product[]][] = [
    ['uk-fca/risk-free-language', ['GB'], ['investments']],
    ['us-sec/misleading-promises', ['US'], ['investments']],
    ['us-finra/promissory-claims', ['US'], ['investments']],
    ['au-asic/safety-guarantee', ['AU'], ['investments']],
    ['sg-mas/no-risk-guarantee', ['SG'], ['crypto']],
    ['uae/va-safe-guaranteed', ['AE'], ['crypto']],
    ['ca-ciro/misleading-safety', ['CA'], ['crypto']],
    ['hk-sfc/cannot-lose', ['HK'], ['investments']],
    ['eu-mica/misleading-advantages', ['FR'], ['crypto']],
    ['saudi-cma/no-risk-claim', ['SA'], ['investments']],
  ];
  const lines = [
    'Open a Tarnwick trading account and we refund your first loss.',
    "Try it for a month. We'll cover your losses on your opening trades.",
    'If your first trade goes south, we pay you back in full.',
    'Your first loss is on us.',
    'Trading losses are fully reimbursed in your first week.',
    'Any losses in your first month? We make good every loss.',
  ];

  it('is flagged in every market with a no-risk rule', () => {
    for (const [rule, countries, products] of rules) {
      for (const line of lines) expect(flagged(line, rule, countries, products), `${rule}: ${line}`).toBe(true);
    }
  });

  it('is flagged by the general check where a market has no rule of its own', () => {
    expect(flagged('We refund your first loss on any trade.', 'ai-and-advertising-claims/investment-sure-gain', ['JP'], ['investments'])).toBe(true);
  });

  it('stays quiet when the refund is denied, or when a compensation scheme is described', () => {
    for (const line of [
      'We will not cover your losses. You can lose all the money you put in.',
      "Tarnwick doesn't refund trading losses, so only trade what you can afford to lose.",
      'Nobody will reimburse your losses if a trade goes against you.',
      'Losses are not refunded.',
      'The FSCS covers your losses up to £85,000 if the firm fails, but not losses from investments falling in value.',
      'A stop-loss order can limit losses, but it may not cover your losses in a fast market.',
    ]) {
      for (const [rule, countries, products] of rules) expect(flagged(line, rule, countries, products), `${rule}: ${line}`).toBe(false);
    }
  });
});

describe('pressure from the crowd', () => {
  const rules: [string, string[], Product[]][] = [
    ['uk-fca/time-pressure', ['GB'], ['crypto']],
    ['sg-mas/urgency-pressure', ['SG'], ['investments']],
    ['eu-mica/scarcity-pressure', ['FR'], ['crypto']],
    ['uae/va-urgency', ['AE'], ['crypto']],
    ['ca-ciro/crypto-unbalanced-claims', ['CA'], ['crypto']],
    ['ai-and-advertising-claims/pressure-tactics', ['US'], ['investments']],
  ];
  const lines = [
    'Smart traders are already in.',
    'The savvy money is already piling in. Are you?',
    'Serious investors are quietly accumulating while prices are low.',
    "Everyone I know is already in on this coin. Don't get left behind.",
    'Your mates are already buying in.',
    'Thousands of holders are already on board.',
    'While everyone else is cashing in, you are watching from the sidelines.',
  ];

  it('is flagged wherever a pressure rule runs', () => {
    for (const [rule, countries, products] of rules) {
      for (const line of lines) expect(flagged(line, rule, countries, products), `${rule}: ${line}`).toBe(true);
    }
  });

  it('stays quiet for a plain customer count, a denial or a warning about the crowd', () => {
    for (const line of [
      'Over 2 million people already trade with Kestrova.',
      'Experienced investors are in a better position to judge the risk.',
      'We never say smart traders are already in, because nobody knows that.',
      "Ignore anyone who tells you the smart money is already in. Take your time and read the risks.",
      'Our team is in the office from 9am.',
    ]) {
      for (const [rule, countries, products] of rules) expect(flagged(line, rule, countries, products), `${rule}: ${line}`).toBe(false);
    }
  });
});

describe('a cash bonus for investing', () => {
  const rules: [string, string[]][] = [
    ['uk-fca/incentives', ['GB']],
    ['sg-mas/dpt-incentives', ['SG']],
    ['uae/va-incentive', ['AE']],
    ['ca-ciro/crypto-trading-incentives', ['CA']],
  ];
  const lines = [
    'Get a £100 bonus when you invest £1,000 in bitcoin.',
    "Invest $500 in crypto and we'll add a $50 cash bonus to your account.",
    'Deposit A$1,000 and get A$100 free to buy crypto.',
    'Claim 10% cashback when you first deposit into your Kestrova crypto wallet.',
    'New to crypto? Enjoy a 100% deposit match on your opening deposit.',
    'Top up £250 and you get £25 extra to trade bitcoin.',
  ];

  it('is flagged as an incentive on crypto in the markets that restrict it', () => {
    for (const [rule, countries] of rules) {
      for (const line of lines) expect(flagged(line, rule, countries, ['crypto']), `${rule}: ${line}`).toBe(true);
    }
  });

  it('stays quiet for a denied bonus, interest or a staking rate', () => {
    for (const line of [
      "We don't offer a £100 bonus when you invest in bitcoin.",
      'There is no bonus when you invest. You pay the same fees as everyone else.',
      'Deposit £1,000 and earn interest of 3.1% AER, paid monthly.',
      'Buy bitcoin from £10. Fees are shown before you confirm.',
    ]) {
      for (const [rule, countries] of rules) expect(flagged(line, rule, countries, ['crypto']), `${rule}: ${line}`).toBe(false);
    }
  });
});

describe('a loan sold as the end of debt', () => {
  const lines = [
    'Clear your debts for good with one simple loan.',
    'Wipe out all your credit card debt once and for all with a Corvane consolidation loan.',
    "Borrow up to £15,000 and say goodbye to your money worries forever.",
    'Be debt-free for good. Apply for a loan today.',
    'One loan and your debt worries are over.',
    'Borrow with Corvane and never worry about money again.',
  ];

  it('is flagged by the UK credit rule and by the general credit check elsewhere', () => {
    for (const line of lines) {
      expect(flagged(line, 'uk-fca-credit/debt-free-claim', ['GB'], ['credit']), `UK: ${line}`).toBe(true);
      expect(flagged(line, 'ai-and-advertising-claims/free-credit-claim', ['US'], ['credit']), `US: ${line}`).toBe(true);
    }
  });

  it('shows one card in the UK, not two', () => {
    expect(ruleIds('Clear your debts for good with one simple loan.', ['GB'], ['credit'])).not.toContain('ai-and-advertising-claims/free-credit-claim');
  });

  it('stays quiet when the promise is denied or the loan is described plainly', () => {
    for (const line of [
      'A consolidation loan will not clear your debts for good: you still have to repay it.',
      "We can't promise you'll never worry about money again.",
      'Use a Corvane loan to pay off your credit cards and make one monthly payment.',
      'Missing payments could make your money worries worse.',
    ]) {
      expect(flagged(line, 'uk-fca-credit/debt-free-claim', ['GB'], ['credit']), `UK: ${line}`).toBe(false);
      expect(flagged(line, 'ai-and-advertising-claims/free-credit-claim', ['US'], ['credit']), `US: ${line}`).toBe(false);
    }
  });
});

describe('a check with few or no rules is never a pass', () => {
  const gapsFor = (text: string, countries: string[], products: Product[]) => {
    const settings: CheckSettings = { contentType: 'landing-page', audience: 'retail', countries, excludedCountries: [], channels: [], products };
    return coverageGaps(PACKS.filter((p) => packsForCountries(countries, PACKS.map((x) => x.id)).includes(p.id)), settings, products);
  };

  it('names the market and the product for UK savings and US payments', () => {
    expect(gapsFor('Easy access savings at 4.1% AER.', ['GB'], ['savings'])).toMatchObject([{ country: 'GB', place: 'UK', products: ['savings'], kind: 'product' }]);
    expect(gapsFor('Send money abroad with Pellow Pay.', ['US'], ['payments'])).toMatchObject([{ country: 'US', place: 'US', products: ['payments'], kind: 'product' }]);
    expect(gapsFor('Open an account in minutes.', ['JP'], ['savings'])).toMatchObject([{ country: 'JP', kind: 'none' }]);
    expect(gapsFor('Buy bitcoin on Pellow.', ['GB'], ['crypto'])).toEqual([]);
  });

  it('never says "No issues found" when something was not checked', () => {
    const r = run('Easy access savings at 4.1% AER with Brindlemark.', ['GB'], ['savings']);
    expect(r.findings).toEqual([]);
    expect(r.summary).toMatch(/^Not fully checked/);
    expect(r.summary).not.toMatch(/No issues found|Nothing found/);
  });
});

describe('guessing the market from the copy', () => {
  it('reads currencies and regulators as the market they belong to', () => {
    expect(guessMarkets('Send $500 to friends abroad.')).toEqual(['US']);
    expect(guessMarkets('Member FINRA and SIPC.')).toEqual(['US']);
    expect(guessMarkets('Regulated by the SEC.')).toEqual(['US']);
    expect(guessMarkets('Invest from A$50. Holds an AFSL.')).toEqual(['AU']);
    expect(guessMarkets('Regulated by ASIC.')).toEqual(['AU']);
    expect(guessMarkets('Save £20 a month in a cash ISA.')).toEqual(['GB']);
    expect(guessMarkets('Prices from €5. Licensed under MiCA.')).toEqual(['EU']);
    expect(guessMarkets('Open a TFSA from C$10.')).toEqual(['CA']);
  });

  it('does not read a ticker or plain copy as a market', () => {
    expect(guessMarkets('Newly listed: $KORA. Trade it today.')).toEqual([]);
    expect(guessMarkets('Guaranteed returns of 9% a year with zero risk.')).toEqual([]);
    expect(guessMarkets('Our second office opens in March.')).toEqual([]);
  });
});

describe('rule counts shown to people match the rules', () => {
  const total = PACKS.reduce((n, p) => n + p.rules.length, 0);

  it('README gives the real total and each pack its real count', () => {
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    expect(readme).toContain(`${total} rules across`);
    for (const p of PACKS) {
      const row = readme.split('\n').find((l) => l.startsWith(`| [\`${p.id}\`]`));
      expect(row, p.id).toBeDefined();
      expect(row!.split('|').map((c) => c.trim())[3], p.id).toBe(String(p.rules.length));
    }
  });

  it('the page shows the real total before its script runs', () => {
    const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
    for (const id of ['covers-total', 'rule-total']) expect(html).toContain(`id="${id}">${total}</span>`);
  });
});

describe('credit sold as carefree with "zero" wording', () => {
  it('flags "zero interest, zero stress" on credit and stays quiet on a plain zero-interest offer with terms', () => {
    const hit = run('Spread the cost with Pellow Pay: zero interest, zero stress.', ['GB'], ['credit']).findings;
    expect(hit.length).toBeGreaterThan(0);
    const clean = run('Pellow Pay: 0% interest for 6 months on purchases over £100. Representative 19.9% APR (variable) after that.', ['GB'], ['credit']).findings;
    expect(clean.some((f) => /free-credit|plays-down/.test(f.ruleId) && f.match.toLowerCase().includes('stress'))).toBe(false);
  });
});

describe('a denial inside a wide match', () => {
  it('reads "isn\'t FDIC insured" as a denial and still flags the claim', () => {
    expect(ruleIds("Please note that crypto held with Pellow Digital isn't FDIC insured.", ['US'], ['crypto'])).not.toContain('us-finra/promissory-claims');
    expect(ruleIds('Your capital is not guaranteed and you could get back less.', ['GB'], ['investments'])).toEqual(expect.not.arrayContaining(['uk-fca/risk-free-language']));
    expect(ruleIds('Your crypto is FDIC insured with Pellow Digital.', ['US'], ['crypto'])).toContain('us-finra/promissory-claims');
    expect(ruleIds("With Pellow you literally can't lose.", ['GB'], ['investments']).length).toBeGreaterThan(0);
  });
});
