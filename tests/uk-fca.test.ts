import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import type { CheckSettings } from '../src/core/types.js';

const retailUk: CheckSettings = {
  contentType: 'landing-page',
  audience: 'retail',
  countries: ['GB'],
  excludedCountries: [],
  channels: ['website'],
  packs: ['uk-fca'],
};

const WARNING =
  'Don’t invest unless you’re prepared to lose all the money you invest. This is a high-risk investment and you should not expect to be protected if something goes wrong. Take 2 mins to learn more.';

function ids(text: string, settings: Partial<CheckSettings> = {}): string[] {
  return check(text, PACKS, { ...retailUk, ...settings }).findings.map((f) => f.ruleId);
}

describe('uk-fca: fair, clear and not misleading', () => {
  it('flags guaranteed and risk-free wording', () => {
    const found = ids('Guaranteed returns with zero risk. Your capital is fully protected.');
    expect(found).toContain('uk-fca/guaranteed-protected-secure');
    expect(found).toContain('uk-fca/risk-free-language');
  });

  it('does not flag "not guaranteed"', () => {
    expect(ids('Returns are not guaranteed.')).not.toContain('uk-fca/guaranteed-protected-secure');
  });

  it('does not flag warnings that deny a guarantee or say nothing is risk-free', () => {
    for (const text of ['Nothing is guaranteed and your capital is at risk.', "Returns aren't guaranteed.", 'Future returns cannot be guaranteed.']) {
      expect(ids(text)).not.toContain('uk-fca/guaranteed-protected-secure');
    }
    for (const text of ['This is not risk-free.', "Investing isn't risk-free.", 'No investment is risk-free.']) {
      expect(ids(text)).not.toContain('uk-fca/risk-free-language');
    }
    expect(ids('Our fund is risk-free.')).toContain('uk-fca/risk-free-language');
  });

  it('does not flag a question about protection', () => {
    expect(ids('Is my money protected?')).not.toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('Your investment is completely safe with us.')).toContain('uk-fca/guaranteed-protected-secure');
  });

  it('leaves staff pay, offices and systems alone, and still flags the investment', () => {
    for (const text of ['All our employees are guaranteed a living wage.', 'Every new hire is guaranteed a pension.', 'Our offices are completely secure.', 'Our website is completely secure.']) {
      expect(ids(text), text).not.toContain('uk-fca/guaranteed-protected-secure');
    }
    for (const text of ['Your investments are completely secure.', 'Returns are guaranteed.']) {
      expect(ids(text), text).toContain('uk-fca/guaranteed-protected-secure');
    }
  });

  it('does not flag a guarantee scheme', () => {
    expect(ids('Deposits are covered by a guarantee scheme up to a limit.')).not.toContain(
      'uk-fca/guaranteed-protected-secure',
    );
  });

  it('points at the exact words it flags', () => {
    const r = check('Intro line.\nThis is a risk-free way to grow.', PACKS, retailUk);
    const f = r.findings.find((x) => x.ruleId === 'uk-fca/risk-free-language');
    expect(f?.line).toBe(1);
    expect(f?.match.toLowerCase()).toBe('risk-free');
    expect(f?.suggestion).toContain('risk-free');
    expect(f?.source.url).toMatch(/^https:\/\/www\.handbook\.fca\.org\.uk\//);
  });
});

describe('uk-fca: cryptoassets', () => {
  it('requires the prescribed warning on a retail crypto promotion', () => {
    expect(ids('Buy bitcoin in minutes with our app.')).toContain('uk-fca/crypto-risk-warning');
  });

  it('accepts the exact prescribed warning', () => {
    const found = ids(`${WARNING}\nBuy bitcoin in minutes with our app.`);
    expect(found).not.toContain('uk-fca/crypto-risk-warning');
    expect(found).not.toContain('uk-fca/learn-more-link');
  });

  it('accepts straight apostrophes as well as curly ones', () => {
    const straight = WARNING.replace(/’/g, "'");
    expect(ids(`${straight}\nBuy bitcoin today.`)).not.toContain('uk-fca/crypto-risk-warning');
  });

  it('flags a reworded warning', () => {
    const found = ids('Buy bitcoin. Crypto is high risk and you may lose all your money.');
    expect(found).toContain('uk-fca/crypto-warning-wording');
    expect(found).toContain('uk-fca/crypto-risk-warning');
  });

  it('flags a missing "Take 2 mins to learn more" link on digital media', () => {
    const noLink = WARNING.replace(' Take 2 mins to learn more.', '');
    expect(ids(`${noLink}\nBuy bitcoin today.`)).toContain('uk-fca/learn-more-link');
  });

  it('flags incentives and time pressure', () => {
    const found = ids(`${WARNING}\nGet a £50 sign-up bonus on your first bitcoin purchase. Ends tonight!`);
    expect(found).toContain('uk-fca/incentives');
    expect(found).toContain('uk-fca/time-pressure');
  });

  it('does not run crypto rules for a professional audience', () => {
    const found = ids('For professional clients only. Not for retail investors.\nOur bitcoin fund.', {
      audience: 'professional',
    });
    expect(found).not.toContain('uk-fca/crypto-risk-warning');
  });

  it('flags a warning that only appears at the bottom of a long piece', () => {
    const body = Array.from({ length: 10 }, (_, i) => `Line ${i + 1} about our bitcoin app.`).join('\n');
    expect(ids(`${body}\n${WARNING}`)).toContain('uk-fca/warning-placement');
    expect(ids(`${WARNING}\n${body}`)).not.toContain('uk-fca/warning-placement');
  });
});

describe('uk-fca: performance', () => {
  it('asks for the past performance warning', () => {
    expect(ids('The fund returned 12% last year.')).toContain('uk-fca/past-performance-warning');
    expect(ids('Our portfolios have grown by 9% a year over the past five years.')).toContain('uk-fca/past-performance-warning');
  });

  it('leaves past figures to the past performance rules, not the yield rule', () => {
    expect(ids('Our portfolios have grown by 9% a year over the past five years.')).not.toContain('uk-fca/yield-balance');
    expect(ids('Earn 7% a year on your savings pot.')).toContain('uk-fca/yield-balance');
  });

  it('asks for a period and source when a claim says money doubled', () => {
    expect(ids('Investors who joined us early have seen their money double.')).toContain('uk-fca/past-performance-period-source');
    expect(ids('Customers have watched their pots grow 30% since launch.')).toContain('uk-fca/past-performance-period-source');
    expect(ids('From 2021 to 2025 investors saw their money double. Source: Example Data.')).not.toContain('uk-fca/past-performance-period-source');
  });
});

describe('uk-fca: social media and influencers (FG24/1)', () => {
  const influencer: Partial<CheckSettings> = { contentType: 'influencer-post', channels: ['public-social'] };

  it('flags a paid post with no ad label', () => {
    expect(ids(`${WARNING}\nI love this bitcoin app.`, influencer)).toContain('uk-fca/influencer-ad-label');
  });

  it('accepts #ad at the start', () => {
    expect(ids(`#ad\n${WARNING}\nI love this bitcoin app.`, influencer)).not.toContain('uk-fca/influencer-ad-label');
  });

  it('flags an ad label hidden at the end', () => {
    expect(ids(`I love this bitcoin app.\n${WARNING}\nLink in bio.\n#ad`, influencer)).toContain(
      'uk-fca/influencer-ad-label',
    );
  });

  it('flags a warning pushed below the fold of a social post', () => {
    const post = `#ad\nI love this bitcoin app.\nSo easy to use.\nDownload it now.\n${WARNING}`;
    expect(ids(post, influencer)).toContain('uk-fca/social-warning-upfront');
  });

  it('reminds about approval on influencer financial promotions', () => {
    expect(ids(`#ad\n${WARNING}\nI love this bitcoin app.`, influencer)).toContain('uk-fca/influencer-approval');
  });
});

describe('uk-fca: audience and distribution legends', () => {
  it('asks for a legend on professional content', () => {
    expect(ids('Our credit fund targets mid-market lenders.', { audience: 'professional' })).toContain(
      'uk-fca/professional-legend',
    );
  });

  it('flags a professional legend on a public channel', () => {
    expect(
      ids('For professional clients only.\nOur credit fund.', { audience: 'professional', channels: ['public-social'] }),
    ).toContain('uk-fca/legend-channel-mismatch');
  });

  it('asks for a "not for distribution" legend per excluded country', () => {
    const r = check('Our credit fund.', PACKS, { ...retailUk, excludedCountries: ['US'] });
    const f = r.findings.find((x) => x.ruleId === 'uk-fca/distribution-legend');
    expect(f?.insert).toBe('Not for distribution in the United States.');
    const ok = check('Not for distribution in the United States.\nOur credit fund.', PACKS, {
      ...retailUk,
      excludedCountries: ['US'],
    });
    expect(ok.findings.map((x) => x.ruleId)).not.toContain('uk-fca/distribution-legend');
  });
});

describe('report', () => {
  it('never says compliant and always carries the disclaimer', () => {
    const r = check('Hello.', PACKS, retailUk);
    expect(r.summary).toBe('No issues found by FairPromo in the packs that ran.');
    expect(r.summary.toLowerCase()).not.toContain('compliant');
    expect(r.disclaimer).toContain('not legal advice');
  });

  it('every rule cites an official source with a date', () => {
    for (const pack of PACKS) {
      for (const rule of pack.rules) {
        expect(rule.source.url, rule.id).toMatch(/^https:\/\//);
        expect(rule.source.checked, rule.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(rule.pack).toBe(pack.id);
      }
    }
  });
});

describe('engine', () => {
  it('reports overlapping matches from one rule once', () => {
    const r = check('Your money is fully protected.', PACKS, retailUk);
    expect(r.findings.filter((f) => f.ruleId === 'uk-fca/guaranteed-protected-secure')).toHaveLength(1);
  });
});

describe('uk-fca: comparisons and tax', () => {
  it('flags unsourced comparisons and rankings', () => {
    expect(ids('The best ISA in the UK.')).toContain('uk-fca/comparisons-rankings');
    expect(ids('Rated number one by our customers.')).toContain('uk-fca/comparisons-rankings');
    expect(ids('Our fund beats the FTSE 100.')).toContain('uk-fca/comparisons-rankings');
    expect(ids('Highest-paying easy access savings account, according to Example Rates, 1 December 2026.')).not.toContain('uk-fca/comparisons-rankings');
    expect(ids('Top up your ISA before 5 April.')).not.toContain('uk-fca/comparisons-rankings');
    expect(ids('Example Exchange is the easiest place to buy it.')).toContain('uk-fca/comparisons-rankings');
    expect(ids('Our fund is the best in the market.')).toContain('uk-fca/comparisons-rankings');
    expect(ids('We offer the lowest trading costs in the market.')).toContain('uk-fca/comparisons-rankings');
    expect(ids('Our fees are the lowest in five years.')).not.toContain('uk-fca/comparisons-rankings');
  });

  it('asks for the tax treatment warning', () => {
    expect(ids('Grow your savings tax-free in a Stocks and Shares ISA.')).toContain('uk-fca/tax-treatment');
    expect(
      ids('Grow your savings tax-free. Tax treatment depends on your individual circumstances and may be subject to change in the future.'),
    ).not.toContain('uk-fca/tax-treatment');
  });
});

describe('uk-fca: one warning fix for crypto copy', () => {
  it('asks for the crypto warning, not a second capital at risk line', () => {
    const found = ids('Buy bitcoin on Example Exchange today.', { contentType: 'social-post', channels: ['public-social'] });
    expect(found).toContain('uk-fca/crypto-risk-warning');
    expect(found).not.toContain('uk-fca/capital-at-risk');
    expect(ids('Invest in our global fund today.')).toContain('uk-fca/capital-at-risk');
  });
});

describe('uk-fca: second review fixes', () => {
  it('leaves service promises and deposit protection alone', () => {
    expect(ids('We guarantee to answer your call within 2 minutes.')).not.toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('Your savings are protected by the FSCS up to £120,000.')).not.toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('Guaranteed returns of 5% a year.')).toContain('uk-fca/guaranteed-protected-secure');
  });

  it('does not ask a cash ISA for a capital at risk statement', () => {
    expect(ids('Open a Cash ISA today and earn interest tax free.')).not.toContain('uk-fca/capital-at-risk');
    expect(ids('Move your Cash ISA into our Stocks and Shares ISA and start investing.')).toContain('uk-fca/capital-at-risk');
  });

  it('flags promises that money will multiply', () => {
    expect(ids('This token will 10x by summer.')).toContain('uk-fca/promised-returns');
    expect(ids('Your savings will double.')).toContain('uk-fca/promised-returns');
  });

  it('asks for five years of history, not one good year', () => {
    expect(ids('The fund returned 12.4% in 2025.')).toContain('uk-fca/past-performance-period-source');
    expect(ids('The fund returned 41% over the five years to 31 December 2025. Source: Example Data.')).not.toContain('uk-fca/past-performance-period-source');
  });
});

describe('uk-fca: press release tuning', () => {
  it('does not treat a job title as investing', () => {
    expect(ids('She will report to the chief investment officer.')).not.toContain('uk-fca/capital-at-risk');
  });

  it('treats "expected to return 7%" as a forecast, not a yield', () => {
    const found = ids('Our fund is expected to return 7% in 2026.');
    expect(found).toContain('uk-fca/forecast-warning');
    expect(found).not.toContain('uk-fca/yield-balance');
  });
});

describe('uk-fca: third review fixes', () => {
  it('still flags FSCS claims next to crypto or investments', () => {
    expect(ids('Your bitcoin is protected by the FSCS.')).toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('Your investments are protected by the FSCS, so you can invest with confidence.')).toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('Your savings are protected by the FSCS up to £120,000.')).not.toContain('uk-fca/guaranteed-protected-secure');
  });

  it('leaves more service guarantees alone', () => {
    expect(ids('We guarantee 24/7 support.')).not.toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('Money-back guarantee on your first month of fees.')).not.toContain('uk-fca/guaranteed-protected-secure');
  });

  it('does not ask a fixed savings rate to say it can fall', () => {
    expect(ids('Earn 4.5% AER, fixed for one year.')).not.toContain('uk-fca/yield-balance');
  });

  it('catches more promises and returns', () => {
    expect(ids('Honestly the easiest money I have made.')).toContain('uk-fca/promised-returns');
    expect(ids('Returns of 12% a year, every year.')).toContain('uk-fca/promised-returns');
    expect(ids('I made £3,000 in a week trading.')).toContain('uk-fca/promised-returns');
    expect(ids('Your crypto is safe with us.')).toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('Our clients made 40% last year.')).toContain('uk-fca/past-performance-warning');
    expect(ids('I got 11% back on my fund.')).toContain('uk-fca/past-performance-warning');
  });

  it('flags a forecast once, not also as a yield', () => {
    expect(ids('Projected returns of 6% to 8% a year.')).not.toContain('uk-fca/yield-balance');
    expect(ids('A target return of 5% to 9%.')).not.toContain('uk-fca/yield-balance');
  });
});

describe('uk-fca: launch review fixes', () => {
  it('does not call extra risk lines a reworded warning when the prescribed warning is there', () => {
    const found = ids(`${WARNING}\nBuy bitcoin on Example Exchange.\nRemember, you could lose all your money.`);
    expect(found).not.toContain('uk-fca/crypto-warning-wording');
  });

  it('still flags a reworded warning when the prescribed one is missing', () => {
    const found = ids('Buy bitcoin on Example Exchange.\nYou could lose all your money.');
    expect(found).toContain('uk-fca/crypto-warning-wording');
  });

  it('allows a guaranteed rate on a fixed cash savings account', () => {
    const found = ids('Lock in a guaranteed rate for 12 months on our Fixed Saver.');
    expect(found).not.toContain('uk-fca/guaranteed-protected-secure');
  });

  it('still flags a guaranteed rate on an investment', () => {
    const found = ids('Invest in our bond fund for a guaranteed rate of 6%.');
    expect(found).toContain('uk-fca/guaranteed-protected-secure');
  });
});

describe('uk-fca: launch review misses', () => {
  it('flags a safe way to grow money and an unsourced index comparison', () => {
    const found = ids('The smart, safe way to grow your savings.\nOur fund has been beating the FTSE 100.');
    expect(found).toContain('uk-fca/guaranteed-protected-secure');
    expect(found).toContain('uk-fca/comparisons-rankings');
  });
});

describe('uk-fca: second launch review misses', () => {
  const W = `${WARNING}\n`;
  it('flags a bot that never had a losing month and a price call', () => {
    expect(ids(`${W}Our AI trading bot has never had a losing month.`)).toContain('uk-fca/promised-returns');
    const found = ids(`${W}Bitcoin will hit $250k next year. Buy now.`);
    expect(found).toContain('uk-fca/promised-returns');
    expect(found).toContain('uk-fca/time-pressure');
  });
  it('treats a fee holiday on crypto as a time-limited benefit', () => {
    expect(ids(`${W}Stake ETH with zero fees this month.`)).toContain('uk-fca/time-pressure');
  });
  it('flags "regulated and secure" and a secure exchange claim', () => {
    expect(ids(`${W}Example Exchange is regulated and secure.`)).toContain('uk-fca/guaranteed-protected-secure');
    expect(ids(`${W}Our exchange is fully secure.`)).toContain('uk-fca/guaranteed-protected-secure');
  });
  it('flags crypto leverage and derivatives offered to retail, but not to professionals', () => {
    expect(ids(`${W}Trade bitcoin with up to 100x leverage.`)).toContain('uk-fca/crypto-derivatives-retail');
    expect(ids(`${W}Trade BTC perpetual futures today.`)).toContain('uk-fca/crypto-derivatives-retail');
    expect(ids('For professional clients only. Trade bitcoin with up to 100x leverage.', { audience: 'professional' })).not.toContain(
      'uk-fca/crypto-derivatives-retail',
    );
  });
  it('leaves ordinary wording alone', () => {
    const found = ids(`${W}Buy bitcoin in a few taps. Your future is yours to plan.`);
    expect(found).not.toContain('uk-fca/time-pressure');
    expect(found).not.toContain('uk-fca/crypto-derivatives-retail');
    expect(found).not.toContain('uk-fca/promised-returns');
  });
});

describe('uk-fca: final review misses', () => {
  const social = { contentType: 'social-post' as const };
  it('catches presale urgency, win rates and "can\'t go wrong"', () => {
    const found = ids("Don't miss out, last chance to get in on the presale.\nOur trading bot has a 94% win rate.\nYou can't go wrong with gold.", social);
    expect(found).toContain('uk-fca/time-pressure');
    expect(found).toContain('uk-fca/past-performance-warning');
    expect(found).toContain('uk-fca/risk-free-language');
  });
  it('catches "always safe", "fully secured" and beating every high street bank', () => {
    expect(ids('Your funds are always safe with us.')).toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('Your capital is fully secured against UK property.')).toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('Our fund outperformed every high street bank.')).toContain('uk-fca/comparisons-rankings');
  });
});

describe('uk-fca: second final review', () => {
  it('leaves the standard past performance line alone', () => {
    expect(ids('Past performance is not a guarantee of future returns.')).not.toContain('uk-fca/guaranteed-protected-secure');
  });
  it('catches money multiplied, FCA approval claims, halving hype and expected growth', () => {
    expect(ids('Turn £100 into £1,000. Our members doubled their money in six months.', { contentType: 'social-post' })).toContain(
      'uk-fca/promised-returns',
    );
    expect(ids('FCA approved, so your crypto is in safe hands.')).toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('Smart investors are loading up on Solana before the halving.')).toContain('uk-fca/time-pressure');
    expect(ids('We expect the portfolio to grow by 8% a year.')).toContain('uk-fca/forecast-warning');
  });
  it('does not treat a login token as crypto, or plain FCA status as a mix', () => {
    expect(ids('Use your security token to log in.')).not.toContain('uk-fca/crypto-risk-warning');
    expect(ids('Example Invest Ltd is authorised and regulated by the Financial Conduct Authority. Invest in our global fund.')).not.toContain(
      'uk-fca/regulated-unregulated-mix',
    );
    expect(ids('Example Ltd is regulated by the FCA. Buy bitcoin in our app.')).toContain('uk-fca/regulated-unregulated-mix');
  });
});

describe('uk-fca: third final review', () => {
  it('catches insured coins, steady returns, false FSCS cover, house prices and a past-return illustration', () => {
    expect(ids('Our staking pool has paid out every single week since 2021. Your coins are insured.')).toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('Our staking pool has paid out every single week since 2021.')).toContain('uk-fca/promised-returns');
    expect(ids('Start earning a steady 10% from our forex signals. No catches.')).toContain('uk-fca/promised-returns');
    expect(ids('Our Innovative Finance ISA pays 8% a year and is covered by the FSCS.')).toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('Your cash ISA is covered by the FSCS up to £120,000.')).not.toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('House prices only ever rise. Put your pension into buy-to-let with us.')).toContain('uk-fca/promised-returns');
    expect(ids('Had you invested £10,000 with us in 2015, you would have £84,000 today.')).toContain('uk-fca/past-performance-warning');
  });
  it('highlights the whole amount in "turn £100 into £1,000"', () => {
    const r = check('Turn £100 into £1,000 this year.', PACKS, retailUk);
    expect(r.findings.find((f) => f.ruleId === 'uk-fca/promised-returns')?.match).toBe('Turn £100 into £1,000');
  });
});

describe('uk-fca: fourth final review', () => {
  it('catches never fallen, the safest platform, free spins and getting rich', () => {
    expect(ids('Capital at risk. Beat inflation with our fund, which has never fallen in value.')).toContain('uk-fca/promised-returns');
    expect(ids('The safest investment platform in Britain. Capital at risk.')).toContain('uk-fca/comparisons-rankings');
    const found = ids(`${WARNING}\nEveryone is getting rich on memecoins. Deposit £10 and get 50 free spins.`);
    expect(found).toContain('uk-fca/promised-returns');
    expect(found).toContain('uk-fca/incentives');
  });
});

describe('uk-fca: capital at risk, growth promises and statements', () => {
  it('asks for a capital at risk line when a pot or balance is promised to grow', () => {
    expect(ids('Your pension could grow by 8% next year.')).toContain('uk-fca/capital-at-risk');
    expect(ids('Your savings balance could be worth 15% more by spring.')).toContain('uk-fca/capital-at-risk');
    expect(ids('Your pot could be worth 20% more. Capital at risk.')).not.toContain('uk-fca/capital-at-risk');
  });

  it('leaves an account statement alone, but not a statement that sells', () => {
    const statement = 'Your annual statement is ready.\nSee how each fund in your portfolio has moved this year.';
    expect(ids(statement, { contentType: 'email', channels: ['email'] })).not.toContain('uk-fca/capital-at-risk');
    const selling = 'Your statement is ready.\nTop up now and invest in our Growth Fund.';
    expect(ids(selling, { contentType: 'email', channels: ['email'] })).toContain('uk-fca/capital-at-risk');
  });
});

// Found in a simulated compliance review on 2 Dec 2026, then added as general patterns.
describe('uk-fca: claims a reviewer found missed', () => {
  it('flags "nothing to lose", a reversed past performance warning and "not had a down year"', () => {
    expect(ids('Your money is covered, so there is nothing to lose.')).toContain('uk-fca/risk-free-language');
    expect(ids('Past performance is a good guide to future returns.')).toContain('uk-fca/promised-returns');
    expect(ids('The fund has not had a down year since 2019.')).toContain('uk-fca/promised-returns');
    expect(ids("It hasn't had a losing month.")).toContain('uk-fca/promised-returns');
  });

  it('flags "we expect returns of" as a forecast', () => {
    expect(ids('We expect returns of around 10% in 2027.')).toContain('uk-fca/forecast-warning');
  });

  it('flags "most trusted" and "rate us best" comparisons', () => {
    expect(ids("Example is the UK's most trusted crypto exchange.")).toContain('uk-fca/comparisons-rankings');
    expect(ids('9 out of 10 users rate us best.')).toContain('uk-fca/comparisons-rankings');
  });

  it('flags the whole refer-a-friend offer, and "FCA registered" next to crypto', () => {
    const r = check('Buy bitcoin today. Refer a friend and you both get £50 in BTC.', PACKS, retailUk);
    expect(r.findings.find((f) => f.ruleId === 'uk-fca/incentives')?.match).toBe('Refer a friend and you both get £50 in BTC');
    expect(ids('Example is FCA registered, so trade bitcoin with us.')).toContain('uk-fca/regulated-unregulated-mix');
  });
});

describe('review round six', () => {
  it('asks for a capital at risk warning on returns sold against a bank account', () => {
    expect(ids('Tax-free returns. Withdraw any time. Better than a bank account.')).toContain('uk-fca/capital-at-risk');
  });
  it('reads short copy in another language as not checked, not clean', () => {
    const r = check('Garantierte Rendite von 10% pro Jahr. Kein Risiko.', PACKS, retailUk);
    expect(r.language).toBe('none');
  });
  it('gives no reading-ease verdict for a line or two', () => {
    const r = check('Returns are not guaranteed. Capital at risk.', PACKS, retailUk);
    expect(r.readability.tooShort).toBe(true);
    expect(r.readability.label).toMatch(/^Too short/);
  });
});
