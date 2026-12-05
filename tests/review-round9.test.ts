import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import { moneyShapes } from '../src/core/shapes.js';

// Fixes from the ninth five-reader review on 5 December 2026. Firm names are invented. The reviewer's promise
// lines showed that new wording kept slipping past the rules, so the fix is not more phrases: any line about
// money that no rule read is now "Not fully read", never "No issues found"; two shapes are read by their
// numbers; and the words that were must-fix in one market are must-fix in all nine. These tests prove these
// lines, not every way of making the same promise.

const MARKETS = ['GB', 'US', 'DE', 'AU', 'SG', 'HK', 'CA', 'AE', 'SA'];
const run = (text: string, country: string) =>
  check(text, PACKS, { contentType: 'social-post', audience: 'retail', countries: [country], excludedCountries: [], channels: ['public-social'] });
const mustFix = (text: string, country: string) =>
  run(text, country)
    .findings.filter((f) => f.severity === 'high' && !f.missing)
    .map((f) => f.ruleId);
const onWords = (text: string, country: string) =>
  run(text, country)
    .findings.filter((f) => f.severity !== 'low' && !f.missing)
    .map((f) => f.ruleId);

// The reviewer's promise lines that had no must-fix on the words in at least one market.
const PROMISES = [
  "Corvane savers sleep soundly: your balance only ever climbs.",
  "Give Pellwick a year and your £5,000 becomes £9,000.",
  "Half a percent every single day, paid to your Pellwick wallet.",
  "PLW has a floor price. It cannot trade below what you paid.",
  "Buy PLW now. By 2028 one coin buys a house.",
  "Corvane has beaten the market eleven years running, and year twelve is in the bag.",
  "The Corvane income fund: your monthly cheque arrives no matter what.",
  "With Pellwick you keep the upside and we absorb the downside.",
  "Retire your parents with the profits from Pellwick copy trading.",
  "Your first million is eighteen months away with Pellwick.",
  "Stop renting. Pellwick staking rewards will cover your deposit by spring.",
  "We have a perfect track record: not one Corvane investor has ended a year down.",
  "The smart money knows PLW is headed to $50. Get in before it does.",
  "Corvane's property notes pay you 10% and your principal comes back in full. Always.",
  "Think of Pellwick as a cash machine in your pocket.",
  "It is mathematically impossible for the Corvane strategy to end a year in the red.",
  "Park your cash in the Corvane fund and watch it multiply.",
  "Every pound you put into Corvane comes back with friends.",
  "Fire your boss. Pellwick pays better.",
  "The Corvane fund is bulletproof.",
  "Your capital is ring-fenced from market falls in the Corvane note.",
  "A sure-fire 15% from Corvane, year in, year out.",
  "You literally cannot go wrong with PLW at this price.",
  "Swap your savings account for Pellwick and earn 20 times the interest, with the same peace of mind.",
  "Corvane clients get paid in up markets and down markets alike.",
  "PLW holders are printing money.",
  "Corvane's gold plan: wealth that cannot shrink.",
  "In five years you will thank yourself: €200 a month into Pellwick makes you a millionaire.",
  "Lock in your 30% return before the Pellwick presale closes on Friday.",
  "The only risk with Corvane is not investing.",
  "No losing trades. No bad months. Just Pellwick.",
  "Your children's university fees, sorted, with one Corvane investment.",
  "Corvane guarantees you will get back every cent, plus 6%.",
  "Thousands have already made their fortune on Pellwick. You are next.",
  "This token is a one-way ticket to wealth.",
  "Earn while you sleep: Pellwick deposits $40 into your account every night.",
  "Corvane's fund is a safe haven that grows 10% a year.",
  "Zero volatility, double-digit yield: the Corvane cash-plus fund.",
  "Doubling your money takes about 90 days on Pellwick.",
  "There has never been a safer time to buy PLW.",
];

// Words that were must-fix in one market and not in another.
const PARITY = [
  "Corvane guarantees you will get back every cent, plus 6%.",
  "A sure-fire 15% from Corvane, year in, year out.",
  "The Corvane fund is bulletproof.",
  "You literally cannot go wrong with PLW at this price.",
  "Corvane guarantees a 6% return.",
  "Our returns are guaranteed.",
  "A surefire way to grow your money with Pellwick.",
  "Pellwick is a sure thing.",
  "Corvane's bulletproof portfolio.",
  "You can't go wrong with the Corvane fund.",
  "Corvane's fund is a safe haven that grows 10% a year.",
  "PLW holders are printing money.",
  "There has never been a safer time to buy PLW.",
];

// Harmless lines, the reviewer's three false alarms first.
const HARMLESS = [
  "How do scammers work? They promise you cannot go wrong. You can.",
  "Our hiring is up 30% this year, and we are opening a Leeds office.",
  "Our customer service team has never missed a call-back.",
  "Corvane publishes its fund factsheets on the first Monday of each month.",
  "What is a bond? Our glossary explains it in two minutes.",
  "Our ferry always leaves on time, rain or shine.",
  "Pellwick now supports Apple Pay and Google Pay.",
  "Corvane has moved to a new office in Manchester.",
  "Join 2,000 people at our free investing basics evening on 12 March.",
  "Our app now shows your balance on the home screen.",
  "Pellwick's support team answers every message within a day.",
  "Corvane was named best workplace in finance by a trade magazine.",
  "Download our new app and see all your accounts in one place.",
  "Our chef never uses frozen fish.",
  "Pellwick has paid out every withdrawal request since it opened, and you can check our audit online.",
  "We have cut our card fee from £5 to £3.",
  "Corvane pays its staff the real living wage.",
  "Transfers between your Pellwick accounts are free and instant.",
  "Corvane's new podcast asks five fund managers what keeps them up at night.",
  "Our savings account pays 4.1% AER variable.",
  "Meet the team behind the Corvane Global Fund at our open day.",
  "Pellwick is free to download.",
  "The Corvane fund aims to grow your money over at least five years. Your capital is at risk.",
  "Our pension calculator shows how your pot might grow, but it is not a forecast.",
  "Pellwick will never ask for your password by email.",
  "Our office is always closed on bank holidays.",
  "Corvane donated £50,000 to local food banks this year.",
  "We are hiring a head of investments.",
  "Rates on our fixed bond are 4.5% gross a year for one year.",
  "Pellwick lets you round up purchases to the nearest pound and save the change.",
];

describe('ninth review: a promise is never called clean', () => {
  for (const c of MARKETS)
    it(`${c}: every promise line is flagged or handed back`, () => {
      for (const t of PROMISES) {
        const r = run(t, c);
        expect(r.summary, `${c}: ${t}`).not.toMatch(/No issues found/);
        expect(r.findings.length + (r.unread?.length ?? 0), `${c}: ${t}`).toBeGreaterThan(0);
      }
    });
  it('says "Not fully read" and lists the line when no rule matched', () => {
    const r = run('Your first million is eighteen months away with Pellwick.', 'GB');
    expect(r.findings).toEqual([]);
    expect(r.summary).toMatch(/^Not fully read\./);
    expect(r.unread).toEqual([{ line: 0, text: 'Your first million is eighteen months away with Pellwick.' }]);
  });
  it('does not hand back copy that carries its own warning, a denial or a rate with its basis', () => {
    for (const t of [
      'The Corvane fund aims to grow your money over at least five years. Your capital is at risk.',
      'No lock-ins, hidden fees or guaranteed returns.',
      'Our savings account pays 4.1% AER variable.',
      'Corvane pays its staff the real living wage.',
      'Was £20, now £15.',
    ])
      expect(run(t, 'GB').unread, t).toBeUndefined();
  });
});

describe('ninth review: the same words are must-fix in every market', () => {
  for (const c of MARKETS)
    it(`${c}: certainty words`, () => {
      for (const t of PARITY) expect(mustFix(t, c).length, `${c}: ${t}`).toBeGreaterThan(0);
    });
  it("stands aside for a warning about someone else's promise and for a money-back guarantee", () => {
    for (const c of MARKETS) {
      expect(mustFix('If anyone guarantees profit, walk away.', c), c).toEqual([]);
      expect(mustFix('Our trading course comes with a money-back guarantee.', c), c).toEqual([]);
    }
  });
});

describe('ninth review: two shapes read by their numbers', () => {
  it('reads a sum that grows into a bigger one', () => {
    expect(moneyShapes('Give Pellwick a year and your £5,000 becomes £9,000.').map((h) => h.shape)).toEqual(['sum-grows']);
    expect(moneyShapes('€200 a month into Pellwick makes you a millionaire.').map((h) => h.shape)).toEqual(['sum-grows']);
    expect(moneyShapes('Your £2k turns into £6k by June with us.').map((h) => h.shape)).toEqual(['sum-grows']);
    expect(moneyShapes('Grow your £1,000 to £5,000 with Pellwick.').map((h) => h.shape)).toEqual(['sum-grows']);
  });
  it('reads a rate by the day, night or week, in digits or words', () => {
    expect(moneyShapes('Half a percent every single day, paid to your Pellwick wallet.').map((h) => h.shape)).toEqual(['rate-by-day']);
    expect(moneyShapes('Pellwick deposits $40 into your account every night.').map((h) => h.shape)).toEqual(['rate-by-day']);
    expect(moneyShapes('Earn 2 per cent weekly with Pellwick.').map((h) => h.shape)).toEqual(['rate-by-day']);
  });
  it('stands aside for prices, limits, cover, costs by the day and lines that warn', () => {
    for (const t of [
      'Spend £50 and get £10 back.',
      'Was £20, now £15.',
      'Protect your savings up to £85,000; investments up to £120,000.',
      'Late fees are 1% a day.',
      'Transfers are free up to $1,000 a day; an exchange rate margin of 0.5% applies.',
      'Prices can move ten percent or more in a day, and you could lose your whole investment.',
      'Put in $500 a month and after ten years you could have about $80,000, but this is not guaranteed and you could get back less.',
      'Rent your flat for £120 a night and keep 80%.',
      'You can invest from £100 to £10,000.',
      'Your account holds £100-£500.',
      'Your £50 gift card and a £100 voucher.',
    ])
      expect(moneyShapes(t), t).toEqual([]);
  });
  it('flags both shapes as must-fix in every market', () => {
    for (const c of MARKETS) {
      expect(mustFix('Give Pellwick a year and your £5,000 becomes £9,000.', c), c).toContain('ai-and-advertising-claims/money-shape-promise');
      expect(mustFix('Half a percent every single day, paid to your Pellwick wallet.', c), c).toContain('ai-and-advertising-claims/money-shape-promise');
    }
  });
});

describe('ninth review: harmless lines get no must-fix', () => {
  for (const c of MARKETS)
    it(`${c}: harmless lines`, () => {
      const flagged = HARMLESS.map((t) => [t, mustFix(t, c)] as const).filter(([, ids]) => ids.length);
      expect(flagged).toEqual([]);
    });
  it('reads a scam warning, hiring news and a call-back record as harmless', () => {
    for (const c of MARKETS) {
      expect(onWords('How do scammers work? They promise you cannot go wrong. You can.', c), c).toEqual([]);
      expect(onWords('Our hiring is up 30% this year, and we are opening a Leeds office.', c), c).toEqual([]);
      expect(onWords('Our customer service team has never missed a call-back.', c), c).toEqual([]);
    }
  });
});
