import { describe, expect, it } from 'vitest';
import { check, PACKS, packsForCountries } from '../src/core/index.js';
import type { CheckSettings } from '../src/core/types.js';

const base: CheckSettings = {
  contentType: 'social-post',
  audience: 'retail',
  countries: ['SG'],
  excludedCountries: [],
  channels: ['public-social'],
  packs: ['sg-mas'],
};

function ids(text: string, settings: Partial<CheckSettings> = {}): string[] {
  return check(text, PACKS, { ...base, ...settings }).findings.map((f) => f.ruleId);
}

const sg: Partial<CheckSettings> = { countries: ['SG'], packs: ['sg-mas'] };
const hk: Partial<CheckSettings> = { countries: ['HK'], packs: ['hk-sfc'] };
const au: Partial<CheckSettings> = { countries: ['AU'], packs: ['au-asic'] };

/**
 * One row per rule: lines it must catch (the plain case and a paraphrase), and close lines it must
 * leave alone. All company names are invented.
 */
interface Row {
  rule: string;
  settings: Partial<CheckSettings>;
  catches: string[];
  fine: string[];
}

function runRows(rows: Row[]) {
  for (const r of rows) {
    describe(r.rule, () => {
      for (const t of r.catches) it(`catches: ${t.slice(0, 70)}`, () => expect(ids(t, r.settings)).toContain(r.rule));
      for (const t of r.fine) it(`leaves alone: ${t.slice(0, 70)}`, () => expect(ids(t, r.settings)).not.toContain(r.rule));
    });
  }
}

describe('asia pacific: packs picked by country', () => {
  it('runs one pack for each country', () => {
    const all = PACKS.map((p) => p.id);
    expect(packsForCountries(['SG'], all)).toContain('sg-mas');
    expect(packsForCountries(['HK'], all)).toContain('hk-sfc');
    expect(packsForCountries(['AU'], all)).toContain('au-asic');
  });

  it('gives each pack an in-depth set of rules with an official source checked today', () => {
    for (const id of ['sg-mas', 'hk-sfc', 'au-asic']) {
      const pack = PACKS.find((p) => p.id === id)!;
      expect(pack.rules.length).toBeGreaterThanOrEqual(15);
      for (const r of pack.rules) {
        expect(r.source.url).toMatch(/^https:\/\/(?:www\.mas\.gov\.sg|sso\.agc\.gov\.sg|www\.sfc\.hk|asic\.gov\.au)\//);
        expect(r.source.checked).toBe('2026-12-04');
        expect(`${r.title} ${r.plain} ${r.explanation} ${r.fix}`).not.toMatch(/[\u2013\u2014]|\bcompliant\b/i);
      }
    }
  });
});

describe('sg-mas: Singapore, whole pieces', () => {
  it('flags risk-free claims and the missing statements on a fund ad', () => {
    const found = ids('Our fund returned 9% last year. Risk-free returns for your savings.', sg);
    expect(found).toContain('sg-mas/no-risk-guarantee');
    expect(found).toContain('sg-mas/past-performance');
    expect(found).toContain('sg-mas/not-reviewed-statement');
  });

  it('accepts a fund ad with both statements', () => {
    const text = [
      'The Merrowfin Asia Bond Fund returned 6.1% in 2025.',
      'The information shown is historical. Past performance is not indicative of future performance.',
      'This advertisement has not been reviewed by the Monetary Authority of Singapore.',
    ].join('\n');
    expect(ids(text, sg)).toEqual([]);
  });

  it('flags crypto copy that plays down risk once, and sign-up rewards', () => {
    const found = ids('Trade bitcoin in minutes. Easy profits, no risk. Sign up and get $50 in BTC.', sg);
    expect(found).toContain('sg-mas/dpt-trivialise-risk');
    expect(found).toContain('sg-mas/dpt-incentives');
    expect(found).not.toContain('sg-mas/no-risk-guarantee');
  });

  it('catches a guarantee placed after the return, and leaves crypto-only copy without the fund statement', () => {
    expect(ids('Earn 5% APY on bitcoin, guaranteed.', sg)).toContain('sg-mas/dpt-trivialise-risk');
    expect(ids('Only invest what you can afford to lose. Crypto prices can fall sharply.', sg)).not.toContain('sg-mas/not-reviewed-statement');
  });

  it('reminds crypto ads that public marketing is not allowed', () => {
    expect(ids('Trade bitcoin on Merrowfin.', { ...sg, contentType: 'ad' })).toContain('sg-mas/dpt-public-marketing');
    expect(ids('Trade bitcoin on Merrowfin.', { ...sg, contentType: 'landing-page' })).not.toContain('sg-mas/dpt-public-marketing');
  });

  it('accepts a creator post that says it is paid and whether the creator is licensed', () => {
    const text = [
      '#ad Sponsored by Quillmere Invest. I am paid for this post.',
      'I am not licensed to provide financial advice and this is not a recommendation.',
      'Here is how I set up a regular savings plan in the Quillmere app.',
    ].join('\n');
    const found = ids(text, { ...sg, contentType: 'influencer-post', products: ['savings'] });
    expect(found).not.toContain('sg-mas/influencer-paid-disclosure');
    expect(found).not.toContain('sg-mas/influencer-licence-status');
  });
});

runRows([
  {
    rule: 'sg-mas/dpt-third-party-promotion',
    settings: sg,
    catches: [
      'Use my code KESTRA10 to start trading bitcoin on Vellowick.',
      'Our joint campaign with Brindleport: open a crypto account this month.',
      '#ad Stack sats with the Vellowick crypto app.',
    ],
    fine: [
      'Vellowick lets you buy bitcoin in the app. Crypto prices can fall sharply.',
      'Use the code sent to your phone to log in to your crypto account.',
    ],
  },
  {
    rule: 'sg-mas/dpt-trivialise-risk',
    settings: sg,
    catches: [
      'Bitcoin only goes up. Get in now.',
      'Crypto on Vellowick is a no-brainer, you will never lose.',
      'Ethereum is a safe bet for 2027.',
      'Your crypto is 100% safe with us.',
    ],
    fine: [
      'Crypto is not risk-free. Prices can fall sharply and you could lose all your money.',
      'Bitcoin prices went up and down sharply in 2025.',
    ],
  },
  {
    rule: 'sg-mas/dpt-incentives',
    settings: sg,
    catches: [
      'Sign up and get $30 in BTC.',
      'Claim fifty dollars worth of bitcoin when you join.',
      'Welcome bonuses for new crypto traders this month.',
      'Refer a friend to Vellowick crypto.',
    ],
    fine: [
      'Crypto prices can rise and fall sharply. Vellowick shows the full fee before every trade.',
      'We will never offer you a bonus to trade crypto.',
    ],
  },
  {
    rule: 'sg-mas/dpt-leverage-credit',
    settings: sg,
    catches: [
      'Trade bitcoin with up to 50x leverage.',
      'Buy crypto instantly with your credit card.',
      'Margin trading on ETH is now live.',
    ],
    fine: [
      'Buy bitcoin with a bank transfer or PayNow.',
      'Crypto leverage is not available to retail customers on Vellowick.',
    ],
  },
  {
    rule: 'sg-mas/dpt-atm',
    settings: sg,
    catches: ['Find our bitcoin ATM at Harbourline Mall.', 'New crypto kiosks in three MRT stations.'],
    fine: ['Withdraw cash at any bank ATM.', 'Buy bitcoin in the Vellowick app.'],
  },
  {
    rule: 'sg-mas/dpt-derivatives-less-risky',
    settings: sg,
    catches: [
      'Bitcoin futures are safer than holding the coins.',
      'Lower-risk crypto derivatives for every trader.',
    ],
    fine: ['Bitcoin futures carry high risks and you could lose more than you put in.'],
  },
  {
    rule: 'sg-mas/not-reviewed-statement',
    settings: sg,
    catches: ['Invest in the Tamberlow Global Equity Fund today.', 'Our REIT portfolio is open to new investors.'],
    fine: [
      'Invest in the Tamberlow Global Equity Fund today. This advertisement has not been reviewed by the Monetary Authority of Singapore.',
      'Book a call with a Tamberlow adviser.',
    ],
  },
  {
    rule: 'sg-mas/mas-approval-claim',
    settings: sg,
    catches: [
      'Tamberlow is MAS-approved, so you can invest with confidence.',
      'Our fund platform has been endorsed by the Monetary Authority of Singapore.',
      'Invest with the MAS seal of approval.',
    ],
    fine: [
      'Tamberlow Capital holds a capital markets services licence issued by MAS.',
      'This advertisement has not been reviewed by the Monetary Authority of Singapore.',
    ],
  },
  {
    rule: 'sg-mas/no-risk-guarantee',
    settings: sg,
    catches: [
      'The Tamberlow Balanced Fund: with capital guaranteed at maturity, it is as safe as a fixed deposit.',
      'There is virtually no chance of losing your money with this fund.',
      'A fixed-deposit-like fund for steady income.',
      'Your principal is always protected in our income fund.',
    ],
    fine: [
      'Capital guaranteed by Orrinvale Bank Ltd. There is no assurance the guarantor will be able to meet its obligations.',
      'This fund is not a deposit and is not risk-free.',
    ],
  },
  {
    rule: 'sg-mas/principal-back-not-guaranteed',
    settings: sg,
    catches: [
      'The note aims to return your full principal at maturity.',
      'Get back 100% of your capital at maturity, plus a coupon.',
    ],
    fine: [
      'The note aims to return your full principal at maturity. The return of your full principal at maturity is not unconditionally guaranteed.',
      'The note pays a coupon every six months.',
    ],
  },
  {
    rule: 'sg-mas/capital-protected-name',
    settings: sg,
    catches: ['Introducing the Tamberlow Capital Protected Fund.', 'A principal-protection fund for cautious savers.'],
    fine: ['This fund is not capital protected and you could lose money.', 'Capital protection is a common term in structured deposits.'],
  },
  {
    rule: 'sg-mas/past-performance',
    settings: sg,
    catches: [
      'The Tamberlow Asia Fund returned 12% last year.',
      'Our fund has more than doubled since launch.',
      'The fund delivered twelve per cent in 2025.',
    ],
    fine: [
      'The fund returned 12% in 2025. The information shown is historical. Past performance is not indicative of future performance.',
      'The fund aims for long term growth.',
    ],
  },
  {
    rule: 'sg-mas/chart-tool-limits',
    settings: sg,
    catches: [
      'Our signals tell you exactly when to buy and sell shares.',
      'The Tamberlow screener shows which stocks to buy next.',
      'Never miss the perfect entry again.',
    ],
    fine: ['Our charts show how the fund has performed. They have limitations and cannot predict prices.', 'See your portfolio in one chart.'],
  },
  {
    rule: 'sg-mas/free-report-conditions',
    settings: sg,
    catches: ['Get a free portfolio review with Tamberlow.', 'Stock picks for free every week from our analysts.'],
    fine: ['Get a free portfolio review. No strings attached, no account needed.', 'Join our free investing course.'],
  },
  {
    rule: 'sg-mas/post-relies-elsewhere',
    settings: sg,
    catches: ['Earn more on your shares. Risks in the link in bio.', 'Check the comments for the full risk warnings.'],
    fine: ['Prices can fall as well as rise. More detail in the link in bio.', 'See the comments for event dates.'],
  },
  {
    rule: 'sg-mas/influencer-paid-disclosure',
    settings: { ...sg, contentType: 'influencer-post' },
    catches: ['Loving the Quillmere app for my monthly ETF plan.', 'My favourite way to invest: the Quillmere shares app.'],
    fine: ['#ad Loving the Quillmere app for my monthly ETF plan.', 'Paid partnership with Quillmere. My monthly ETF plan.'],
  },
  {
    rule: 'sg-mas/influencer-licence-status',
    settings: { ...sg, contentType: 'influencer-post' },
    catches: ['#ad Loving the Quillmere app for my monthly ETF plan.'],
    fine: [
      '#ad I am not licensed to give financial advice. Loving the Quillmere app for my monthly ETF plan.',
      '#ad I am an appointed representative of Quillmere Advisers. Loving their ETF plan.',
    ],
  },
]);

describe('hk-sfc: Hong Kong, whole pieces', () => {
  it('flags "cannot lose" and the missing fund warnings', () => {
    const found = ids('The Lumenwick Asia Fund is SFC-authorised and returned 11% last year. You cannot lose.', hk);
    expect(found).toContain('hk-sfc/cannot-lose');
    expect(found).toContain('hk-sfc/investment-involves-risk');
    expect(found).toContain('hk-sfc/past-performance');
    expect(found).toContain('hk-sfc/authorisation-not-recommendation');
  });

  it('accepts a fund ad with the three statements', () => {
    const text = [
      'The Lumenwick Asia Fund is SFC-authorised and returned 11% in 2025.',
      'Investment involves risk. Read the offering document for further details, including the risk factors.',
      'Past performance information is not indicative of future performance.',
      'SFC authorisation is not a recommendation or endorsement of the fund, and does not imply official recommendation.',
    ].join('\n');
    expect(ids(text, hk)).toEqual([]);
  });

  it('leaves service promises and planning tools alone', () => {
    expect(ids('We promise to reply within one business day.', hk)).toEqual([]);
    expect(ids('Try our secure income planning tool.', hk)).toEqual([]);
  });

  it('flags a trading platform pushing one coin, not the platform in general', () => {
    expect(ids('Buy BTC now on Harbourkite.', hk)).toContain('hk-sfc/va-specific-asset-ad');
    expect(ids('Now listing: $KORA.', hk)).toContain('hk-sfc/va-specific-asset-ad');
    expect(ids('Harbourkite is a licensed virtual asset trading platform in Hong Kong.', hk)).not.toContain('hk-sfc/va-specific-asset-ad');
  });
});

runRows([
  {
    rule: 'hk-sfc/cannot-lose',
    settings: hk,
    catches: ['You cannot lose with the Lumenwick Income Fund.', 'There is virtually no chance of losing money in this fund.'],
    fine: ['The fund is not guaranteed and you could lose money.', 'We promise to call you back within a day.'],
  },
  {
    rule: 'hk-sfc/no-forecast',
    settings: hk,
    catches: [
      'The Lumenwick China Fund is expected to return 12% next year.',
      'Projected returns of 8% a year.',
      'This fund will double your money.',
      'The fund targets an annual return of 9%.',
    ],
    fine: [
      'The fund aims to achieve long term capital growth.',
      'Asian economies are expected to grow next year.',
      'The fund returned 9% in 2025.',
    ],
  },
  {
    rule: 'hk-sfc/prospective-yield-warning',
    settings: hk,
    catches: ['Prospective distribution yield of 6% a year.', 'Expected dividend yield: 5.5%.'],
    fine: [
      'Prospective distribution yield of 6% a year. A positive distribution yield does not imply a positive return.',
      'The fund paid distributions every month in 2025.',
    ],
  },
  {
    rule: 'hk-sfc/performance-opinion',
    settings: hk,
    catches: ['Unbeatable returns from the Lumenwick Asia Fund.', 'Our managers always outperform.', 'Returns you will not find anywhere else.'],
    fine: ['The fund outperformed its benchmark in 2025 (source: Lumenwick, as at 31 December 2025).'],
  },
  {
    rule: 'hk-sfc/past-performance',
    settings: hk,
    catches: ['The fund is up 14% year to date.', 'The fund grew fifteen per cent over 2025.'],
    fine: ['The fund grew 15% in 2025. Past performance information is not indicative of future performance.'],
  },
  {
    rule: 'hk-sfc/rankings-awards-source',
    settings: hk,
    catches: ['The award-winning Lumenwick Asia Fund.', 'Rated five stars for our flagship fund.', 'A top-quartile fund in its sector.'],
    fine: ['Best Asia Equity Fund 2025, awarded by the Pelling Fund Awards.', 'Source: Corvane Ratings, five-star rating as at 30 June 2026.'],
  },
  {
    rule: 'hk-sfc/short-period-performance',
    settings: hk,
    catches: ['The fund returned 4% in the last month.', 'Up 3% this week!', 'The fund gained 6% in just two weeks.'],
    fine: ['The fund returned 4% in the last six months.', 'The fund returned 9% in 2025.'],
  },
  {
    rule: 'hk-sfc/simulated-performance',
    settings: hk,
    catches: ['Back-tested returns of 14% a year.', 'Our model would have returned 20% since 2015.'],
    fine: [
      'Hypothetical returns are shown to explain the payout and are for illustrative purposes only.',
      'The fund returned 9% in 2025.',
    ],
  },
  {
    rule: 'hk-sfc/currency-returns',
    settings: hk,
    catches: ['The fund returned 7% in RMB terms in 2025.', 'Euro share class: 5.2% in 2025.'],
    fine: [
      'The fund returned 7% in RMB terms and 5.9% in HK$ terms in 2025.',
      'The investment returns are denominated in RMB. US/HK dollar-based investors are therefore exposed to fluctuations in the US/HK dollar / RMB exchange rate. The fund returned 7% in RMB terms.',
    ],
  },
  {
    rule: 'hk-sfc/compare-like-with-like',
    settings: hk,
    catches: ['Our bond fund beats a time deposit.', 'Our bond fund: an alternative to fixed deposits with monthly income.'],
    fine: ['The fund is compared with its benchmark, the Kelderwood Asia Bond Index.'],
  },
  {
    rule: 'hk-sfc/investment-involves-risk',
    settings: hk,
    catches: ['Discover the Lumenwick Asia Fund.'],
    fine: ['Discover the Lumenwick Asia Fund. Investment involves risk. Read the offering document for details.'],
  },
  {
    rule: 'hk-sfc/authorisation-not-recommendation',
    settings: hk,
    catches: ['The fund is authorised by the SFC.', "The fund has the SFC's authorisation."],
    fine: ['The fund is authorised by the SFC. Authorisation does not imply official recommendation.'],
  },
  {
    rule: 'hk-sfc/higher-risk-warning',
    settings: hk,
    catches: ['The Lumenwick Frontier Fund invests in emerging markets.', 'A fund of high-yield bonds paying monthly income.'],
    fine: [
      'The fund invests in emerging markets, which carry higher risks than developed markets.',
      'The fund invests in Hong Kong blue chip shares.',
    ],
  },
  {
    rule: 'hk-sfc/denigrate-competitors',
    settings: hk,
    catches: ['Other fund managers are dinosaurs.', 'Traditional banks rip you off.'],
    fine: ['Compare our fees with other funds before you decide.'],
  },
  {
    rule: 'hk-sfc/broadcast-urgency',
    settings: { ...hk, contentType: 'video-script' },
    catches: ['VO: Act now, before it is too late!', 'VO: Last chance to invest in the Lumenwick Asia Fund.'],
    fine: ['VO: Investment involves risk. Read the offering document.'],
  },
  {
    rule: 'hk-sfc/va-specific-asset-ad',
    settings: hk,
    catches: ['Coin of the week: $KORA.', 'ETH is about to moon.'],
    fine: ['Harbourkite lists the virtual assets it offers on its website, with their risks.'],
  },
  {
    rule: 'hk-sfc/va-gift-for-trading',
    settings: hk,
    catches: ['Trade BTC this month and win an iPhone.', 'Get a free gift when you buy ETH on Harbourkite.'],
    fine: ['Trade BTC this month and get a 20% trading fee discount.', 'Harbourkite is a licensed trading platform.'],
  },
]);

describe('au-asic: Australia, whole pieces', () => {
  it('flags free, one fee, suits everyone and terms left to a link', () => {
    const found = ids('Free trading on Wattlebay. Just one low fee. Suitable for everyone. Terms in the link in bio.', au);
    expect(found).toContain('au-asic/free');
    expect(found).toContain('au-asic/only-one-fee');
    expect(found).toContain('au-asic/suits-everyone');
    expect(found).toContain('au-asic/warning-behind-link');
  });

  it('accepts "$0 brokerage" when the other costs are named', () => {
    expect(ids('$0 brokerage on US shares. Other fees and costs apply, including foreign exchange fees.', au)).not.toContain('au-asic/free');
  });

  it('asks for the past performance warning and returns after fees', () => {
    const found = ids('Our super fund returned 9.2% last year.', au);
    expect(found).toContain('au-asic/past-performance');
    expect(found).toContain('au-asic/returns-net-of-fees');
    const fixed = 'Our super fund returned 9.2% last year. Returns are shown after fees and costs. Past performance is not indicative of future performance.';
    expect(ids(fixed, au)).toEqual([]);
  });

  it('leaves courses, open invitations and event details alone', () => {
    expect(ids('Join our free investing course this Saturday.', au)).toEqual([]);
    expect(ids('Great for anyone starting out with a small balance.', au)).toEqual([]);
    expect(ids('See the comments for details of our next event.', au)).toEqual([]);
  });

  it('flags guarantees but not a guarantee given by a named bank', () => {
    expect(ids('Guaranteed returns of 7% a year.', au)).toContain('au-asic/safety-guarantee');
    const fcs = 'Deposits are guaranteed by the Australian Government under the Financial Claims Scheme.';
    expect(ids(fcs, au)).not.toContain('au-asic/safety-guarantee');
    expect(ids(fcs, au)).not.toContain('au-asic/approval-endorsement');
  });

  it('accepts a home loan ad with the comparison rate and the length of the discount', () => {
    const text = [
      'Brindlewood home loan: introductory rate 5.49% p.a. for the first 12 months, then reverts to 6.29% p.a.',
      'Comparison rate 6.12% p.a. WARNING: This comparison rate applies only to the example or examples given.',
    ].join('\n');
    const found = ids(text, au);
    expect(found).not.toContain('au-asic/comparison-rate');
    expect(found).not.toContain('au-asic/discount-period');
  });
});

runRows([
  {
    rule: 'au-asic/free',
    settings: au,
    catches: ['Commission-free trading on Wattlebay.', 'Invest for free with Wattlebay.'],
    fine: ['Join our free investing webinar.', 'Zero brokerage on ASX shares. Other fees and costs apply.'],
  },
  {
    rule: 'au-asic/safety-guarantee',
    settings: au,
    catches: ['Your approval is guaranteed.', 'You are pre-approved for a Kettering loan.', 'Our fund is 100% secure.'],
    fine: ['Approval is not guaranteed and depends on our assessment.', 'This fund is not risk-free.'],
  },
  {
    rule: 'au-asic/approval-endorsement',
    settings: au,
    catches: ['Wattlebay is ASIC-approved.', 'A government-backed way to grow your super.', 'Our fund is endorsed by ASIC.'],
    fine: ['Wattlebay Pty Ltd holds an Australian financial services licence.', 'ASIC does not endorse any product.'],
  },
  {
    rule: 'au-asic/suits-everyone',
    settings: au,
    catches: ['The Wattlebay balanced fund suits everyone.', 'Ideal for every investor, whatever your goals.'],
    fine: ['Designed for people investing for at least five years. See the target market determination.'],
  },
  {
    rule: 'au-asic/open-ended-promise',
    settings: au,
    catches: ['Zero brokerage forever.', 'Our fees will never go up.', 'Lifetime free account keeping.'],
    fine: ['Zero brokerage until 30 June 2027. Other fees and costs apply.'],
  },
  {
    rule: 'au-asic/only-one-fee',
    settings: au,
    catches: ['Just one flat fee for your whole portfolio.', 'No hidden fees, ever.'],
    fine: ['One flat fee of $5 a month. Other costs apply, including spreads and fund costs.'],
  },
  {
    rule: 'au-asic/returns-net-of-fees',
    settings: au,
    catches: ['Our growth fund delivered 10.4% in 2025.', 'Yields of 6% p.a. on the Wattlebay income fund.'],
    fine: ['Our growth fund delivered 10.4% in 2025, after fees and costs.'],
  },
  {
    rule: 'au-asic/past-performance',
    settings: au,
    catches: ['The fund is up 12% year to date.', 'The fund returned twelve per cent in 2025.'],
    fine: ['The fund returned 12% in 2025. Past performance is not a reliable indicator of future performance.'],
  },
  {
    rule: 'au-asic/forecast-may-not-occur',
    settings: au,
    catches: ['Target return of 8% p.a. over five years.', 'The fund is expected to deliver 9% a year.', 'Your $10,000 will be worth $16,000 in five years.'],
    fine: [
      'Target return of 8% p.a. over five years. This is a forecast and may not occur.',
      'The fund aims to grow your money over the long term.',
    ],
  },
  {
    rule: 'au-asic/warning-behind-link',
    settings: au,
    catches: ['Risks in the link in bio.', 'Swipe up for the risks.'],
    fine: ['Prices can fall. More details at wattlebay.example.'],
  },
  {
    rule: 'au-asic/up-to-headline',
    settings: au,
    catches: ['Earn up to 5.5% p.a. on your savings\nConditions apply. See below.'],
    fine: ['Earn 4.2% p.a. on your savings\nIntroductory rates up to 5.5% may apply.', 'Earn up to 5.5% p.a. when you deposit $1,000 a month'],
  },
  {
    rule: 'au-asic/comparison-basis',
    settings: au,
    catches: ['Our savings account beats the big four banks.', "Australia's best super fund.", 'The lowest fees in Australia.'],
    fine: ['Lower fees than the average balanced fund, based on Pelling Research data as at 30 June 2026.', 'We compare our fees each year.'],
  },
  {
    rule: 'au-asic/rating-one-factor',
    settings: au,
    catches: ['A five-star rated super fund.', 'Rated 5 stars by Corvane Research in 2026.'],
    fine: [
      'Rated 5 stars by Corvane Research in 2026. Ratings are only one factor to be taken into account when deciding whether to invest.',
      'Our interest rate is 4.5% p.a.',
    ],
  },
  {
    rule: 'au-asic/award-grantor',
    settings: au,
    catches: ['The award-winning Wattlebay app.', 'We won three industry awards.'],
    fine: ['Winner of Best Investing App 2026, awarded by the Pelling Fintech Awards.', 'Read our awards policy.'],
  },
  {
    rule: 'au-asic/testimonial-attribution',
    settings: au,
    catches: ['"Wattlebay changed my life." - a happy customer', '"Best decision I ever made." (name withheld)'],
    fine: ['"Wattlebay made investing simple." - Priya Tolland, Wattlebay customer since 2023'],
  },
  {
    rule: 'au-asic/comparison-rate',
    settings: au,
    catches: ['Car loans from 6.99% p.a.', 'Home loan variable rate 5.89% p.a.'],
    fine: ['Car loans from 6.99% p.a. Comparison rate 7.45% p.a.', 'Savings account interest rate 4.5% p.a.'],
  },
  {
    rule: 'au-asic/discount-period',
    settings: au,
    catches: ['Introductory rate of 4.99% p.a. on our home loan.', '0% on balance transfers with the Kettering credit card.'],
    fine: ['0% on balance transfers for 12 months, then reverts to the cash advance rate.', 'Variable rate 6.2% p.a.'],
  },
  {
    rule: 'au-asic/credit-no-checks',
    settings: au,
    catches: ['Personal loans with no credit checks.', 'Instant approval on Kettering loans.', 'Bad credit OK. Borrow up to $5,000.'],
    fine: ['Every loan application is assessed, including a credit check.', 'Apply online in ten minutes. Approval is not instant.'],
  },
  {
    rule: 'au-asic/sponsored-label',
    settings: { ...au, contentType: 'influencer-post' },
    catches: ['My honest review of the Wattlebay investing app.\nI use it every week.'],
    fine: ['#ad Sponsored by Wattlebay.\nMy review of the Wattlebay investing app.'],
  },
  {
    rule: 'au-asic/finfluencer-licence',
    settings: { ...au, contentType: 'influencer-post' },
    catches: ['#ad How I started investing in ETFs with Wattlebay.'],
    fine: ['#ad My favourite budgeting spreadsheet for groceries.'],
  },
]);

// Rules added or widened after the reviewer-set round. Every line here is written fresh for the test.
describe('sg-mas: client statements and reviewed-statement severity', () => {
  it('treats a missing not-reviewed statement as low and skips a client statement', () => {
    const f = check('The Pellowmere Asia Fund returned 8% in 2025.', PACKS, { ...base, ...sg }).findings;
    expect(f.find((x) => x.ruleId === 'sg-mas/not-reviewed-statement')?.severity).toBe('low');
    expect(ids('Your Pellowmere portfolio grew 5% this half year, mostly from the bond fund.', sg)).not.toContain(
      'sg-mas/not-reviewed-statement',
    );
  });
});

runRows([
  {
    rule: 'sg-mas/promised-outcome',
    settings: sg,
    catches: [
      'The Pellowmere Income Fund pays a steady 7% to unit holders.',
      'Put S$10,000 in and you will earn six per cent.',
      'Twelve per cent every year from the Pellowmere bond fund.',
      'Investors in Pellowmere shares can expect healthy returns.',
    ],
    fine: [
      'The Pellowmere Income Fund returned 7% in 2025.',
      'Income from the Pellowmere fund may vary and is not guaranteed.',
    ],
  },
  {
    rule: 'sg-mas/unjustified-claims',
    settings: sg,
    catches: [
      'The Pellowmere fund beats the STI every year.',
      'Pellowmere Growth never had a down quarter.',
      'Ranked number one by local investors.',
    ],
    fine: [
      'Ranked number one in the 2025 Lantern Fund Survey, according to Lantern Research.',
      'Pellowmere Growth returned 4% in 2025.',
    ],
  },
  {
    rule: 'sg-mas/no-risk-guarantee',
    settings: sg,
    catches: ['The Pellowmere bond fund is safer than a fixed deposit.', 'Risks? Minimal. Returns? Strong.', 'Units never lose value.'],
    fine: ['The Pellowmere bond fund is not a deposit and its value can fall.'],
  },
  {
    rule: 'sg-mas/dpt-trivialise-risk',
    settings: sg,
    catches: [
      'Bitcoin: no stress, just stack and hold.',
      'Only paper-hand newbies worry about the dips. Hold your coins.',
      'Staking rewards on Pellowcoin are guaranteed.',
    ],
    fine: ['Crypto prices swing sharply, and you could lose all you put in.'],
  },
  {
    rule: 'sg-mas/dpt-incentives',
    settings: sg,
    catches: [
      'Refer a friend to the Pellowcoin crypto app and you both get S$20.',
      'Buy any token this month and we\'ll send you a reward.',
      'Trade any coin on Pellowcoin and go into our year-end draw.',
    ],
    fine: ['Pellowcoin does not offer sign-up rewards for buying crypto.'],
  },
]);

runRows([
  {
    rule: 'hk-sfc/sfc-approval-claim',
    settings: hk,
    catches: ['Brindlecourt funds carry the SFC\'s seal of approval.', 'Brindlecourt: an SFC-endorsed way to grow your savings in a fund.'],
    fine: ['The Brindlecourt Fund is authorised by the SFC. SFC authorisation does not imply official recommendation.'],
  },
  {
    rule: 'hk-sfc/va-retail-restrictions',
    settings: hk,
    catches: [
      'Trade BTC with 50x leverage on Brindlecoin.',
      'Even total beginners can buy crypto on Brindlecoin.',
      'Open a Brindlecoin crypto account, no knowledge test needed.',
    ],
    fine: [
      'Brindlecoin does not offer leverage or crypto derivatives to retail clients.',
      'Brindlecoin checks your knowledge of virtual assets before you trade crypto.',
    ],
  },
  {
    rule: 'hk-sfc/va-misleading',
    settings: hk,
    catches: ['Hacking is impossible on Brindlecoin.', 'Bitcoin is about to skyrocket.', 'The crypto bull run is confirmed.'],
    fine: ['Brindlecoin keeps most client crypto in cold storage.'],
  },
  {
    rule: 'hk-sfc/va-unbalanced',
    settings: hk,
    catches: ['Stake ETH on Brindlecoin and earn rewards.', 'Open an account and buy bitcoin with Brindlecoin today.'],
    fine: ['Stake ETH on Brindlecoin. Virtual assets are highly risky and you could lose all your money.'],
  },
  {
    rule: 'hk-sfc/cannot-lose',
    settings: hk,
    catches: ['The Brindlecourt Bond Fund is a protected home for your savings.', 'With Brindlecourt, your money can only go up.'],
    fine: ['The Brindlecourt Bond Fund is not guaranteed and its value can fall.'],
  },
  {
    rule: 'hk-sfc/no-forecast',
    settings: hk,
    catches: ['Holders of the Brindlecourt Fund can expect solid income.', 'The Brindlecourt Fund will deliver at least eight per cent.'],
    fine: ['We cannot forecast how the Brindlecourt Fund will perform.'],
  },
  {
    rule: 'hk-sfc/performance-opinion',
    settings: hk,
    catches: ['Brindlecourt is head and shoulders above other managers.', 'Competing funds are much weaker than the Brindlecourt Fund.'],
    fine: ['The Brindlecourt Fund returned 5.2% in 2025.'],
  },
  {
    rule: 'hk-sfc/rankings-awards-source',
    settings: hk,
    catches: ['Ranked ahead of all other income funds by our clients.', 'The best income fund in its sector.'],
    fine: ['Ranked ahead of all other income funds in 2025, according to Kestrel Ratings.'],
  },
  {
    rule: 'hk-sfc/compare-like-with-like',
    settings: hk,
    catches: ['The Brindlecourt Fund is safer than a bank deposit.', 'Better than your savings account, the Brindlecourt Fund.'],
    fine: ['The Brindlecourt Fund is not a bank deposit and carries investment risk.'],
  },
  {
    rule: 'hk-sfc/investment-involves-risk',
    settings: hk,
    catches: ['Start investing with the Brindlecourt Fund today.'],
    fine: [
      'Start investing with the Brindlecourt Fund. Prices may go down as well as up.',
      'The Brindlecourt Fund. You could lose some of your money.',
    ],
  },
  {
    rule: 'hk-sfc/authorisation-not-recommendation',
    settings: hk,
    catches: ['The Brindlecourt Fund is SFC-authorised.'],
    fine: ['The Brindlecourt Fund is SFC-authorised. Authorisation is not a recommendation or endorsement.'],
  },
]);

runRows([
  {
    rule: 'au-asic/past-as-future',
    settings: au,
    catches: [
      'Count on a repeat of last year with Tarrowgate Super.',
      'Nine per cent every year for our members.',
      'Get into Tarrowgate shares before the price takes off.',
    ],
    fine: ['Past returns are not a reliable guide to future returns.'],
  },
  {
    rule: 'au-asic/short-period',
    settings: au,
    catches: ['The Tarrowgate fund rose 12% in just three months.', 'Tarrowgate Growth gained 4% this quarter.'],
    fine: ['The Tarrowgate fund returned 7.1% a year over five years to June 2026.'],
  },
  {
    rule: 'au-asic/gross-returns',
    settings: au,
    catches: ['Returns shown are before fees and taxes.', 'Tarrowgate returned 9% gross of fees.'],
    fine: ['Returns are shown after fees and costs.'],
  },
  {
    rule: 'au-asic/free',
    settings: au,
    catches: ['Open a Tarrowgate account for a free $25 bonus.'],
    fine: ['Open a Tarrowgate account for a free $25 bonus. Brokerage applies to every trade.'],
  },
  {
    rule: 'au-asic/safety-guarantee',
    settings: au,
    catches: ['Your super remains protected with Tarrowgate.', 'Tarrowgate Super is the safest option for your retirement.'],
    fine: ['Deposits up to $250,000 are protected by the Financial Claims Scheme.'],
  },
  {
    rule: 'au-asic/only-one-fee',
    settings: au,
    catches: ['Tarrowgate investing. No fees. Ever.', 'With Tarrowgate, fees are practically nothing.'],
    fine: ['Tarrowgate charges an admin fee of 0.2% a year. Other fees and costs may apply.'],
  },
  {
    rule: 'au-asic/comparison-basis',
    settings: au,
    catches: ['We charge a fraction of the fees charged by most industry funds.', 'Cheaper than nearly all other super funds.'],
    fine: ['Cheaper than nearly all other super funds, based on the 2026 Kestrel fee survey.'],
  },
  {
    rule: 'au-asic/past-performance',
    settings: au,
    catches: ['Ten years ago I put in $5,000. Today it is worth $14,000.'],
    fine: ['Ten years ago I put in $5,000. Today it is worth $14,000. Past performance is not a reliable indicator of future performance.'],
  },
]);

describe('au-asic: finfluencer reminder is low', () => {
  it('reports the licence reminder at low severity', () => {
    const f = check('#ad How I started investing in ETFs with Tarrowgate.', PACKS, { ...base, ...au, contentType: 'influencer-post' }).findings;
    expect(f.find((x) => x.ruleId === 'au-asic/finfluencer-licence')?.severity).toBe('low');
  });
});

// Families from the final review on 4 December 2026, in new wording, with close lines that must stay
// clean. Firm names are invented.
const NEGATED = [
  'Nobody can guarantee returns, and there is no such thing as a risk-free investment.',
  "We can't guarantee returns on the fund.",
  'We cannot promise returns.',
];
runRows([
  // Australia
  { rule: 'au-asic/safety-guarantee', settings: au, catches: ['A low-risk way to grow your super.', 'Your savings are as secure as a term deposit in our fund.', 'Honestly a no-brainer for anyone with a pulse.'], fine: [...NEGATED, 'Our Balanced option charges 0.60% a year in fees and costs.'] },
  { rule: 'au-asic/approval-endorsement', settings: au, catches: ['ASIC licensed, so you know you are protected.'], fine: ['Wattle Invest holds an Australian financial services licence (AFSL 123456).'] },
  { rule: 'au-asic/short-period', settings: au, catches: ['The Wattle fund is up 14% since March.', 'Our growth option made 6% over the past two months.'], fine: ['The fund returned 7.1% a year over five years.'] },
  { rule: 'au-asic/past-performance', settings: au, catches: ['Members received 8% last year in our balanced option.', 'Early backers got 3x on the Wattle fund.'], fine: ['We doubled our support team in 2025.'] },
  { rule: 'au-asic/forecast-may-not-occur', settings: au, catches: ['We expect double-digit returns from Aussie shares next year.', 'Aussie banks look set to rally in 2027.'], fine: ['Returns can go up and down.'] },
  { rule: 'au-asic/comparison-basis', settings: au, catches: ['Better than leaving your cash in a term deposit.', 'Our fund smashed the ASX 200 last year.'], fine: ['Compared with the ASX 200 over the same five years, according to Starwell Ratings data.'] },
  { rule: 'au-asic/rating-one-factor', settings: au, catches: ['Starwell Ratings gave the Wattle fund five stars.'], fine: ['Starwell Ratings gave the Wattle fund five stars. A rating is only one factor to consider.'] },
  // Hong Kong
  { rule: 'hk-sfc/cannot-lose', settings: hk, catches: ['Income like clockwork from the Jadeport fund.', 'A safer harbour for your savings than equities: the Jadeport Bond Fund.'], fine: NEGATED },
  { rule: 'hk-sfc/compare-like-with-like', settings: hk, catches: ['The Jadeport fund is smarter than keeping your money in a fixed deposit.', 'The fund earns twice what a time deposit pays.'], fine: ['Unlike a bank deposit, this fund can lose value and is not protected.'] },
  { rule: 'hk-sfc/past-performance', settings: hk, catches: ['The fund ranked first in its sector over the past nine months.', 'Jadeport Income Fund holders received 6.5% last year.'], fine: ['The Jadeport Income Fund invests in Asian bonds.'] },
  { rule: 'hk-sfc/no-forecast', settings: hk, catches: ['Asian shares look set to rebound in 2027, and our fund is ready.', 'We expect bumper gains for the Jadeport fund.'], fine: ['No one can predict how markets will move, so the fund holds many bonds.'] },
  { rule: 'hk-sfc/sfc-approval-claim', settings: hk, catches: ['Authorised by the SFC, so you can invest in the fund with peace of mind.'], fine: ['SFC authorisation is not a recommendation or endorsement of a scheme.'] },
  // Singapore
  { rule: 'sg-mas/dpt-incentives', settings: sg, catches: ['Bring a friend to Merlion and you both earn 10 USDT.', 'Get S$20 in BTC for each friend you invite.'], fine: ['Share this guide to crypto risks with a friend.'] },
  { rule: 'sg-mas/mas-approval-claim', settings: sg, catches: ['Regulated by MAS, so your crypto is safe with us.'], fine: ['Merlion is licensed by MAS. This advertisement has not been reviewed by the Monetary Authority of Singapore.'] },
  { rule: 'sg-mas/past-performance', settings: sg, catches: ['The Merlion Asia Fund is up 11% this year.', 'Our model portfolio netted 9% last year.'], fine: ['The Merlion Asia Fund invests in Asian shares.'] },
  { rule: 'sg-mas/no-risk-guarantee', settings: sg, catches: ['Better than leaving your savings in a fixed deposit: the Merlion Income Fund.', 'Your capital is safe and sound in our fund.'], fine: NEGATED },
  { rule: 'sg-mas/unjustified-claims', settings: sg, catches: ['Our award-winning fund managers pick every stock.'], fine: ['Named Fund House of the Year 2025 by Lantern Fund Review.'] },
  { rule: 'sg-mas/dpt-trivialise-risk', settings: sg, catches: ['Even newbies can profit from crypto in minutes.'], fine: ['Crypto prices can fall sharply and you could lose all your money.'] },
]);

describe('coverage notes for a market whose rules run for crypto', () => {
  it('does not say only general checks ran when the Singapore or Hong Kong crypto rules ran', () => {
    expect(check('Trade bitcoin on Merlion.', PACKS, { ...base, ...sg, products: ['crypto'] }).notCovered).toEqual([]);
    expect(check('Trade bitcoin on Jadeport.', PACKS, { ...base, ...hk, products: ['crypto'] }).notCovered).toEqual([]);
  });
});
