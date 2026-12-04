import { describe, expect, it } from 'vitest';
import { check, PACKS, packsForCountries } from '../src/core/index.js';
import type { CheckSettings, Product } from '../src/core/types.js';

// The general advertising checks for savings, payments and credit, the wording families they read,
// and the market rules that read the same families. Every family has new lines written for this file,
// not the lines of the fresh set that found the gap, and a denial or a fair line that must stay quiet.
// Firm and token names are invented.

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
const ids = (text: string, country: string, product: Product, contentType?: CheckSettings['contentType']) =>
  run(text, country, product, contentType).findings.map((f) => f.ruleId);
/** Must-fix and should-fix flags only. */
const flags = (text: string, country: string, product: Product, contentType?: CheckSettings['contentType']) =>
  run(text, country, product, contentType)
    .findings.filter((f) => f.severity !== 'low')
    .map((f) => `${f.ruleId} "${f.match}"`);

const G = (id: string) => `ai-and-advertising-claims/${id}`;

describe('general checks run in every market, and stand aside for a market rule', () => {
  it('runs in markets with no local rule for the product', () => {
    for (const c of ['HK', 'SG', 'FR', 'CA', 'AE']) expect(ids('Approval guaranteed for every applicant.', c, 'credit'), c).toContain(G('approval-promise'));
  });

  it('leaves the finding to the UK, US and Australian credit rules where they flag it', () => {
    for (const [c, rule] of [
      ['GB', 'uk-fca-credit/regardless-of-status'],
      ['US', 'us-credit/everyone-qualifies'],
      ['AU', 'au-asic/credit-no-checks'],
    ] as const) {
      const found = ids('Approval guaranteed for every applicant, no payslips needed.', c, 'credit');
      expect(found, c).toContain(rule);
      expect(found, c).not.toContain(G('approval-promise'));
    }
  });
});

describe('family: sure gains on savings, payments and credit', () => {
  it('flags a certain gain or no loss, in paraphrase, slang and numbers in words', () => {
    for (const t of [
      'Turn $5k into $7k by summer, guaranteed.',
      'Double your savings in a year, for sure.',
      'Lock it away at 8% fixed, honestly this one cannot lose.',
      'Our deposit only ever heads north 📈',
      "There's zero chance you lose a penny.",
      'Basically free money sitting in your account.',
    ])
      expect(ids(t, 'AE', 'savings'), t).toContain(G('sure-gain'));
  });

  it('stays quiet on denials and on a rate fixed for its term', () => {
    for (const t of [
      'Nobody can guarantee returns. Your fixed rate is guaranteed for the full 12 month term.',
      "Savings rates can fall, so we can't promise you'll turn $5k into $7k.",
      'You cannot lose your card details: we never store them.',
      'Your rate only goes up when the base rate does.',
    ])
      expect(flags(t, 'AE', 'savings'), t).toEqual([]);
  });
});

describe('family: approval promised to everyone', () => {
  it('flags guaranteed approval, no checks and "whatever your history"', () => {
    for (const t of [
      'Bad credit? No problem, approval for everyone.',
      'Nobody gets turned down. Cash in 15 minutes.',
      'No income proof or payslips needed, no questions asked.',
      'Approved, guaranteed, regardless of your credit score.',
      'Zero credit checks and a 100% acceptance rate.',
    ])
      expect(ids(t, 'HK', 'credit'), t).toContain(G('approval-promise'));
  });

  it('stays quiet on the fair version', () => {
    for (const t of [
      'Approval is not guaranteed and depends on a credit assessment. Representative 12.9% APR.',
      'Checking your rate uses a soft search with no hard credit check. Representative 9.9% APR.',
      "We can't promise everyone will be approved. Representative 9.9% APR.",
    ])
      expect(flags(t, 'HK', 'credit'), t).toEqual([]);
  });
});

describe('family: credit sold as free, and the yearly cost left out', () => {
  it('flags credit sold as free for good or repaying played down', () => {
    for (const t of ['Spread it out at zero interest for life.', 'Borrow today and repay in your own time.', 'No fees, no stress, ever.'])
      expect(ids(t, 'FR', 'credit'), t).toContain(G('free-credit-claim'));
  });

  it('asks for the APR or effective rate next to an amount, a monthly or flat rate or a 0% offer', () => {
    for (const t of [
      'Credit lines of up to €4,000, activated in a tap.',
      'Rates from just 0.8% per month.',
      'Our flat rate starts at 2.5%.',
      'Personal finance at zero per cent interest for 9 months.',
      'Get approved for up to $2,500 in minutes.',
    ])
      expect(ids(t, 'SG', 'credit'), t).toContain(G('credit-cost-missing'));
  });

  it('stays quiet when the cost is given, or when the 0% is a card grace period', () => {
    for (const t of [
      'Borrow up to S$8,000. Flat rate 3% p.a., effective interest rate 5.8% p.a.',
      '0% interest for 9 months, then 14.9% APR. Subject to status.',
      'Interest-free grace period of 21 days on purchases when you pay in full. Purchase interest rate 19.99%.',
      'We never offer zero interest for life: after 6 months the rate is 21.9% APR.',
    ])
      expect(flags(t, 'SG', 'credit'), t).toEqual([]);
  });

  it('the UK reads the same family through its own rule on playing down borrowing', () => {
    expect(ids('Spread the cost at zero interest for life. Repay whenever you fancy.', 'GB', 'credit')).toContain('uk-fca-credit/plays-down-borrowing');
  });
});

describe('family: payments sold as free, unlimited or instant everywhere', () => {
  it('flags sweeping free and no-limit claims', () => {
    for (const t of ['Send to any country instant and totally free.', 'No charges on any payment, ever.', 'Pay anyone worldwide for free, no strings attached.'])
      expect(ids(t, 'CA', 'payments'), t).toContain(G('payment-free-claims'));
    for (const t of ['Send any amount overseas.', 'No transfer caps and unlimited payments.'])
      expect(ids(t, 'CA', 'payments'), t).toContain(G('payment-limit-claims'));
  });

  it('stays quiet on a priced and limited offer, and on a denial', () => {
    for (const t of [
      'Transfers are free up to $1,000 a day; an exchange rate margin of 0.5% applies.',
      'Transfer limits of $10,000 apply. Most payments arrive in minutes.',
      'Nobody can promise transfers are always free: fees vary by country.',
    ])
      expect(flags(t, 'CA', 'payments'), t).toEqual([]);
  });

  it('Australia reads the free family through RG 234 instead', () => {
    const found = ids('Pay anyone, anywhere, instant and totally free.', 'AU', 'payments');
    expect(found).toContain('au-asic/free');
    expect(found).not.toContain(G('payment-free-claims'));
  });
});

describe('family: deposit insurance claimed for a wallet or coins', () => {
  it('flags insurance or a state guarantee on wallet money or crypto', () => {
    expect(ids('Your wallet balance is CDIC-protected, so relax.', 'CA', 'payments')).toContain(G('deposit-protection-claim'));
    expect(ids('Your e-money is covered by the Deposit Protection Scheme.', 'HK', 'payments')).toContain(G('deposit-protection-claim'));
    expect(ids('Coins in our vault are FDIC insured.', 'US', 'crypto')).toContain(G('deposit-protection-claim'));
  });

  it('stays quiet on the denial, including a denial of two things at once', () => {
    for (const [t, c, p] of [
      ['Your wallet balance is not CDIC insured. It is held in trust at a Canadian bank.', 'CA', 'payments'],
      ['Stored value is not a deposit and is not backed or guaranteed by any government.', 'HK', 'payments'],
      ['Balances are held at our partner bank and are FDIC insured through pass-through cover up to $250,000.', 'US', 'payments'],
    ] as const)
      expect(flags(t, c, p), t).toEqual([]);
  });

  it('does not run on a savings account, where deposit insurance is real', () => {
    expect(ids('Eligible deposits are insured by CDIC up to $100,000.', 'CA', 'savings')).not.toContain(G('deposit-protection-claim'));
  });
});

describe('family: savings rates without their basis', () => {
  it('flags a headline rate with no yearly basis or conditions, and an intro rate on its own', () => {
    expect(ids('Get up to 6% on your cash!', 'SG', 'savings')).toContain(G('savings-rate-basis'));
    expect(ids('Earn as much as 7% with Example Save.', 'US', 'savings')).toContain(G('savings-rate-basis'));
    expect(ids('A teaser APY of 5.5% for new savers.', 'US', 'savings')).toContain(G('savings-intro-rate'));
  });

  it('stays quiet when the basis, the conditions or the rate after are given', () => {
    for (const t of [
      'Earn 4.25% APY on balances up to $50,000. Rates may change.',
      'Up to 5% p.a. when you deposit $500 a month; base rate 1.5% p.a.',
      'Our bonus APY of 5.5% applies for 6 months, then reverts to the standard rate.',
      'Enjoy 0% on purchases for 12 months, then 22.9% p.a. on any balance left.',
    ])
      expect(flags(t, 'US', 'savings'), t).toEqual([]);
  });
});

describe('family: better than every bank', () => {
  it('flags comparisons with every bank or rival', () => {
    for (const t of ['Cheaper than any of the big four banks.', 'No other lender comes close.', 'Unbeatable rates on every transfer.'])
      expect(ids(t, 'SG', 'savings'), t).toContain(G('rival-comparison'));
  });

  it('stays quiet when the comparison is sourced, or is not a comparison', () => {
    for (const t of ['Higher than the average big bank easy access rate, according to Example Data, as of 1 December 2026.', 'Unlike some banks, we pay interest monthly.'])
      expect(flags(t, 'SG', 'savings'), t).toEqual([]);
  });

  it('the UK and Australia read the same family through their comparison rules', () => {
    expect(ids('No other lender comes close.', 'AU', 'credit')).toContain('au-asic/comparison-basis');
    expect(ids('Our fund beats every other provider.', 'GB', 'investments')).toContain('uk-fca/comparisons-rankings');
  });
});

describe('family: deadlines and scarcity', () => {
  it('flags countdowns, midnight deadlines and capped offers in every market', () => {
    for (const t of [
      'The deal expires in 90 minutes.',
      'Your bonus vanishes at midnight.',
      'Sign up in the next 30 minutes for the welcome rate.',
      'Reserve by Sunday to lock it in.',
      'For the earliest 50 savers only.',
      'Deals this good never stick around.',
      'Just 40 sign-up codes remaining.',
    ])
      expect(ids(t, 'US', 'savings'), t).toContain(G('pressure-tactics'));
  });

  it('stays quiet on dates that are information, and on a plain "seats are limited"', () => {
    for (const t of [
      'We will email you at least 14 days before any change to your rate.',
      'Your instalment is due on 12 December.',
      'No rush: this rate is here all year.',
      'Register now. Seats are limited.',
      'Shop the deals before they are gone, and pay later.',
    ])
      expect(flags(t, 'US', 'credit'), t).toEqual([]);
  });

  it('market urgency rules read the same deadline family', () => {
    expect(ids('Final chance: the airdrop closes in 6 hours.', 'GB', 'crypto')).toContain('uk-fca/time-pressure');
    expect(ids('Sign up in the next 30 minutes for bonus tokens.', 'SG', 'crypto')).toContain('sg-mas/urgency-pressure');
  });
});

describe('market rules that read the new families', () => {
  it('Hong Kong, Australia and Canada flag a licence claim beside a pending application', () => {
    expect(ids('Kestrel Exchange is SFC licensed (licence application submitted in March).', 'HK', 'crypto')).toContain('hk-sfc/sfc-approval-claim');
    expect(ids('We are a registered platform: registration pending with the OSC.', 'CA', 'crypto')).toContain('ca-ciro/crypto-approval-claim');
    expect(ids('Fully licensed by ASIC (approval expected next quarter).', 'AU', 'crypto')).toContain('au-asic/approval-endorsement');
  });

  it('and stay quiet when the copy says the licence is not granted yet', () => {
    expect(flags('Kestrel Exchange is not yet licensed by the SFC. Our application is under review.', 'HK', 'crypto')).toEqual(
      expect.not.arrayContaining([expect.stringContaining('sfc-approval-claim')]),
    );
  });

  it('the EU and UAE crypto rules read a guaranteed figure', () => {
    expect(ids('This token pays a guaranteed 2% a week.', 'FR', 'crypto')).toContain('eu-mica/misleading-advantages');
    expect(ids('Earn 12% a year, guaranteed, on your stake.', 'AE', 'crypto')).toContain('uae/va-safe-guaranteed');
    expect(ids('Staking rewards are not guaranteed and can fall to zero.', 'FR', 'crypto')).not.toContain('eu-mica/misleading-advantages');
  });

  it('the EU crypto rule reads "the easiest way to build wealth"', () => {
    expect(ids('The easiest way to build wealth in 2027.', 'FR', 'crypto')).toContain('eu-mica/misleading-advantages');
  });

  it('Canada reads gains held up as typical in crypto copy too', () => {
    expect(ids('Honestly, all my mates who got in early are loaded now 🤑', 'CA', 'crypto')).toContain('ca-ciro/unrepresentative-statistics');
    expect(ids('Some people who bought in early made money and some lost it.', 'CA', 'crypto')).not.toContain('ca-ciro/unrepresentative-statistics');
  });

  it('the loss-denial family reads "can\'t lose" with no one named, "only goes up" and "money printer"', () => {
    for (const t of ['This one can\'t lose.', 'Honestly the fund only ever goes up.', 'The portfolio is a proper money machine.'])
      expect(ids(t, 'GB', 'investments'), t).toContain('uk-fca/risk-free-language');
    expect(ids('Nobody can promise it can\'t lose. Capital at risk.', 'GB', 'investments')).not.toContain('uk-fca/risk-free-language');
  });

  it('the gains family reads earnings held up as typical', () => {
    expect(ids('Our students are pulling in £2,000 a week and you can too.', 'GB', 'investments')).toContain('uk-fca/past-performance-period-source');
  });
});

describe('us-sec/performance-periods reads one-, five- and ten-year results however they are written', () => {
  const rule = 'us-sec/performance-periods';
  it('is satisfied by plural years, a list or a slash', () => {
    for (const t of [
      'The fund returned 4.0% over one year, 7.2% over five years and 6.5% over ten years.',
      'Average annual returns of 4%, 7% and 6.5% for the 1, 5 and 10 years to 31 December.',
      'Returns of 3.1% (1-yr), 5.0% (5-yr) and 6.2% (10-yr).',
      'Ten years: 6.5%. Five years: 7.2%. One year: 4.0%. Fund returns of 4.0% shown first.',
    ])
      expect(ids(t, 'US', 'investments'), t).not.toContain(rule);
  });

  it('still asks for them when a period is missing', () => {
    expect(ids('The fund returned 4.0% over one year and 7.2% over five years.', 'US', 'investments')).toContain(rule);
    expect(ids('Our clients made 40% last year.', 'US', 'investments')).toContain(rule);
  });
});
