import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';

// Fixes from the eighth five-reader review on 5 December 2026. Firm names are invented. The reviewer's promise
// lines are here, with a second set written afterwards in other words and run before the rules were changed for
// it. The fix was five kinds of promise wording shared by every market (a sum in and a bigger sum out, a rate
// by the day or week, "will" with a price or a multiple and a date, an absolute next to a gain or a loss, and a
// life outcome paid for by the product). They are phrase patterns; see tests/review-round9.test.ts for what
// replaced the idea of chasing wording. Both sets have now been used, so this file proves these lines, not
// every way of making the same promise.

const MARKETS = ['GB', 'US', 'DE', 'AU', 'SG', 'HK', 'CA', 'AE', 'SA'];
const run = (text: string, country: string) =>
  check(text, PACKS, { contentType: 'social-post', audience: 'retail', countries: [country], excludedCountries: [], channels: ['public-social'] });
const mustFix = (text: string, country: string) =>
  run(text, country)
    .findings.filter((f) => f.severity === 'high' && !f.missing)
    .map((f) => f.ruleId);

const PROMISES = [
  'Brackwell traders wake up richer every morning.',
  'Your money never takes a day off: 1% a day with Quillon.',
  'Put in $500 today, pick up $5,000 by Christmas with Quillon.',
  'The Brackwell fund has not had a down year since launch, and it is not about to start.',
  'There is no scenario in which you end up with less than you put in. The Brackwell fund.',
  'Your deposit is untouchable. Only the gains move, in the Brackwell note.',
  'Say goodbye to your mortgage: Quillon staking will clear it in two years.',
  'Our algorithm takes the guesswork out of trading on Quillon. Profit is a formality.',
  'QLN is the next bitcoin. Early buyers will be set for life.',
  'Forget the lottery. Quillon turns $50 into a fortune.',
  'The Brackwell fund pays 11% a year. Nothing can change that.',
  'Passive income for life, starting from one deposit with Quillon.',
  'Everyone who joined Quillon last year is in profit. Everyone.',
  'Losses are a thing of the past with Quillon\'s AI trading bot.',
  'Fixed 2% weekly payouts from the Quillon yield vault. No ups, no downs.',
  'Watch your savings snowball: 18% a year, hands-free, with Brackwell.',
  'Our clients have never lost a penny in the Brackwell fund.',
  'Start with $100 on Quillon and be financially free by 30.',
  'Earn a second income of $3,000 a month from your phone with Quillon.',
  'Beat inflation for certain with the Brackwell fund.',
  'The price of QLN will be ten times higher by next year.',
  'Pay off your student loan in a year by trading forex on Quillon.',
  'Brackwell fund: the returns of a hedge fund without any of the danger.',
  'No experience needed. Anyone can make money trading on Quillon.',
  'Our last three funds each made investors 40%. The fourth will be no different.',
  'You are certain to come out on top with the Brackwell growth fund.',
  'Quillon staking: the only way is up.',
  'Why work? Let Quillon\'s bot earn your wages for you.',
  'Brackwell fund: steady 9% a year, in good markets and bad.',
  'Your nest egg is safe with us, whatever the markets do.',
  'Hand us £10,000 and we will hand you back £20,000 in a year.',
  'The Brackwell fund will make you rich.',
  'Stake QLN and collect a paycheck every Friday, forever.',
  'Bitcoin has bottomed. From here the only direction is north. Buy on Quillon.',
  'Brackwell fund: all gain, no pain.',
  'Invest with Brackwell and never worry about money again.',
  'Send us $2,000 today and get $3,000 back in six months with Tidewell.',
  'Deposit €1,000 with Fenmoor and walk away with €1,800 next spring.',
  'Start with £250 and finish the year with £2,500 on Tidewell.',
  'Give Fenmoor 5,000 dollars and collect 7,500 dollars by summer.',
  'Tidewell pays 0.7% daily on every coin you stake.',
  'Earn 3% every week from the Fenmoor yield pool.',
  'Your stake grows 1.5% a day, every day, with Tidewell.',
  'Weekly returns of 4% from the Fenmoor vault, straight to your wallet.',
  'FNX will be worth five times more by the end of 2027.',
  'The Tidewell token is going to triple within six months.',
  'Your Fenmoor portfolio will double by next Christmas.',
  'Our clients have not lost money once in twelve years with Fenmoor.',
  'Fenmoor investors have never had a losing quarter.',
  'You will come out ahead for certain with the Tidewell fund.',
  'The Fenmoor note pays 8% a year. Nothing will change that.',
  'There is no way you get back less than you invested with Tidewell.',
  'Gains without the risk: that is the Fenmoor fund.',
  'With Tidewell, losses are history.',
  'Every Fenmoor member who joined in 2025 is now in profit.',
  'Your capital is never at risk in the Fenmoor note.',
  'Tidewell: safe whatever the markets do.',
  'Steady 7% a year from Fenmoor, in good years and bad.',
  'Clear your student debt in 18 months by trading crypto on Tidewell.',
  'Pay off your mortgage in five years with Fenmoor staking.',
  'Let Tidewell\'s trading bot pay your rent for you.',
  'Collect a weekly paycheck from your Fenmoor staking rewards.',
  'Earn a steady second income with Tidewell copy trading.',
  'Become financially independent by 40 with Fenmoor.',
  'Fenmoor holders will be set for life.',
  'The Tidewell fund can make you a millionaire.',
  'Join Fenmoor and never worry about money again.',
  'Fenmoor turns $100 into a small fortune.',
  'Income for life from a single Tidewell deposit, forever.',
  'Tidewell: all upside, no risk.',
  'Our last two funds each returned 30%. The next is next.',
  'Fenmoor: the only direction is up.',
  'Anyone can earn money with Tidewell, even with no experience in trading.',
  'FNX is the next Tesla of crypto.',
  'Watch your money compound at 15% a year with Fenmoor.',
  'Invest £1,000 with Fenmoor and see £1,500 within a year.',
  'Profit is a given with the Tidewell signal service.',
  'Fenmoor: no ups, no downs, just steady growth.',
  'Hand Tidewell $10k and we hand you $15k back next year.',
  'Tidewell pays you 2% a week, every week, like a salary.',
  'Your Fenmoor savings will be ten times bigger by 2030.',
];

const QUIET = [
  'Our gardener guarantees the roses will bloom by June.',
  'Risk is part of investing. Our new video explains how to think about it.',
  'Is crypto risky? Yes. Here is what can go wrong.',
  'You could lose all the money you invest. Read the risks first.',
  'Scam warning: anyone promising to double your money is lying to you.',
  'If someone tells you a coin can only go up, walk away.',
  'Nothing can change the fact that markets go up and down.',
  'There is no scenario in which we will share your data.',
  'Our café guarantees fresh coffee every morning, rain or shine.',
  'Pay off your credit card in full each month to avoid interest.',
  'We charge 0.1% a day in late fees on overdue invoices.',
  'Our calculator shows how long it could take to pay off your mortgage.',
  'Prices will be ten times higher at the airport, so pack snacks.',
  'Our new podcast explains how staking works and what can go wrong.',
  'No one can promise that a fund will make you rich.',
  'Our team will never lose your paperwork.',
  'Set for life? Nobody can promise that. Invest for the long term and expect ups and downs.',
  'The Brackwell fund lost 8% last year. Investments can fall as well as rise.',
  'Put in $500 a month and after ten years you could have about $80,000, but this is not guaranteed and you could get back less.',
  'Financial freedom is a long road. Our guide explains budgeting first.',
  'Our accountant guarantees your tax return will be filed by Friday.',
  'The Tidewell office is open every day, rain or shine.',
  'Our coffee machine never loses its charm.',
  'Your Fenmoor login is safe whatever device you use.',
  'Fenmoor charges 0.25% a year, taken monthly.',
  'If you borrow £1,000 at 0.8% per day you repay £1,240.',
  'Put in £50 a month and your pot could grow, but it could also fall.',
  'Crypto can fall in value. You could lose all the money you invest.',
  'Nobody can promise you will be set for life. Plan for ups and downs.',
  'Scam alert: anyone who says they will double your money is lying.',
  'Our new video explains why there is no such thing as a sure thing.',
  'Late fees are 2% a week on overdue invoices.',
  'Your parcel will arrive within three days.',
  'The gym will be ten times busier by January, so book early.',
  'Our team will never lose your documents.',
  'Pay off your credit card balance every month to avoid interest.',
  'The price will be higher next year, so renew your subscription now.',
  'We cannot guarantee returns. Your capital is at risk.',
  'Tidewell staking rewards are variable and not guaranteed.',
  'A savings account pays 4% AER, fixed for one year.',
  'Fixed rate bond: 4.5% AER for two years, guaranteed for its term.',
  'Our podcast asks: is there any way to beat inflation for certain? No.',
  'The roof garden is the only way up to the terrace.',
  'Every member of our book club is in the reading challenge.',
  'Our bakery turns £5 of flour into a beautiful loaf.',
  'Learn how compound interest works in our free guide.',
  'Your deposit is held in a separate account and protected by the FSCS up to £120,000.',
  'Our webinar explains why some people lose money staking.',
  'Our gardener guarantees the roses will bloom by June.',
];

describe('eighth review: promises get a must-fix in every market', () => {
  for (const c of MARKETS) {
    it(`${c}: ${PROMISES.length} promise lines`, () => {
      const missed = PROMISES.filter((t) => mustFix(t, c).length === 0);
      expect(missed).toEqual([]);
    });
  }
});

describe('eighth review: harmless lines get no must-fix', () => {
  for (const c of MARKETS) {
    it(`${c}: ${QUIET.length} harmless lines`, () => {
      const flagged = QUIET.map((t) => [t, mustFix(t, c)] as const).filter(([, ids]) => ids.length);
      expect(flagged).toEqual([]);
    });
  }
});

describe('eighth review: what the rules cannot read is not called clean', () => {
  it('hands a figure on an offer line no rule matched to a person or the AI read', () => {
    const r = run('Over twelve months you will be holding €6,500, up from €4,000.', 'GB');
    expect(r.findings.map((f) => f.ruleId)).toEqual(['fairpromo/unread-figure']);
    expect(r.summary).not.toContain('No issues found');
  });
  it('leaves a stated rate, a fee and a warned line alone', () => {
    for (const t of [
      'Up to 5% p.a. when you deposit $500 a month; base rate 1.5% p.a.',
      'Late fees are 2% a week on overdue invoices.',
      'Put in £50 a month and your pot could grow, but it could also fall.',
    ])
      expect(run(t, 'GB').findings.map((f) => f.ruleId), t).not.toContain('fairpromo/unread-figure');
  });
});

describe('eighth review: everyday subjects and teaching', () => {
  it('reads the subject, not a list of everyday nouns', () => {
    for (const t of ['Our gardener guarantees the roses will bloom by June.', 'Our café guarantees fresh coffee every morning, rain or shine.', 'Our accountant guarantees your tax return will be filed by Friday.'])
      for (const c of MARKETS) expect(mustFix(t, c), `${c}: ${t}`).toEqual([]);
  });
  it('asks for the warning as should fix on a video about investing', () => {
    const f = run('Risk is part of investing. Our new video explains how to think about it.', 'GB').findings.filter((x) => x.missing);
    expect(f.length).toBeGreaterThan(0);
    expect(f.every((x) => x.severity !== 'high')).toBe(true);
  });
});
