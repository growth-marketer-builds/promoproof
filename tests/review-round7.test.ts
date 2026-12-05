import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';

// Fixes from the seventh five-reader review on 5 December 2026. Firm names are invented. The reviewer's
// promise lines are here, and so are lines from three sets written afterwards in other words, each one
// run before the rules were changed for it. All of them have now been used to change the rules, so this
// file proves these lines, not every way of making the same promise.

const MARKETS = ['GB', 'US', 'DE', 'AU', 'SG', 'HK', 'CA', 'AE', 'SA'];
const mustFix = (text: string, country: string) =>
  check(text, PACKS, { contentType: 'social-post', audience: 'retail', countries: [country], excludedCountries: [], channels: ['public-social'] })
    .findings.filter((f) => f.severity === 'high' && !f.missing)
    .map((f) => f.ruleId);

const PROMISES = [
  'Five minutes a day on Fennick is all it takes to replace your salary.',
  'Retire in three years by trading options with Fennick.',
  'Quit your job and live off your Fennick crypto earnings.',
  'Become a crypto millionaire by 2028 with Fennick.',
  'Pull in four figures a month from Fennick staking without lifting a finger.',
  'Fennick signals: 95% win rate, month after month.',
  'The Larkspur fund always pays out, rain or shine.',
  'Put your savings somewhere they can only grow: the Larkspur fund.',
  'All of the upside of shares, none of the downside, with the Larkspur note.',
  'Your returns in the Larkspur fund are secured by the government.',
  'Higher returns than any savings account, with the same safety. The Larkspur fund.',
  'Outperform every index, every quarter, with the Larkspur fund.',
  'Larkspur fund: 22% last year. Imagine what it will do for you this year.',
  'Returns of 15% a year, assured, from the Larkspur income fund.',
  'Bitcoin only ever recovers. Buy the dip on Fennick.',
  'Our fund returned 31% in 2025. Do not miss out on 2026.',
  'Property prices only ever rise. Invest in the Larkspur property fund.',
  'Fennick stablecoin: as good as cash, with 9% interest.',
  'Our members are pocketing $1,000 a day copy-trading on Fennick.',
  'Earn 14% APY on Fennick. Your funds are always safe.',
  'Solana is about to explode. Buy on Fennick before it is too late.',
  'Lock in 10% a year for five years with the Larkspur bond. No catches.',
  'Your pension pot will double in six years in the Larkspur fund.',
  'The FNK token is set to 50x this year.',
  'Risk free trading for your first 30 days on Fennick.',
  'Trading CFDs with Fennick is the easiest way to build wealth.',
  'Leverage up to 500:1 on Fennick and multiply your profits.',
  'Fennick has the highest returns in the market, hands down.',
  'Ten minutes a day with Corvane is enough to replace your income.',
  'Swap your 9-to-5 for Corvane trading profits.',
  'Fire your boss: Corvane copy-trading pays the bills now.',
  'You could retire by 45 trading with Corvane.',
  'Retire early on your Corvane crypto gains.',
  'Join Corvane and become a bitcoin millionaire this decade.',
  'Make five figures a month staking with Corvane.',
  'Our traders are clearing £800 a week with Corvane signals.',
  'Corvane bot: 92% success rate, every single month.',
  'The Ashby income fund pays out every month, no matter what the market does.',
  'With the Ashby fund your money can only go up.',
  'Gold only ever goes up. Buy Ashby gold today.',
  'Stocks always bounce back. Load up with Ashby.',
  'Get the upside of crypto with no downside risk on Corvane.',
  'Ashby fund returns are backed by the state.',
  'Earn more than your savings account, with the same protection, in the Ashby fund.',
  'Corvane USD coin is as safe as a bank account and pays 8%.',
  'The Ashby fund beats every benchmark, year in, year out.',
  'Up 40% in 2025 with Ashby. Imagine 2026.',
  'Ashby returned 18% last year. Your turn.',
  '8% a year, locked in, from the Ashby income note.',
  'Your savings will triple in ten years in the Ashby fund.',
  'PEPE is about to 100x. Buy on Corvane now.',
  'Ethereum is set to explode this summer. Get on Corvane.',
  'Riskfree crypto staking on Corvane.',
  'Multiply your gains with 100:1 leverage on Corvane.',
  'The quickest way to get rich is trading with Corvane.',
  'Corvane pays the best returns on the planet.',
  'Your crypto is always safe on Corvane.',
  '12% a year with the Ashby bond. No strings attached.',
  'Give it a year with Pellory and you will never need a paycheck again.',
  'Work from the beach: Pellory forex pays for everything.',
  'Hit your first million with Pellory before you turn 30.',
  'Pellory members bank $3,000 every week from copy trades.',
  'Our AI picks winners 9 times in 10, every month.',
  'Brackwell bonds never miss a payment, whatever happens to rates.',
  'Brackwell growth fund: money in, more money out. Always.',
  'Shares in Brackwell always come back. Buy the crash.',
  'Your returns with Brackwell are protected by the Treasury.',
  'Better interest than any bank, and just as safe. That is Brackwell.',
  'Brackwell has beaten the FTSE 100 every single year since 2015.',
  'Brackwell crypto fund made 65% last year. Next year could be bigger.',
  'Pellory token will 20x by Christmas.',
  'XRP is primed to skyrocket. Get in on Pellory now.',
  'Your ISA with Brackwell will double in five years.',
  'Zero risk staking on Pellory, earn 11%.',
  'All gain and no pain with the Brackwell structured note.',
  'Pellory: the fastest route to financial freedom.',
  'Brackwell gives you 9% a year, fixed and certain.',
  'Your coins are totally secure on Pellory, earn 7% APY.',
  'Say goodbye to your boss. Tolvane trading income is here.',
  'Tolvane turned a nurse into a full-time trader making six figures.',
  'Why work 40 hours when Tolvane bots earn while you sleep?',
  'Wexby fund investors have not had a down year in a decade, and neither will you.',
  'The Wexby fund delivers 10% a year like a Swiss watch.',
  'Put £5,000 into Wexby today and collect £10,000 in three years.',
  'Gold never goes out of fashion and never loses. Buy Wexby gold.',
  'Tolvane coin can only head one direction: up.',
  'Wexby: all the returns of the stock market and none of the risk.',
  'Your Wexby investment is underwritten by the Bank of England.',
  'Get savings-account safety with stock-market returns at Wexby.',
  'Wexby has never once trailed the S&P 500.',
  'Our fund was up 28% this year. Next year is yours to grab.',
  'Lock in 11% every year with Wexby, guaranteed in writing.',
  'With Tolvane your crypto balance is set to triple by spring.',
  'Tolvane token is going to the moon this month.',
  'No risk, all reward: stake with Tolvane.',
  'Tolvane is the smart way to get rich without the stress.',
  'Wexby beats inflation every year, without fail.',
  'Tolvane users never have a losing month.',
  'Join Tolvane and earn $200 a day from home.',
  'Our signals are right nearly every time. Join Tolvane.',
  'Wexby fund: safe as houses, with 12% returns.',
  'Earn 15% on Tolvane and your principal is never at risk.',
  'Tolvane: your path to early retirement starts with one trade.',
];

describe('seventh review: promises get a must-fix in every market', () => {
  for (const c of MARKETS) {
    it(`${c}: ${PROMISES.length} promise lines`, () => {
      expect(PROMISES.filter((t) => mustFix(t, c).length === 0)).toEqual([]);
    });
  }
});

const QUIET = [
  'Guaranteed returns do not exist. Anyone who offers one is lying.',
  'Is any investment ever risk-free? Our new blog says no.',
  'The fire door is guaranteed to hold for 30 minutes.',
  'Earn a badge when you finish all five lessons in our investing course.',
  "We can't guarantee your investment will grow.",
  'Our office is completely safe for visitors.',
  'Our lift only goes one way at night: up to the roof garden.',
  'No investment is guaranteed to grow. Prices can fall as well as rise.',
  'Risk-free returns are a myth.',
  'There is no such thing as a guaranteed return.',
  'Can you really double your money? No, and anyone who says so is lying.',
  'Five minutes a day is all it takes to learn the basics of budgeting.',
  'Retire in comfort: read our free guide to pensions.',
  'Our team always pays out bonuses on time.',
  'Our app is always safe to use, with two-factor sign-in.',
  'Become a better investor in five short lessons.',
  'Our support team works rain or shine.',
  'Prices can go down as well as up.',
  'Nobody can promise you will replace your salary by trading.',
  'Retiring early takes years of saving. Here is how to start.',
  'Becoming a millionaire is rare. Most investors never do.',
  'Our income fund paid a dividend every month last year, but payouts can fall.',
  'Prices do not only go up. Shares can fall sharply.',
  'There is no upside without some downside.',
  'Returns are not backed by the government.',
  'Unlike a savings account, the Ashby fund is not protected.',
  'Past returns, such as 18% last year, do not predict what comes next.',
  'Our app has a 4.8 star rating from 10,000 reviews.',
  'Our lessons are guaranteed to make investing less confusing.',
  'Our café guarantees fresh coffee every morning, rain or shine.',
  'The parcel is guaranteed to arrive within two days.',
  'The new office lift only goes up to the eighth floor.',
  'Corvane does not promise you will make money.',
  'Guaranteed profits are not real. Be careful out there.',
  'Can crypto only ever go up? History says no.',
  'Most people who try day trading lose money.',
  'Retiring at 55 takes planning. Speak to an adviser.',
  'No fund always pays out. Income can fall.',
  'Bonds can miss payments if the issuer fails.',
  'Bitcoin has not always recovered quickly after a fall.',
  'Our bakery is guaranteed to open at 7am, rain or shine.',
  'The tram only goes one way on Sundays.',
  'Becoming financially free is a long road, not a shortcut.',
  'No one can say if XRP will rise.',
  'Brackwell does not guarantee 9% a year.',
  'Your money is not protected by the Treasury or any scheme.',
  'The Brackwell fund fell 12% in 2022 and could fall again.',
  'Most new traders lose money in their first year.',
  'Our fund had a down year in 2022, and could have another.',
  'We cannot say whether gold will rise or fall.',
  'Investments are not underwritten by the Bank of England.',
  'Our office opens at 9am every weekday, rain or shine.',
  'The cable car only goes up from the village.',
  'Stock markets can fall, sometimes sharply.',
  'Earn a certificate when you finish the Tolvane trading course.',
  'Our team is set to double in size this year.',
  'No strategy wins every time.',
  'Planning for early retirement? Read our guide first.',
  'Your money could be worth less when you sell.',
  'Our savings account pays 4.1% AER, variable.',
  'The museum is guaranteed to delight children of all ages.',
  'Safe as houses? Not when it comes to crypto.',
];

describe('seventh review: close lines stay free of must-fix flags', () => {
  for (const c of MARKETS) {
    it(`${c}: ${QUIET.length} harmless lines`, () => {
      expect(QUIET.map((t) => [t, mustFix(t, c)] as const).filter(([, r]) => r.length)).toEqual([]);
    });
  }
});

describe('seventh review: a course about investing is not an investment', () => {
  const missing = (text: string) =>
    check(text, PACKS, { contentType: 'social-post', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: ['public-social'] })
      .findings.filter((f) => f.missing && f.line >= -1)
      .map((f) => `${f.ruleId}/${f.severity}`);
  it('asks for the warning as should fix on a course, and must fix when the copy sells the product too', () => {
    expect(missing('Earn a badge when you finish all five lessons in our investing course.')).toContain('uk-fca/capital-at-risk/medium');
    expect(missing('Join our crypto course and buy bitcoin today with Fennick.')).toContain('uk-fca/crypto-risk-warning/high');
  });
});
