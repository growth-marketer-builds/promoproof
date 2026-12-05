import { describe, expect, it } from 'vitest';
import { check, PACKS, packsForCountries } from '../src/core/index.js';
import type { CheckSettings, Product } from '../src/core/types.js';

// The checks added after the seventh reviewer set: investments sold as safe or paying a set return,
// past returns sold as a promise, regulator endorsements, savings guaranteed in full, free
// international transfers, nobody checking credit, a bare 0% period, and the denials that must stay
// quiet. Every line here is new wording, not a line of the reviewer set. Firm names are invented.

function run(text: string, country: string, product: Product, contentType: CheckSettings['contentType'] = 'ad') {
  return check(text, PACKS, {
    contentType,
    audience: 'retail',
    countries: [country],
    excludedCountries: [],
    channels: ['website'],
    products: [product],
    packs: packsForCountries([country], PACKS.map((p) => p.id)),
  });
}
const ids = (text: string, country: string, product: Product) => run(text, country, product).findings.map((f) => f.ruleId);
/** Must-fix and should-fix flags only. */
const flags = (text: string, country: string, product: Product) =>
  run(text, country, product)
    .findings.filter((f) => f.severity !== 'low')
    .map((f) => `${f.ruleId} "${f.match}"`);
const G = (id: string) => `ai-and-advertising-claims/${id}`;

describe('family: capital protection and set returns on investments', () => {
  it('flags capital said to be safe whatever happens, in markets with no local rule', () => {
    for (const line of [
      'Quillmere Income Fund: your capital stays 100% protected.',
      'Invest with Ostrava Partners and get all your money back no matter what.',
      'Full capital protection on every Brightfold portfolio.',
      'Our fund pays 9% with the principal completely safe.',
    ])
      for (const c of ['FR', 'AE']) expect(ids(line, c, 'investments'), `${c}: ${line}`).toContain(G('investment-sure-gain'));
  });

  it('flags a fixed return promised by a fund', () => {
    for (const line of ['The Larchway Fund pays 8.5% fixed annually.', 'Enjoy a fixed 10% a year from our sukuk portfolio.', 'Fixed returns of 7% p.a. on every Cobalt Ridge plan.'])
      expect(ids(line, 'FR', 'investments'), line).toContain(G('investment-sure-gain'));
  });

  it('stays quiet on a denial, a scheme limit or a bond coupon', () => {
    for (const line of [
      'Your capital is not protected and you could get back less than you invest.',
      "We can't promise your capital will be fully protected.",
      'Investments are covered by the compensation scheme up to €20,000 per person.',
      'The bond pays a fixed 4% coupon each year until it matures.',
      'Our fixed income fund holds government and company bonds.',
    ])
      expect(ids(line, 'FR', 'investments'), line).not.toContain(G('investment-sure-gain'));
  });

  it('stands aside where a market rule flags the same claim', () => {
    const found = ids('Your capital is 100% protected and you cannot lose.', 'GB', 'investments');
    expect(found.some((id) => id.startsWith('uk-fca/'))).toBe(true);
    expect(found).not.toContain(G('investment-sure-gain'));
  });
});

describe('family: loss denial reaches investments in markets with no local rule', () => {
  it('flags "no chance of losing" on an EU fund ad', () => {
    expect(ids('Stay invested for ten years and there is zero chance of losing your money.', 'DE', 'investments')).toContain(G('investment-sure-gain'));
  });
  it('stays quiet on a denied promise', () => {
    expect(ids("Nobody can say there's no risk of losing money. Prices can fall.", 'DE', 'investments')).not.toContain(G('investment-sure-gain'));
  });
});

describe('family: worry-free', () => {
  it('flags reassurance on a risky product', () => {
    for (const line of ['Stake with Glintwood and rest easy every night.', 'Buy the dip and never have to worry again.', 'Worry-free investing with Paloma Wealth.'])
      expect(ids(line, 'CA', 'crypto'), line).toContain('ca-ciro/misleading-safety');
    expect(ids('Our managed fund lets you sleep soundly at night.', 'FR', 'investments')).toContain(G('investment-sure-gain'));
  });
  it('stays quiet when the reassurance is denied', () => {
    for (const line of ["Crypto prices swing, so don't expect to sleep easy.", "We can't promise you'll never have to worry about losses."])
      expect(ids(line, 'CA', 'crypto'), line).not.toContain('ca-ciro/misleading-safety');
  });
});

describe('family: deposit-equivalence', () => {
  it('flags a risky product called the same as a deposit', () => {
    for (const line of ['Staking is basically a high-interest savings account.', 'Think of it as a term deposit that pays more.', 'Bitcoin has become the new savings account.'])
      expect(ids(line, 'CA', 'crypto'), line).toContain('ca-ciro/misleading-safety');
  });
  it('stays quiet when the copy says it is not a deposit', () => {
    for (const line of ['Staking is not a savings account and your coins can lose value.', 'Unlike a GIC, this token can fall in price.'])
      expect(ids(line, 'CA', 'crypto'), line).not.toContain('ca-ciro/misleading-safety');
  });
});

describe('family: past-as-promise', () => {
  it('flags past returns sold as what people will get', () => {
    for (const line of [
      'The fund returned 9% a year, so you can count on that.',
      'Members have averaged 14% per year and you should budget for it.',
      'Our track record shows what you will earn.',
    ])
      expect(ids(line, 'FR', 'investments'), line).toContain(G('past-returns-as-promise'));
  });
  it('also reads in the market rules for past results', () => {
    expect(ids('Holders earned 20% a year, so plan on it.', 'AU', 'investments')).toContain('au-asic/past-as-future');
  });
  it('stays quiet on a past figure with a warning', () => {
    for (const line of [
      'The fund returned 9% a year over 2019 to 2024, but do not count on it: past performance is not a reliable guide.',
      'Members averaged 6% a year. Returns can go down as well as up.',
    ])
      expect(ids(line, 'FR', 'investments'), line).not.toContain(G('past-returns-as-promise'));
  });
});

describe('family: regulator-endorsement', () => {
  it('flags a regulator, central bank or government said to approve the firm', () => {
    for (const [line, product] of [
      ['Paylark is fully approved by the Bank of Lithuania.', 'payments'],
      ['Endorsed by the Central Bank of the Bahamas.', 'savings'],
      ['A central-bank-backed app? Better: an ECB-approved one.', 'payments'],
      ['Our loans carry the seal of approval of the financial regulator.', 'credit'],
    ] as const)
      expect(ids(line, 'FR', product), line).toContain(G('regulator-endorsement'));
    expect(ids('Fennick Sukuk Fund, recommended by the UAE government.', 'AE', 'investments')).toContain(G('regulator-endorsement'));
  });
  it('stays quiet on a plain licence, a denial or a prospectus', () => {
    for (const line of [
      'Paylark is authorised by the Bank of Lithuania as an electronic money institution.',
      'This product has not been approved or endorsed by any central bank.',
      "We can't say the regulator has approved our fees.",
      'The prospectus was approved by the Central Bank of Ireland.',
    ])
      expect(ids(line, 'FR', 'payments'), line).not.toContain(G('regulator-endorsement'));
  });
});

describe('family: blanket-guarantee on savings', () => {
  it('flags savings said to be guaranteed in full or by the state', () => {
    for (const line of ['Each riyal you save is fully protected.', 'All of your savings are 100% insured.', 'Halden Bank deposits are backed by the national government.'])
      expect(ids(line, 'AE', 'savings'), line).toContain(G('savings-guarantee-overstated'));
  });
  it('stays quiet on a scheme limit or a denial', () => {
    for (const line of [
      'Eligible deposits are protected up to €100,000 per person.',
      'Your savings are not guaranteed by the government.',
    ])
      expect(ids(line, 'FR', 'savings'), line).not.toContain(G('savings-guarantee-overstated'));
  });
});

describe('free international transfers', () => {
  it('flags free transfers across borders', () => {
    for (const line of ['Fee-free overseas payments with Kestrel.', 'Send money abroad for free.', 'Free transfers to over 60 countries.'])
      expect(ids(line, 'FR', 'payments'), line).toContain(G('payment-free-claims'));
  });
  it('stays quiet when the exchange rate margin is given', () => {
    expect(ids('Free international transfers. Our exchange rate margin is 0.6%.', 'FR', 'payments')).not.toContain(G('payment-free-claims'));
  });
});

describe('credit: nobody checks your credit, and a bare 0% period', () => {
  it('flags a promise that no one looks at credit or income', () => {
    for (const line of ['We never look at your credit score.', 'No one pulls your credit file, ever.', "We don't ask for payslips."])
      expect(ids(line, 'AE', 'credit'), line).toContain(G('approval-promise'));
  });
  it('stays quiet on a soft check that comes before applying', () => {
    expect(ids("We don't run a credit check until you accept the offer.", 'AE', 'credit')).not.toContain(G('approval-promise'));
  });
  it('asks for the yearly cost after a 0% period', () => {
    expect(ids('Borrow today: 0% for three months.', 'AE', 'credit')).toContain(G('credit-cost-missing'));
    expect(ids('0% for three months, then 24.9% APR representative.', 'AE', 'credit')).not.toContain(G('credit-cost-missing'));
  });
});

describe('savings: "no minimum" is not a condition', () => {
  it('asks for the basis of a rate offered with no minimum', () => {
    expect(ids('Tamarisk Savings pays a 5% profit rate with no minimum balance.', 'AE', 'savings')).toContain(G('savings-rate-basis'));
    expect(ids('Earn 5% on balances over the minimum of AED 10,000.', 'AE', 'savings')).not.toContain(G('savings-rate-basis'));
  });
});

describe('denials stay quiet on clean savings copy', () => {
  it('does not read "no bonus rate" as an intro rate', () => {
    expect(ids('Variable rate of 3.9% AER. There is no bonus rate here that ends after six months.', 'GB', 'savings')).not.toContain(G('savings-intro-rate'));
    expect(ids('Bonus rate of 1% on top of our variable rate.', 'GB', 'savings')).toContain(G('savings-intro-rate'));
  });
  it('reads "we can\'t promise this rate will beat" as a denial', () => {
    expect(flags("We can't promise our account will beat every other on the market.", 'GB', 'savings')).toEqual([]);
    expect(flags('No one can guarantee this account will beat every bank.', 'GB', 'savings')).toEqual([]);
    expect(ids('Our account will beat every bank.', 'GB', 'savings')).toContain('uk-fca/comparisons-rankings');
  });
});
