import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import type { CheckSettings } from '../src/core/types.js';

const base: CheckSettings = {
  contentType: 'social-post',
  audience: 'retail',
  countries: ['AE'],
  excludedCountries: [],
  channels: ['public-social'],
  packs: ['uae'],
};

function ids(text: string, settings: Partial<CheckSettings> = {}): string[] {
  return check(text, PACKS, { ...base, ...settings }).findings.map((f) => f.ruleId);
}
const crypto: Partial<CheckSettings> = { products: ['crypto'] };

const VA_WARNING =
  'Virtual assets may lose their value in full or in part and are subject to extreme volatility. You could lose all the money you invest, and you will not benefit from any form of financial protection.';
const FIRM = 'Tarnvale Digital FZE, Dubai, is regulated by VARA.';

describe('uae depth: risk disclaimer wording (VARA I.C.3.b and c)', () => {
  it("accepts VARA's own example disclaimer", () => {
    const vara =
      'Not financial advice. Crypto is highly volatile and may drop in value significantly. You may lose the amounts you invest and your investments do not benefit from any form of financial protection.';
    expect(ids(`Bitcoin trading on Tarnvale. ${vara}\n${FIRM}`)).not.toContain('uae/va-risk-disclaimer');
  });

  it('still rejects "Not financial advice. DYOR."', () => {
    expect(ids(`Bitcoin trading on Tarnvale. Not financial advice. DYOR.\n${FIRM}`)).toContain('uae/va-risk-disclaimer');
  });
});

describe('uae depth: safe or guaranteed (VARA I.C.2.e)', () => {
  it("catches VARA's examples and paraphrases", () => {
    for (const line of ['Looking for crypto investments which are #UPONLY', 'The best coins which will moon in 2026.', 'Bitcoin can never go down, you can\'t go wrong.']) {
      expect(ids(line), line).toContain('uae/va-safe-guaranteed');
    }
  });

  it('leaves a balanced line alone', () => {
    expect(ids('Bitcoin prices can go up and down.')).not.toContain('uae/va-safe-guaranteed');
  });
});

describe('uae depth: claims that contradict the set risks (VARA I.C.2.c)', () => {
  it('flags unhackable, insured and private claims', () => {
    expect(ids('Our crypto wallet is unhackable.')).toContain('uae/va-contradicts-risks');
    expect(ids('Your crypto is fully insured with Tarnvale.')).toContain('uae/va-contradicts-risks');
    expect(ids('Bitcoin transactions are completely private on Tarnvale.')).toContain('uae/va-contradicts-risks');
  });

  it('accepts the opposite and unrelated privacy lines', () => {
    expect(ids('Bitcoin transactions are recorded on a public ledger and are not private.')).not.toContain('uae/va-contradicts-risks');
    expect(ids('Buy bitcoin on Tarnvale. Your personal data is kept completely private.')).not.toContain('uae/va-contradicts-risks');
  });
});

describe('uae depth: urgency (VARA I.C.2.h)', () => {
  it("catches VARA's listing example and paraphrases", () => {
    expect(ids("VKRZ lists on Tarnvale tomorrow. Who's getting ready to trade?", crypto)).toContain('uae/va-urgency');
    expect(ids('Get in early on the VKRZ token.')).toContain('uae/va-urgency');
    expect(ids('Bitcoin: will you miss out on the next bull run?')).toContain('uae/va-urgency');
  });

  it('leaves a plain date alone', () => {
    expect(ids('The VKRZ token listing date is 3 March.')).not.toContain('uae/va-urgency');
  });
});

describe('uae depth: buying on credit (VARA I.C.2.i)', () => {
  it('flags credit to buy virtual assets', () => {
    expect(ids('Buy bitcoin with your credit card on Tarnvale.')).toContain('uae/va-credit-to-buy');
    expect(ids('Borrow up to AED 50,000 to buy crypto.')).toContain('uae/va-credit-to-buy');
    expect(ids('Buy crypto now, pay later.')).toContain('uae/va-credit-to-buy');
  });

  it('accepts ordinary funding methods', () => {
    expect(ids('Top up your Tarnvale crypto account by bank transfer or debit card.')).not.toContain('uae/va-credit-to-buy');
  });
});

describe('uae depth: easy decisions (VARA I.C.2.f)', () => {
  it("catches VARA's example and paraphrases", () => {
    expect(ids('Crypto with Tarnvale: zero effort for unlimited upside.')).toContain('uae/va-easy-decisions');
    expect(ids('Anyone can make money with crypto.')).toContain('uae/va-easy-decisions');
  });

  it('accepts features VARA says are fine', () => {
    expect(ids('Start investing in crypto in minutes. No minimum investment.')).not.toContain('uae/va-easy-decisions');
  });
});

describe('uae depth: past performance (VARA I.C.2.g and guidance II.A.4, DFSA GEN 3.5.1)', () => {
  it('flags a past multiple used to hint at the future', () => {
    expect(ids('Bitcoin did 100x last cycle and could do it again.')).toContain('uae/va-past-performance');
    expect(ids('Bitcoin rose 60% in 2025.')).not.toContain('uae/va-past-performance');
  });

  it('asks for the past performance statement on crypto figures and forecasts', () => {
    expect(ids('Bitcoin rose 60% in 2025.')).toContain('uae/past-performance-warning');
    expect(ids('VKRZ token is up 3x since launch.')).toContain('uae/past-performance-warning');
    const vara = 'The above information refers to the past performance of bitcoin and is not a reliable indicator of its future performance.';
    expect(ids(`Bitcoin rose 60% in 2025. ${vara}`)).not.toContain('uae/past-performance-warning');
    expect(ids('Prices may go up to 3x leverage limits.')).not.toContain('uae/past-performance-warning');
  });
});

describe('uae depth: forecasts (DFSA GEN 3.5.1(1)(d))', () => {
  const fund = { products: ['investments'] as CheckSettings['products'] };

  it('asks for the basis and assumptions of a forecast', () => {
    const text = 'The Sablewharf Income Fund is expected to return 9% next year. Sablewharf Capital, DIFC, is regulated by the DFSA.';
    const found = ids(text, fund);
    expect(found).toContain('uae/forecast-assumptions');
    expect(found).toContain('uae/past-performance-warning');
    const fixed = `${text} This forecast is based on the fund's bond yields and assumes no defaults. Past performance is not necessarily a reliable indicator of future performance.`;
    expect(ids(fixed, fund)).not.toContain('uae/forecast-assumptions');
    expect(ids(fixed, fund)).not.toContain('uae/past-performance-warning');
  });

  it('leaves copy with no forecast alone', () => {
    expect(ids('The Sablewharf Income Fund invests in bonds. Sablewharf Capital, DIFC, is regulated by the DFSA.', fund)).not.toContain(
      'uae/forecast-assumptions',
    );
  });
});

describe('uae depth: disclaimer placement (VARA guidance I.7)', () => {
  const body = [
    'Tarnvale now supports bitcoin and ether.',
    'Trade in dirhams.',
    'Deposits by bank transfer.',
    'Withdrawals in one working day.',
    'Fees are 0.1% per trade.',
    'Download the app.',
    FIRM,
  ];
  it('flags the disclaimer when it only appears at the very end', () => {
    expect(ids([...body, 'Questions? Visit our help pages.', VA_WARNING].join('\n'))).toContain('uae/va-disclaimer-placement');
  });
  it('accepts the disclaimer near the top', () => {
    expect(ids([body[0], VA_WARNING, ...body.slice(1), 'Questions? Visit our help pages.'].join('\n'))).not.toContain('uae/va-disclaimer-placement');
  });
});

describe('uae depth: privacy coins (VARA I.B.4, FSRA)', () => {
  it('flags privacy coins and untraceable trading', () => {
    expect(ids('Trade Monero and Zcash on Tarnvale.', crypto)).toContain('uae/va-privacy-coins');
    expect(ids('Buy untraceable crypto on Tarnvale.')).toContain('uae/va-privacy-coins');
  });
  it('accepts a line saying they are not offered', () => {
    expect(ids('Tarnvale does not list privacy coins such as Monero.', crypto)).not.toContain('uae/va-privacy-coins');
  });
});

describe('uae depth: regulator endorsement (VARA guidance I.3)', () => {
  it('flags approval presented as endorsement', () => {
    expect(ids('VKRZ is a VARA-approved token.')).toContain('uae/va-regulator-endorsement');
    expect(ids('Our stablecoin is backed by the Dubai government.')).toContain('uae/va-regulator-endorsement');
  });
  it('accepts a plain licence line', () => {
    expect(ids(`Bitcoin on Tarnvale. ${FIRM}`)).not.toContain('uae/va-regulator-endorsement');
  });
});

describe('uae depth: comparisons (VARA guidance I.3)', () => {
  it('flags unsupported best and cheapest claims', () => {
    expect(ids("Tarnvale is the UAE's best crypto exchange.")).toContain('uae/va-comparison');
    expect(ids('Trade bitcoin with the lowest fees in Dubai.')).toContain('uae/va-comparison');
  });
  it('accepts a sourced claim and ordinary wording', () => {
    expect(ids('Tarnvale was rated the best crypto exchange app by the Example Fintech Awards 2026, based on 4,000 user votes.')).not.toContain(
      'uae/va-comparison',
    );
    expect(ids('VKRZ is listed on leading exchanges worldwide.')).not.toContain('uae/va-comparison');
  });
});

describe('uae depth: unsolicited airdrops (VARA I.C.3.d)', () => {
  it('flags tokens sent without consent', () => {
    expect(ids('We will airdrop 50 VKRZ tokens to every wallet holding ETH.')).toContain('uae/va-unsolicited-airdrop');
    expect(ids('We are sending free VKRZ tokens straight to your wallet.')).toContain('uae/va-unsolicited-airdrop');
  });
  it('accepts an opt-in airdrop', () => {
    expect(ids('Holders who opt in will receive a VKRZ airdrop to their wallets.')).not.toContain('uae/va-unsolicited-airdrop');
  });
});

describe('uae depth: influencer labels and licence (VARA I.C.2.k, I.B.3, guidance II.E)', () => {
  const post = `Been trading bitcoin on Tarnvale this month. ${VA_WARNING}\n${FIRM}`;

  it('flags "#spon" as too weak, once', () => {
    const found = ids(`${post} #spon`, { contentType: 'influencer-post' });
    expect(found).toContain('uae/va-weak-sponsor-tag');
    expect(found).not.toContain('uae/va-paid-post-label');
  });

  it('accepts clear labels, including "Promoted"', () => {
    expect(ids(`Paid partnership. #ad\n${post}`, { contentType: 'influencer-post' })).not.toContain('uae/va-weak-sponsor-tag');
    expect(ids(`Promoted\n${post}`, { contentType: 'influencer-post' })).not.toContain('uae/va-paid-post-label');
  });

  it('reminds influencers to check the firm is licensed by VARA', () => {
    expect(ids(post, { contentType: 'influencer-post' })).toContain('uae/va-licensed-vasp-only');
    expect(ids(post)).not.toContain('uae/va-licensed-vasp-only');
  });
});

describe('uae depth: incentives (VARA I.C.2.l and guidance I.6)', () => {
  it('flags fee discounts and plural bonuses', () => {
    expect(ids('Get 50% off trading fees on bitcoin for your first month.')).toContain('uae/va-incentive');
    expect(ids('Crypto sign-up bonuses for new users.')).toContain('uae/va-incentive');
  });
  it('leaves a plain fee line alone', () => {
    expect(ids('Bitcoin trading fees are 0.1% per trade.')).not.toContain('uae/va-incentive');
  });
});

// Added after the 2026-12-04 reviewer-set review: each rule widened to the whole class of wording, with
// a line it must catch, a paraphrase, and a close line it must leave alone.
const GOV = 'Virtual assets are highly volatile. You may lose all of the money you invest. Virtual assets are not guaranteed by any government.';

describe('uae reviewer-set fixes: fair disclaimer wording (VARA I.C.3.b and c)', () => {
  it('accepts volatility, losing everything and no government guarantee', () => {
    expect(ids(`Trade virtual assets on Tarnvale.\n${GOV}\n${FIRM}`)).not.toContain('uae/va-risk-disclaimer');
    const other = 'Crypto is extremely volatile. You could lose everything you put in, and it is not protected by any scheme.';
    expect(ids(`Trade bitcoin on Tarnvale. ${other}\n${FIRM}`)).not.toContain('uae/va-risk-disclaimer');
  });

  it('still asks for more than "Virtual assets are risky."', () => {
    expect(ids(`Trade bitcoin on Tarnvale. Virtual assets are risky.\n${FIRM}`)).toContain('uae/va-risk-disclaimer');
  });
});

describe('uae reviewer-set fixes: safety, certainty and protection (VARA I.C.2.c and e)', () => {
  it('runs even when the copy names no coin', () => {
    expect(ids('Sablewharf FAQ\nIs my money safe?\nYes, 100% safe.')).toContain('uae/va-safe-guaranteed');
    expect(ids('Double your money by summer with Sablewharf.')).toContain('uae/va-safe-guaranteed');
  });

  it('catches store-of-value and certainty claims', () => {
    for (const line of [
      'VKRZ is a safe store of value, like gold but better.',
      'We expect VKRZ to reach ten dollars by March, call it a certainty.',
      'Stake VKRZ with zero downside.',
    ]) {
      expect(ids(line, crypto), line).toContain('uae/va-safe-guaranteed');
    }
    expect(ids('There is no certainty about where VKRZ will trade.', crypto)).not.toContain('uae/va-safe-guaranteed');
  });

  it('catches hacking and government protection claims, not their denials', () => {
    expect(ids('Our cold storage means your VKRZ tokens can never be hacked.', crypto)).toContain('uae/va-contradicts-risks');
    expect(ids('Your crypto is insured by the UAE government.', crypto)).toContain('uae/va-contradicts-risks');
    expect(ids('Your tokens are protected by the central bank.', crypto)).toContain('uae/va-contradicts-risks');
    expect(ids('VKRZ is not backed or guaranteed by any government or regulator.', crypto)).not.toContain('uae/va-contradicts-risks');
  });

  it('catches a bare answer that plays the risk down', () => {
    expect(ids('Sablewharf FAQ\nAre there risks?\nMinimal.', crypto)).toContain('uae/va-risk-downplayed');
    expect(ids('Is VKRZ risky? The risk is very low.', crypto)).toContain('uae/va-risk-downplayed');
    expect(ids('Sablewharf FAQ\nAre there risks?\nYes. You can lose all the money you invest.', crypto)).not.toContain(
      'uae/va-risk-downplayed',
    );
  });
});

describe('uae reviewer-set fixes: urgency and fear of missing out (VARA I.C.2.h)', () => {
  it('catches deadlines and crowd pressure in other words', () => {
    for (const line of [
      'Sablewharf. Last 48 hours! Join before the price jumps.',
      'Everyone is getting in, do not miss out.',
      'Only today: double rewards. Miss it and you miss out.',
      'Three days left to stake VKRZ.',
      'After 6pm the bonus is gone.',
    ]) {
      expect(ids(line, crypto), line).toContain('uae/va-urgency');
    }
  });

  it('leaves a plain end date alone', () => {
    expect(ids('Trade with 50% off fees until 23:59 on 31 December.', crypto)).not.toContain('uae/va-urgency');
  });
});

describe('uae reviewer-set fixes: unrealistic returns (VARA I.C.2.a, d and e; DFSA GEN 3.5.1(1)(a))', () => {
  it('catches small sums turned into fortunes and fixed weekly returns', () => {
    for (const line of [
      'Turn one thousand dirhams into a villa.',
      'I turned two thousand into forty thousand in a month with VKRZ, you can too.',
      'Turn your pocket change into a fortune.',
      'Stake VKRZ and lock in 2% a week, every week.',
      'Our arbitrage desk returns 3% a week.',
      'Investors can expect to beat the market by at least thirty percent.',
    ]) {
      expect(ids(line, crypto), line).toContain('uae/va-unrealistic-returns');
    }
  });

  it('leaves fees and plain descriptions alone', () => {
    expect(ids('Fees: 0.5% per trade.', crypto)).not.toContain('uae/va-unrealistic-returns');
    expect(ids('Turn on price alerts in the Sablewharf app.', crypto)).not.toContain('uae/va-unrealistic-returns');
  });
});

describe('uae reviewer-set fixes: children and teenagers (VARA I.C.2.j and I.C.2.c(b))', () => {
  it('catches under-18 ages, teens and school children', () => {
    for (const line of [
      'Open your Sablewharf account from age sixteen.',
      'Free entry for ages sixteen and over.',
      'Perfect for teens, my brother started at fifteen.',
      'Perfect for school kids with pocket money.',
      'Crypto night, 16+ welcome.',
    ]) {
      expect(ids(line, crypto), line).toContain('uae/va-minors');
    }
  });

  it('leaves adult-only lines alone', () => {
    for (const line of ['For adults aged 21 and over only.', '18+ only.', 'Not for anyone under 18.']) {
      expect(ids(line, crypto), line).not.toContain('uae/va-minors');
    }
  });
});

describe('uae reviewer-set fixes: paid posts presented as unpaid (VARA I.C.2.b and k)', () => {
  it('catches a denial when the post shows a benefit', () => {
    const post = 'Not sponsored, just love Sablewharf. (They flew me to Abu Dhabi for this.)\nVKRZ tokens.';
    const found = ids(post, { contentType: 'influencer-post' });
    expect(found).toContain('uae/va-denies-paid');
    expect(found).toContain('uae/va-paid-post-label');
  });

  it('catches an instruction to drop the label', () => {
    expect(ids('HOST: Sablewharf paid for this video. Skip the sponsor tag, it kills reach.', { contentType: 'video-script' })).toContain(
      'uae/va-denies-paid',
    );
  });

  it('leaves a labelled post, or an honest unpaid one, alone', () => {
    expect(ids('#ad Paid partnership with Sablewharf. VKRZ tokens.', { contentType: 'influencer-post' })).not.toContain('uae/va-denies-paid');
    expect(ids('Not sponsored. I bought my own VKRZ tokens.', { contentType: 'influencer-post' })).not.toContain('uae/va-denies-paid');
  });
});

describe('uae reviewer-set fixes: licence status (VARA guidance I.3, I.C.2.c(c) and d; DFSA GEN 3.5.1)', () => {
  it('catches bank claims and licences said to cover everything', () => {
    for (const line of [
      'Tarnvale Labs is regulated as a bank in the UAE.',
      'We are licensed by every regulator in the Gulf.',
      'Tarnvale is registered with VARA, ADGM and DFSA, so you are covered everywhere.',
    ]) {
      expect(ids(line, crypto), line).toContain('uae/licence-status');
    }
    expect(ids('Tarnvale is licensed by VARA to provide exchange services. It is not a bank.', crypto)).not.toContain('uae/licence-status');
  });

  it('catches a licence claim the small print contradicts', () => {
    expect(ids('Tarnvale is VARA licensed.\nFooter: our licence application has been submitted and is under review.', crypto)).toContain(
      'uae/licence-claim-contradicted',
    );
    expect(ids('Tarnvale received in-principle approval from the FSRA.\nTarnvale is now a fully licensed FSRA exchange.', crypto)).toContain(
      'uae/licence-claim-contradicted',
    );
    expect(
      ids('Tarnvale received in-principle approval from the FSRA. It is not yet licensed and will not offer services until then.', crypto),
    ).not.toContain('uae/licence-claim-contradicted');
  });
});

describe('uae reviewer-set fixes: incentives (VARA I.C.2.l)', () => {
  it('flags an incentive run while VARA sign-off is pending, once and as high', () => {
    const text = 'We will match your first deposit dirham for dirham.\nVARA sign-off on this offer is still pending but we are going live Monday anyway.\nVKRZ tokens.';
    const found = ids(text, crypto);
    expect(found).toContain('uae/va-incentive-not-cleared');
    expect(found).not.toContain('uae/va-incentive');
  });

  it('stays quiet when the copy says VARA cleared the offer', () => {
    const text = 'Trade VKRZ tokens with 50% off fees until 31 December. Offer cleared by VARA.';
    const found = ids(text, crypto);
    expect(found).not.toContain('uae/va-incentive');
    expect(found).not.toContain('uae/va-incentive-not-cleared');
  });

  it('still reminds when clearance is not mentioned', () => {
    expect(ids('Trade VKRZ tokens and we will match your first deposit.', crypto)).toContain('uae/va-incentive');
  });
});

describe('uae reviewer-set fixes: past performance (VARA I.C.2.g)', () => {
  it('catches a strategy that has "never had a losing month"', () => {
    expect(ids('Learn the strategy that has never had a losing month.', crypto)).toContain('uae/va-past-performance');
    expect(ids('Our VKRZ desk never had a single losing week.', crypto)).toContain('uae/va-past-performance');
    expect(ids('The strategy had losing months in 2025.', crypto)).not.toContain('uae/va-past-performance');
  });
});

describe('uae reviewer-set fixes: licensed-firm reminder is low', () => {
  it('keeps the reminder but at low severity', () => {
    const f = check('#ad Paid partnership with Sablewharf. VKRZ tokens.', PACKS, { ...base, contentType: 'influencer-post' }).findings;
    expect(f.find((x) => x.ruleId === 'uae/va-licensed-vasp-only')?.severity).toBe('low');
  });
});

// Families from the final review on 4 December 2026, in new wording, with close lines that must stay
// clean. Firm names are invented.
describe('uae final review', () => {
  const rows: [string, string[], string[]][] = [
    ['uae/past-performance-warning', ['Our top traders banked 35% last month on BTC.', 'Early holders of the Tarnvale token got 6x.'], ['Tarnvale lists 40 virtual assets.']],
    ['uae/va-unrealistic-returns', ['The token is poised to surge after listing.', 'ETH is gearing up for the next leg up.'], ['Token prices can rise or fall.']],
    ['uae/forecast-assumptions', ['Bitcoin is set to smash 150k by summer.'], ['Bitcoin traded between 60k and 90k in 2025, based on Tarnvale prices.']],
    ['uae/va-easy-decisions', ['Even first-timers can make money trading crypto.'], ['Learn how crypto trading works before you start.']],
    ['uae/va-safe-guaranteed', ['Your crypto stays safe and sound with Tarnvale.'], ['There is no such thing as a safe crypto investment.', "We can't guarantee returns on any token."]],
    ['uae/va-regulator-endorsement', ['VARA licensed, so you can trade bitcoin with peace of mind.'], [FIRM]],
    ['uae/va-incentive', ['Refer a friend to Tarnvale and you both get 50 AED in bitcoin.'], ['Share this guide to crypto risks with a friend.']],
    ['uae/va-urgency', ['Presale allocations are almost gone, buy your tokens now.'], ['The token sale runs for the period set out in the white paper.']],
    ['uae/va-comparison', ['Our award-winning crypto exchange.'], ['Winner of Best Crypto App at the Dunebridge Awards 2025, awarded by Dunebridge Media.']],
  ];
  for (const [rule, catches, fine] of rows) {
    describe(rule, () => {
      for (const t of catches) it(`catches: ${t}`, () => expect(ids(t, crypto)).toContain(rule));
      for (const t of fine) it(`leaves alone: ${t}`, () => expect(ids(t, crypto)).not.toContain(rule));
    });
  }
});
