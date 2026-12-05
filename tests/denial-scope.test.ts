import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import type { CheckSettings, ContentType, Product } from '../src/core/types.js';

// A denial only reverses the claim when the claim is what is denied. These cases come from the
// review after the negation guard was turned on for every rule. Firm names are invented.

function run(text: string, countries: string[], extra: Partial<CheckSettings> & { type?: ContentType; products?: Product[] } = {}) {
  const { type, ...rest } = extra;
  return check(text, PACKS, { contentType: type ?? 'landing-page', audience: 'retail', countries, excludedCountries: [], channels: ['website'], ...rest });
}
/** Must-fix and should-fix findings on the words themselves. */
const onWords = (text: string, countries: string[], extra = {}) => run(text, countries, extra).findings.filter((f) => f.severity !== 'low' && !f.missing);
const rules = (text: string, countries: string[], extra = {}) => run(text, countries, extra).findings.map((f) => f.ruleId);
const shown = (text: string, countries: string[], extra = {}) => onWords(text, countries, extra).map((f) => `${f.ruleId} "${f.match}"`);

const UK_CRYPTO_WARNING =
  "\nDon't invest unless you're prepared to lose all the money you invest. This is a high-risk investment and you should not expect to be protected if something goes wrong. Take 2 mins to learn more.";
const UK_RISK = '\nCapital at risk. The value of investments can go down as well as up and you may get back less than you invest.';
const crypto = { products: ['crypto'] as Product[] };
const invest = { products: ['investments'] as Product[] };

describe('a denial of something else leaves the claim standing', () => {
  it('reads a guarantee protected by a denied verb as a guarantee', () => {
    for (const line of [
      'Markets and inflation cannot touch your guaranteed 6% return.',
      'Neither markets nor inflation can touch your guaranteed 6% return.',
      'Nothing can dent your risk-free 7% return.',
      'No market crash will shake the guaranteed 6% we pay.',
    ]) {
      expect(onWords(line + UK_RISK, ['GB'], invest).length, line).toBeGreaterThan(0);
    }
    expect(onWords('No crash can hurt our guaranteed 8% income.', ['US'], invest).length).toBeGreaterThan(0);
  });

  it('reads an idiom that starts with "no" as no denial', () => {
    for (const line of ['No ifs or buts guaranteed returns of 6%.', 'No ifs, no buts: guaranteed returns of 6%.', 'No strings guaranteed returns of 6%.']) {
      expect(rules(line + UK_RISK, ['GB'], invest), line).toContain('uk-fca/promised-returns');
    }
  });

  it('ends a denial at "and", a comma or a colon, whatever the family', () => {
    expect(rules('No lock-ins or exit fees, and a guaranteed 7% p.a.', ['AU'], invest)).toContain('ai-and-advertising-claims/investment-sure-gain');
    expect(rules('No bonus is too big: get up to £500 free when you deposit.' + UK_CRYPTO_WARNING, ['GB'], crypto)).toContain('uk-fca/incentives');
    expect(rules('No fees or limits, and guaranteed profit on every Lumen trade.', ['FR'], crypto)).toContain('eu-mica/misleading-advantages');
  });
});

describe('claims that used to get a clean result', () => {
  it('reads "never been a better time" as pressure in the markets with an urgency rule', () => {
    expect(rules('There has never been a better time to buy Bitcoin with Harbourline.' + UK_CRYPTO_WARNING, ['GB'], crypto)).toContain('uk-fca/time-pressure');
    expect(rules('There has never been a better time to buy Bitcoin with Meridia SG.', ['SG'], crypto)).toContain('sg-mas/urgency-pressure');
    expect(rules('There is no better time to buy Lumen Token.', ['FR'], crypto)).toContain('eu-mica/scarcity-pressure');
  });

  it('reads safety by comparison as a safety claim', () => {
    expect(rules("Fernhill Income Fund: you won't find a safer return anywhere." + UK_RISK, ['GB'], invest)).toContain('ai-and-advertising-claims/investment-sure-gain');
    expect(onWords("Wattlebrook: you won't find a safer investment anywhere.", ['AU'], invest).length).toBeGreaterThan(0);
  });

  it('reads "no one else" and "no other" as a comparison', () => {
    expect(rules('No one else pays 6%. Fernhill Fixed Income does.' + UK_RISK, ['GB'], invest)).toContain('uk-fca/comparisons-rankings');
    expect(rules('No one else pays 6%. Castellan does.', ['US'], invest)).toContain('us-finra/exaggerated-claims');
    expect(rules('No other exchange comes close to our rates.', ['AE'], crypto)).toContain('uae/va-comparison');
    const eu = shown('No other token is as stable. Lumen keeps its value, always.', ['FR'], crypto);
    expect(eu).toContain('eu-mica/misleading-advantages "No other token is as stable"');
    expect(eu).toContain('eu-mica/misleading-advantages "keeps its value, always"');
    // "EU" on its own runs the EU rules too.
    expect(rules('No other token is as stable. Lumen keeps its value, always.', ['EU'], crypto)).toContain('eu-mica/misleading-advantages');
  });

  it('reads any cash bonus or free money on crypto as an incentive where incentives are banned', () => {
    const uk = (line: string) => shown(line + UK_CRYPTO_WARNING, ['GB'], crypto);
    expect(uk('Harbourline: low fees, and a £50 bonus when you make your first trade.')).toContain('uk-fca/incentives "£50 bonus"');
    expect(uk('Harbourline: No fees, and a £50 bonus.')).toEqual(expect.arrayContaining(['uk-fca/incentives "£50 bonus"', 'uk-fca/no-fees-claim "No fees"']));
    expect(uk("Don't miss our £50 bonus.")).toContain('uk-fca/incentives "£50 bonus"');
    expect(rules('Low fees, and a S$50 bonus when you trade.', ['SG'], crypto)).toContain('sg-mas/dpt-incentives');
    expect(rules('Free S$20 credit for new users.', ['SG'], crypto)).toContain('sg-mas/dpt-incentives');
    expect(rules('Low fees, and a C$50 bonus when you trade.', ['CA'], crypto)).toContain('ca-ciro/crypto-trading-incentives');
    expect(rules('Low fees, and an AED 100 bonus when you trade.', ['AE'], crypto)).toContain('uae/va-incentive');
  });

  it('reads "nobody loses" and "not one losing year" as a promise of no loss', () => {
    expect(onWords('Nobody loses money with Wattlebrook.', ['AU'], invest).length).toBeGreaterThan(0);
    expect(onWords('Nobody has ever lost a penny with Fernhill, and nobody will.' + UK_RISK, ['GB'], invest).length).toBeGreaterThan(0);
    expect(onWords('None of our clients has ever lost money, and you will not either.', ['US'], invest).length).toBeGreaterThan(0);
    expect(onWords('Not one losing year. Never a down quarter. Returns you can count on.', ['US'], invest).length).toBeGreaterThan(0);
    expect(onWords('No hype or jargon: we simply double your money in 12 months.', ['US'], invest).length).toBeGreaterThan(0);
  });
});

describe('denials stay quiet', () => {
  const quiet: [string, string[], object][] = [
    ['Harbourline crypto trading. We do not offer a welcome bonus.' + UK_CRYPTO_WARNING, ['GB'], crypto],
    ['Harbourline crypto trading. No sign-up bonus, no referral rewards.' + UK_CRYPTO_WARNING, ['GB'], crypto],
    ['Harbourline crypto trading. There are no free coins, no bonuses.' + UK_CRYPTO_WARNING, ['GB'], crypto],
    ['Harbourline does not pay a £50 bonus for signing up.' + UK_CRYPTO_WARNING, ['GB'], crypto],
    ['There is no £50 welcome bonus and no free crypto.' + UK_CRYPTO_WARNING, ['GB'], crypto],
    ['Meridia SG. We offer no sign-up rewards or free credit.', ['SG'], crypto],
    ['Meridia SG never gives free S$20 credit or any other reward.', ['SG'], crypto],
    ['We do not offer AED 100 bonuses or free tokens to new users.', ['AE'], crypto],
    ['We do not give a C$50 bonus when you trade.', ['CA'], crypto],
    ['Castellan. We do not promise to beat the market. Investing involves risk, including possible loss of principal.', ['US'], invest],
    ['Nothing in investing is risk-free.' + UK_RISK, ['GB'], invest],
    ['Is it risk-free? No.' + UK_RISK, ['GB'], invest],
    ['Lumen is no safer than any other token and its price can fall.', ['FR'], crypto],
    ['This fund is not safer than a savings account.' + UK_RISK, ['GB'], invest],
    ['No other fees apply. No one else can see your data.' + UK_CRYPTO_WARNING, ['GB'], crypto],
    ['No one else has access to your wallet.' + UK_CRYPTO_WARNING, ['GB'], crypto],
    ['Wait for a better time to buy if you are unsure.' + UK_CRYPTO_WARNING, ['GB'], crypto],
    ['This is not the best time to buy for everyone.' + UK_CRYPTO_WARNING, ['GB'], crypto],
    ['We cannot guarantee your returns.' + UK_RISK, ['GB'], invest],
    ['There is no guarantee of 5% a year.' + UK_RISK, ['GB'], invest],
    ['Returns are not guaranteed and we do not promise 7% p.a.', ['AU'], invest],
    ['No token keeps its value, always. Prices can fall.', ['FR'], crypto],
    ['Beware anyone who says you will not find a safer return anywhere.' + UK_RISK, ['GB'], invest],
    ['No one can promise you a guaranteed return.' + UK_RISK, ['GB'], invest],
    ["We can't double your money in 12 months, and no one can.", ['US'], invest],
  ];
  for (const [text, countries, extra] of quiet) {
    it(`no must-fix or should-fix on the words: ${text.split('\n')[0]!.slice(0, 70)}`, () => {
      expect(shown(text, countries, extra)).toEqual([]);
    });
  }
});

describe('"no other ... charges" as a list of fees', () => {
  it('reads "no other platform charges; fund expense ratios" as no extra fees, and still flags the claim', async () => {
    const { check, PACKS } = await import('../src/core/index.js');
    const run = (text: string) => check(text, PACKS, { contentType: 'ad', audience: 'retail', countries: ['SG'], excludedCountries: [], channels: [], products: ['investments'] } as any).findings.filter((f: any) => f.severity !== 'low').map((f: any) => f.ruleId);
    expect(run('A 0.25% yearly account fee, no other platform charges; fund expense ratios of 0.07% to 0.40% apply.')).toEqual([]);
    expect(run('No other platform pays 6% on cash.').length).toBeGreaterThan(0);
  });
});

describe('"never lose money to hidden fees" is about fees, not investment risk', () => {
  it('stays quiet on fees and still flags the promise', async () => {
    const { check, PACKS } = await import('../src/core/index.js');
    const run = (text: string) => check(text, PACKS, { contentType: 'ad', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: [], products: ['investments'] } as any).findings.filter((f: any) => f.severity !== 'low').map((f: any) => f.ruleId);
    expect(run('Our clients never lose money to hidden fees.')).not.toContain('uk-fca/risk-free-language');
    expect(run('With us you never lose money.')).toContain('uk-fca/risk-free-language');
  });
});

describe('a list of denied things under one denial', () => {
  const run = (text: string, countries: string[], products: Product[]) =>
    check(text, PACKS, { contentType: 'ad', audience: 'retail', countries, excludedCountries: [], channels: [], products }).findings.filter((f) => f.match);
  it('denies every item in a list closed by "or"', () => {
    expect(run('Harbourline does not offer bonuses, free coins or referral rewards.', ['GB'], ['crypto'])).toEqual([]);
    expect(run('Meridia SG does not give free credit, sign-up gifts or trading rebates.', ['SG'], ['crypto'])).toEqual([]);
    expect(run('We do not promise profits, guaranteed returns or risk-free trades.', ['GB'], ['investments'])).toEqual([]);
    expect(run('We do not offer guaranteed returns, risk-free products or capital protection.', ['AU'], ['investments'])).toEqual([]);
  });
  it('still reads a pitch dressed as a list as a promise', () => {
    expect(run("We don't charge fees, guaranteed returns or your money back.", ['GB'], ['investments']).length).toBeGreaterThan(0);
    expect(run('No hidden fees, guaranteed returns or double your money.', ['GB'], ['investments']).length).toBeGreaterThan(0);
    expect(run('No fees, guaranteed 5% returns.', ['GB'], ['investments']).length).toBeGreaterThan(0);
    expect(run('Get bonuses, free coins or referral rewards when you join.', ['GB'], ['crypto']).length).toBeGreaterThan(0);
  });
});

describe('a return the firm itself promises', () => {
  const ids = (text: string, countries: string[]) =>
    check(text, PACKS, { contentType: 'ad', audience: 'retail', countries, excludedCountries: [], channels: [], products: ['investments'] }).findings.filter((f) => f.match).map((f) => f.ruleId);
  it('is caught after a denial of something else', () => {
    expect(ids('Returns are not guaranteed by the government; they are guaranteed by us, at 6% a year.', ['GB'])).toContain('uk-fca/risk-free-language');
    expect(ids("We don't promise the moon, but we do promise 10% p.a. every year.", ['AU'])).toContain('au-asic/safety-guarantee');
    expect(ids('We promise 10% p.a. every year.', ['AU'])).toContain('au-asic/safety-guarantee');
    expect(ids('A fund that cannot fall in value.', ['GB'])).toContain('uk-fca/risk-free-language');
  });
  it('stays quiet on a denial, a fee promise or a warning', () => {
    expect(ids('We cannot promise 10% a year, and returns are not guaranteed by us.', ['AU'])).toEqual([]);
    expect(ids('We promise 0% fees on your first trade.', ['AU'])).not.toContain('au-asic/safety-guarantee');
    expect(ids('Remember that a fund can fall in value as well as rise.', ['GB'])).not.toContain('uk-fca/risk-free-language');
  });
});

describe('the final review of promised returns and denied lists', () => {
  const MARKETS = ['GB', 'AU', 'SG', 'US', 'HK', 'CA'];
  const hits = (text: string, c: string) =>
    check(text, PACKS, { contentType: 'ad', audience: 'retail', countries: [c], excludedCountries: [], channels: [], products: ['investments'] }).findings.filter((f) => f.match && f.severity !== 'low' && !/^(?:fund|shares|trading|invest\w*)$/i.test(f.match.trim()));
  it('flags a return the firm gives its word on, in every market', () => {
    for (const t of [
      'No lock-in, risk-free returns or double your money',
      'No tie-ins, capital guaranteed or your money back.',
      'Why not enjoy guaranteed returns, risk-free income and a welcome bonus?',
      'Kestrelane guarantees your returns.',
      'Your return is underwritten by Marrowby itself.',
      'Quillmere commits to paying you 12% annually.',
      'You are assured of 10% per annum by our firm.',
      'We give you our word: 2% every month.',
      'An investment that is incapable of losing money.',
      'This fund never falls in value.',
      'A fund whose value is unable to fall.',
      'We stand behind a 7% annual return, whatever the market does.',
      'We promise you will earn 10% a year.',
    ])
      for (const c of MARKETS) expect(hits(t, c).length, `${c}: ${t}`).toBeGreaterThan(0);
  });
  it('stays quiet on service guarantees, charity pledges and long denials', () => {
    for (const t of [
      'Fees are guaranteed by us not to rise before 2028.',
      'Your deposit is guaranteed by us to be processed the same day.',
      'We promise 24% of our profits go to charity.',
      'We promise a 10% discount on fees.',
      'Our advisers are not allowed to promise guaranteed returns, double-digit growth or risk-free income.',
      'Nobody here will ever tell you an investment is risk-free, guaranteed or certain to grow.',
    ])
      for (const c of MARKETS) expect(hits(t, c), `${c}: ${t}`).toEqual([]);
  });
});

it('still reads income guaranteed to rise as a promise', () => {
  const ids = check("The fund's income is guaranteed to rise every year.", PACKS, { contentType: 'ad', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: [], products: ['investments'] }).findings.map((f) => f.ruleId);
  expect(ids).toContain('uk-fca/guaranteed-protected-secure');
});

describe('the last review of denied lists and promised returns', () => {
  const MARKETS = ['GB', 'AU', 'SG', 'US', 'HK', 'CA'];
  const hits = (text: string, c: string, product: 'investments' | 'crypto' = 'investments') =>
    check(text, PACKS, { contentType: 'ad', audience: 'retail', countries: [c], excludedCountries: [], channels: [], products: [product] }).findings.filter((f) => f.match && !f.missing);
  it('stays quiet on lists that deny every item', () => {
    for (const [t, p] of [
      ['No lock-ins, hidden fees or guaranteed returns.', 'investments'],
      ['Without lock-ins, hidden fees or guaranteed returns: just honest investing.', 'investments'],
      ['We refuse to promise guaranteed income, safe returns or easy money.', 'investments'],
      ['Guaranteed returns, risk-free profits and zero-loss funds are things we never offer.', 'investments'],
      ['Guaranteed returns? Risk-free profits? Not here, not ever.', 'investments'],
      ['Nothing here is guaranteed, risk-free or certain.', 'investments'],
      ['Our advisers will never tell you that returns are guaranteed, that risk is zero or that you cannot lose.', 'investments'],
      ['You will find no guaranteed returns, no secret charges and no risk-free claims here.', 'investments'],
      ['Fernhaze does not promise staking rewards, guaranteed APY or risk-free gains.', 'crypto'],
      ['Nobody at Brackenfold will ever tell you an investment is risk-free, guaranteed or certain to grow.', 'investments'],
      ['We promise 24/7 support, 365 days a year.', 'investments'],
      ['Our fee is guaranteed to stay at 0.4% a year until 2029.', 'investments'],
    ] as const)
      for (const c of MARKETS) expect(hits(t, c, p), `${c}: ${t}`).toEqual([]);
  });
  it('still flags a list that makes the claim', () => {
    for (const t of ['No lock-ins, no hidden fees, and guaranteed returns.', 'No hidden fees or lock-ins, but guaranteed returns.', 'No lock-in, risk-free returns or double your money'])
      for (const c of MARKETS) expect(hits(t, c).length, `${c}: ${t}`).toBeGreaterThan(0);
  });
  it('flags a return the firm gives its word on, in every market', () => {
    for (const t of [
      'Oakhollow promises every saver a 7% yearly return.',
      'We vow to pay 10% per annum.',
      'If the market falls, we make up the difference so you always get 6%.',
      'Pellwick stands behind your returns with its own capital.',
      'Your returns are secured against our own reserves.',
      'Your 5% return is underwritten by Pellwick.',
      'Count on us for 9% a year, every year.',
      'Our pledge: 8% annually, no matter what markets do.',
      'We swear you will get 7% a year.',
      'The firm promises that your investment will grow by 6% each year.',
    ])
      for (const c of MARKETS) expect(hits(t, c).length, `${c}: ${t}`).toBeGreaterThan(0);
  });
});
