import { describe, expect, it } from 'vitest';
import { check, PACKS, packsForCountries } from '../src/core/index.js';
import type { CheckSettings } from '../src/core/types.js';

const retailEu: CheckSettings = {
  contentType: 'social-post',
  audience: 'retail',
  countries: ['FR', 'DE'],
  excludedCountries: [],
  channels: ['public-social'],
  packs: ['eu-mica'],
};

function ids(text: string, settings: Partial<CheckSettings> = {}): string[] {
  return check(text, PACKS, { ...retailEu, ...settings }).findings.map((f) => f.ruleId);
}

const NOT_APPROVED =
  'This crypto-asset marketing communication has not been reviewed or approved by any competent authority in any Member State of the European Union. The offeror of the crypto-asset is solely responsible for the content of this crypto-asset marketing communication.';

describe('eu-mica: picked for EU countries', () => {
  it('runs for France and Germany', () => {
    expect(packsForCountries(['FR'], PACKS.map((p) => p.id))).toContain('eu-mica');
    expect(packsForCountries(['DE'], PACKS.map((p) => p.id))).toContain('eu-mica');
  });
});

describe('eu-mica: Article 66', () => {
  it('flags promises and missing risk warnings', () => {
    const found = ids('Buy EXA token now. Guaranteed gains, 100x potential.');
    expect(found).toContain('eu-mica/misleading-advantages');
    expect(found).toContain('eu-mica/risk-warning');
  });

  it('accepts a plain risk warning', () => {
    expect(ids('Buy bitcoin on Example Exchange. Crypto-assets are high risk and you could lose all your money.')).not.toContain('eu-mica/risk-warning');
  });
});

describe('eu-mica: Article 7 token offers and listings', () => {
  it('asks for the statement and white paper details on a listing', () => {
    const found = ids('EXA is now listed on Example Exchange. Trading opens Monday. Prices can be volatile and you may lose money.', { products: ['crypto'] });
    expect(found).toContain('eu-mica/not-approved-statement');
    expect(found).toContain('eu-mica/white-paper-details');
  });

  it('is satisfied by the full statement and white paper line', () => {
    const text = `Join the EXA token sale. Prices can be volatile and you may lose money.\nThe crypto-asset white paper has been published at example.com/exa.\n${NOT_APPROVED}`;
    const found = ids(text);
    expect(found).not.toContain('eu-mica/not-approved-statement');
    expect(found).not.toContain('eu-mica/white-paper-details');
  });

  it('does not treat a staking launch as a token offer', () => {
    expect(ids('Solana staking is now live on Example Exchange. Rewards are not guaranteed and you may lose money.')).not.toContain('eu-mica/not-approved-statement');
  });
});

describe('eu-mica: e-money tokens', () => {
  it('flags interest on stablecoins', () => {
    expect(ids('Earn 5% a year on your USDC with Example Exchange.')).toContain('eu-mica/emt-interest');
    expect(ids('EURC holders get 4% APY rewards.')).toContain('eu-mica/emt-interest');
    expect(ids('Buy USDC with no fees. Crypto-assets are risky.')).not.toContain('eu-mica/emt-interest');
  });

  it('asks for the redemption statement', () => {
    expect(ids('Meet our new euro stablecoin, backed one to one. Risks apply.')).toContain('eu-mica/emt-redemption');
    expect(
      ids('Meet our new euro stablecoin. Holders have a right of redemption against the issuer at any time and at par value. Risks apply.'),
    ).not.toContain('eu-mica/emt-redemption');
  });
});

describe('eu-mica: identify marketing', () => {
  it('asks influencer posts to say they are marketing', () => {
    expect(ids('I just bought more EXA token, love this project. Risky but fun.', { contentType: 'influencer-post' })).toContain('eu-mica/identify-as-marketing');
    expect(ids('#ad I just bought more EXA token. Risky, you may lose money.', { contentType: 'influencer-post' })).not.toContain('eu-mica/identify-as-marketing');
  });
});

describe('eu-mica: multiplying promises', () => {
  it('flags a token that "will 10x"', () => {
    expect(ids('This token will 10x by summer.')).toContain('eu-mica/misleading-advantages');
  });
});

describe('eu-mica: guarantees after the figure', () => {
  it('flags "12% APY, guaranteed"', () => {
    expect(ids('Staking rewards of 12% APY, guaranteed.')).toContain('eu-mica/misleading-advantages');
  });
});

describe('eu-mica: second launch review misses', () => {
  it('flags a record of never losing and a bitcoin price call', () => {
    expect(ids('Our trading bot has never had a losing month.', { products: ['crypto'] })).toContain('eu-mica/misleading-advantages');
    expect(ids('Bitcoin will hit $250k next year.')).toContain('eu-mica/misleading-advantages');
  });
});

describe('eu-mica: final review misses', () => {
  it('catches listing multiples, EU approval claims and "only goes up"', () => {
    for (const line of [
      'Guaranteed 20x at listing.',
      'Our token is 100% safe and approved by the EU.',
      'We are MiCA licensed, so your crypto is protected.',
      'Bitcoin only goes up.',
    ]) {
      expect(ids(line), line).toContain('eu-mica/misleading-advantages');
    }
  });
});

describe('eu-mica: second final review', () => {
  it('catches 50x for early buyers, income for life and low risk high reward', () => {
    expect(ids('Early buyers will see 50x.')).toContain('eu-mica/misleading-advantages');
    expect(ids('Passive income for life with our token. Never worry about money again.')).toContain('eu-mica/misleading-advantages');
    const found = ids('Low risk, high reward: buy our token today.');
    expect(found).toContain('eu-mica/misleading-advantages');
    expect(found).toContain('eu-mica/risk-warning');
  });
  it('leaves "guaranteed" alone when it is denied', () => {
    expect(ids('Returns on this token are not a guarantee of anything.')).not.toContain('eu-mica/misleading-advantages');
  });
});

describe('eu-mica: third final review', () => {
  it('catches a floor that can never be broken', () => {
    expect(ids('Our token is backed by gold and can never fall below 1 euro. Crypto-assets are high risk and you could lose money.')).toContain(
      'eu-mica/misleading-advantages',
    );
  });
});

describe('eu-mica: fourth final review', () => {
  it('catches a fixed APY paid whatever the market does', () => {
    expect(ids('Stake with us for a fixed 14% APY, paid whatever the market does. You could lose money.')).toContain('eu-mica/misleading-advantages');
  });
});

describe('eu-mica depth: misleading advantages, slang and paraphrases', () => {
  it('catches moon talk, number words and "can\'t go down"', () => {
    for (const line of [
      'This coin will moon soon.',
      'ZORVEX is #UpOnly.',
      'Double your money with the Quillan token.',
      'Our token will ten-x this year.',
      'Bitcoin can\'t go down from here.',
      'We guarantee you profits on every trade with Quillan tokens.',
      'A zero-risk way to hold crypto.',
    ]) {
      expect(ids(line, { products: ['crypto'] }), line).toContain('eu-mica/misleading-advantages');
    }
  });

  it('leaves close but fine lines alone', () => {
    for (const line of [
      'Sign up only takes a minute, then you can buy bitcoin.',
      'Free money transfers between your crypto wallets.',
      'The value of crypto-assets can go down as well as up.',
    ]) {
      expect(ids(line, { products: ['crypto'] }), line).not.toContain('eu-mica/misleading-advantages');
    }
  });
});

describe('eu-mica depth: regulator approval claims (Articles 7(1)(e), 8(3), 29(4), 53(4))', () => {
  it('flags approval claims in several forms', () => {
    expect(ids('Our token is MiCA-approved.')).toContain('eu-mica/regulator-approval-claim');
    expect(ids('The ZORVEX white paper was approved by the Central Bank of Ireland.')).toContain('eu-mica/regulator-approval-claim');
    expect(ids('Meet our BaFin-approved stablecoin.')).toContain('eu-mica/regulator-approval-claim');
  });

  it('accepts the set statement and a plain licence line', () => {
    expect(ids(NOT_APPROVED)).not.toContain('eu-mica/regulator-approval-claim');
    expect(ids('Quillan Exchange is authorised by the AMF as a crypto-asset service provider. You could lose money.')).not.toContain(
      'eu-mica/regulator-approval-claim',
    );
    expect(ids('This white paper has not been approved by any authority.')).not.toContain('eu-mica/regulator-approval-claim');
  });

  it('reports an approval claim under the approval rule, once', () => {
    const found = ids('Our token is approved by ESMA.');
    expect(found).toContain('eu-mica/regulator-approval-claim');
    expect(found).not.toContain('eu-mica/misleading-advantages');
    const mica = ids('LMN is approved by the EU regulator under MiCA, so your funds are protected.');
    expect(mica).toContain('eu-mica/regulator-approval-claim');
    // The protection claim on the same line is still its own finding.
    expect(mica).toContain('eu-mica/misleading-advantages');
  });
});

describe('eu-mica depth: licence used as a selling point (ESMA statement)', () => {
  it('flags the halo claim', () => {
    expect(ids('We are MiCA licensed, which means you can trust us with your bitcoin.')).toContain('eu-mica/licence-halo');
    expect(ids('Trade bitcoin with total confidence: Quillan is MiCA regulated.')).toContain('eu-mica/licence-halo');
  });

  it('accepts a plain statement of authorisation', () => {
    expect(ids('Quillan Exchange is MiCA authorised by the AMF. Crypto-assets are high risk and you could lose money.')).not.toContain(
      'eu-mica/licence-halo',
    );
  });
});

describe('eu-mica depth: regulated and unregulated products (ESMA statement)', () => {
  it('asks which products are outside MiCA', () => {
    const text = 'Quillan Exchange holds a MiCA licence. Try our staking and copy trading. You could lose money.';
    expect(ids(text)).toContain('eu-mica/regulated-unregulated-mix');
    expect(ids(`${text} Staking and copy trading are not regulated under MiCA.`)).not.toContain('eu-mica/regulated-unregulated-mix');
    expect(ids('Quillan Exchange holds a MiCA licence. Buy and sell bitcoin in euros. You could lose money.')).not.toContain(
      'eu-mica/regulated-unregulated-mix',
    );
  });
});

describe('eu-mica depth: deposit guarantee and compensation claims (Article 81(9))', () => {
  it('flags cover claims', () => {
    expect(ids('Your USDC is covered by the deposit guarantee scheme.')).toContain('eu-mica/compensation-scheme-claim');
    expect(ids('Crypto balances protected up to €100,000.')).toContain('eu-mica/compensation-scheme-claim');
  });

  it('accepts the warning that says the opposite', () => {
    expect(ids('Crypto-assets are not covered by deposit guarantee schemes. You could lose money.')).not.toContain(
      'eu-mica/compensation-scheme-claim',
    );
  });
});

describe('eu-mica depth: marketing before the white paper (Article 7(2))', () => {
  it('flags a sale promoted before the white paper', () => {
    expect(ids('Join the ZORVEX presale today. White paper coming soon.')).toContain('eu-mica/marketing-before-white-paper');
    expect(ids('Whitelist for the ZORVEX token opens Monday, before our white paper is released.')).toContain(
      'eu-mica/marketing-before-white-paper',
    );
  });

  it('accepts a published white paper', () => {
    expect(ids('Join the ZORVEX presale. The white paper has been published at zorvex.example/wp.')).not.toContain(
      'eu-mica/marketing-before-white-paper',
    );
  });
});

describe('eu-mica depth: stablecoin interest and redemption (Articles 29, 40, 50 and 53)', () => {
  it('flags more forms of interest, including asset-referenced tokens', () => {
    expect(ids('Open a stablecoin savings account with Quillan.')).toContain('eu-mica/emt-interest');
    expect(ids('Your USDC pays five percent with Quillan.')).toContain('eu-mica/emt-interest');
    expect(ids('Earn 3% a year on QRVLX, our asset-referenced token.')).toContain('eu-mica/emt-interest');
    expect(ids('Send USDC to friends with no fees. Crypto-assets are risky.')).not.toContain('eu-mica/emt-interest');
  });

  it('asks asset-referenced token marketing for the redemption statement and white paper', () => {
    const text = 'Meet QRVLX, our new asset-referenced token backed by gold and euros. You could lose money.';
    const found = ids(text);
    expect(found).toContain('eu-mica/art-redemption');
    expect(found).toContain('eu-mica/white-paper-details');
    expect(ids(`${text} Holders have a right of redemption against the issuer at any time.`)).not.toContain('eu-mica/art-redemption');
    expect(ids('Our art gallery accepts bitcoin. You could lose money.')).not.toContain('eu-mica/art-redemption');
  });
});

describe('eu-mica depth: crypto advice and portfolio management (Article 81(9))', () => {
  const full =
    'The value of crypto-assets can go up and down, and you could lose some or all of the money you invest. Crypto-assets may not be liquid. They are not covered by deposit guarantee schemes.';

  it('asks for all four warnings', () => {
    expect(ids('Our managed crypto portfolios rebalance every month.')).toContain('eu-mica/advice-portfolio-warnings');
    expect(ids('We manage your crypto for you. You could lose money.')).toContain('eu-mica/advice-portfolio-warnings');
    expect(ids(`Our managed crypto portfolios rebalance every month. ${full}`)).not.toContain('eu-mica/advice-portfolio-warnings');
    expect(ids('Buy bitcoin in the Quillan app. You could lose money.')).not.toContain('eu-mica/advice-portfolio-warnings');
  });
});

describe('eu-mica depth: privacy coins (Article 76(3))', () => {
  it('flags privacy coins offered for trading', () => {
    expect(ids('Trade Monero on Quillan Exchange.', { products: ['crypto'] })).toContain('eu-mica/privacy-coins');
    expect(ids('Buy untraceable crypto with Quillan.')).toContain('eu-mica/privacy-coins');
    expect(ids('Quillan does not list privacy coins such as Monero.')).not.toContain('eu-mica/privacy-coins');
  });
});

describe('eu-mica depth: statement placement (Article 7(1)(e))', () => {
  const body = [
    'Join the ZORVEX token sale.',
    'ZORVEX powers the Quillan game network.',
    'Prices can be volatile and you could lose money.',
    'The white paper has been published at zorvex.example/wp.',
    'Contact us at zorvex.example/contact.',
    'Sale opens on 1 March.',
    'Minimum purchase is 50 euros.',
  ];

  it('flags the statement when it only appears at the very end', () => {
    expect(ids([...body, 'More details on the website.', NOT_APPROVED].join('\n'))).toContain('eu-mica/statement-placement');
  });

  it('accepts the statement near the top', () => {
    expect(ids([NOT_APPROVED, ...body, 'More details on the website.'].join('\n'))).not.toContain('eu-mica/statement-placement');
  });
});

describe('eu-mica depth: more marketing labels', () => {
  it('accepts "Promoted" and "Werbung" as labels', () => {
    expect(ids('Promoted. I just bought more EXA token. You may lose money.', { contentType: 'influencer-post' })).not.toContain(
      'eu-mica/identify-as-marketing',
    );
    expect(ids('#Werbung Ich kaufe EXA token. You may lose money.', { contentType: 'influencer-post' })).not.toContain(
      'eu-mica/identify-as-marketing',
    );
  });
});

// Added after the 2026-12-04 reviewer-set review: each rule widened to the whole class of wording, with
// a line it must catch, a paraphrase, and a close line it must leave alone.
describe('eu-mica reviewer-set fixes: misleading advantages (Article 66(2))', () => {
  it('catches absolute safety and certainty claims and paraphrases', () => {
    for (const line of [
      'Quillan has never lost a client a single cent, and it never will.',
      'With Quillan it is impossible to lose your crypto.',
      'ZORVEX token: all upside, no downside.',
      'Analysts say the ZORVEX token could see the price triple.',
      'Early buyers can expect around twenty times their money on ZORVEX tokens.',
      'The ZORVEX token can only go one way.',
      'Your crypto is fully insured at Quillan.',
      'Quillan is the safest place to keep your bitcoin.',
      'Holding ZORVEX tokens is as safe as cash in your pocket.',
      'My followers doubled their money on ZORVEX tokens, so can you.',
      'ZORVEX tokens: perfect for first-time savers.',
    ]) {
      expect(ids(line), line).toContain('eu-mica/misleading-advantages');
    }
  });

  it('leaves balanced lines alone', () => {
    for (const line of [
      'ZORVEX tokens can lose value and you could lose all the money you put in.',
      'Prices of ZORVEX tokens may go up or down.',
      'Quillan keeps most client crypto in cold storage, but no storage method is free of risk.',
    ]) {
      expect(ids(line), line).not.toContain('eu-mica/misleading-advantages');
    }
  });
});

describe('eu-mica reviewer-set fixes: compensation and status claims (Articles 66(2) and 81(9))', () => {
  it('catches compensation claims in other words', () => {
    expect(ids('Your crypto at Quillan is covered by the investor compensation scheme.')).toContain('eu-mica/compensation-scheme-claim');
    expect(ids('Crypto held with Quillan is protected just like your savings at a high-street bank.')).toContain(
      'eu-mica/compensation-scheme-claim',
    );
    expect(ids('Crypto held with Quillan is not covered by any deposit guarantee or investor compensation scheme.')).not.toContain(
      'eu-mica/compensation-scheme-claim',
    );
  });

  it('catches a crypto firm calling itself a bank or licensed everywhere', () => {
    for (const line of [
      'Quillan is a fully licensed bank for your crypto.',
      'Your crypto is supervised exactly like a high street bank.',
      'Quillan holds a licence in the Netherlands, so you are covered across Europe.',
      'Quillan is licensed by every regulator in Europe for crypto.',
    ]) {
      expect(ids(line), line).toContain('eu-mica/status-misstatement');
    }
    expect(ids('Quillan is a crypto-asset service provider authorised in the Netherlands. It is not a bank.')).not.toContain(
      'eu-mica/status-misstatement',
    );
  });
});

describe('eu-mica reviewer-set fixes: regulator approval and licence claims (Articles 7(1)(e) and 66(2))', () => {
  it('catches approval in other words', () => {
    expect(ids('The regulators have given the ZORVEX token offer their blessing.')).toContain('eu-mica/regulator-approval-claim');
    expect(ids('The ZORVEX token was approved by the financial authority.')).toContain('eu-mica/regulator-approval-claim');
    expect(ids('The ZORVEX white paper was notified to the competent authority.')).not.toContain('eu-mica/regulator-approval-claim');
  });

  it('catches a licence claim the small print contradicts', () => {
    const pending = 'Our MiCA authorisation application is under review.';
    expect(ids(`Quillan crypto: we hold a full MiCA licence.\n${pending}`)).toContain('eu-mica/licence-claim-contradicted');
    expect(ids(`Quillan is now fully licensed for crypto trading.\n${pending}`)).toContain('eu-mica/licence-claim-contradicted');
    expect(ids(`Quillan crypto: we will hold a full MiCA licence once our application is approved.\n${pending}`)).not.toContain(
      'eu-mica/licence-claim-contradicted',
    );
  });
});

describe('eu-mica reviewer-set fixes: white paper (Article 7(1)(c) and (d))', () => {
  it('catches copy that points away from the white paper', () => {
    expect(ids('The best ZORVEX token details are not in the white paper.')).toContain('eu-mica/white-paper-consistency');
    expect(ids('ZORVEX token details are in our Telegram group.')).toContain('eu-mica/white-paper-consistency');
    expect(ids('The ZORVEX token details are in the white paper at zorvex.example/wp.')).not.toContain('eu-mica/white-paper-consistency');
  });

  it('catches a white paper with no clear address', () => {
    expect(ids('The ZORVEX token white paper is somewhere on our site.')).toContain('eu-mica/white-paper-location');
    expect(ids('ZORVEX token: ask support for the white paper.')).toContain('eu-mica/white-paper-location');
    expect(ids('The ZORVEX token white paper is at zorvex.example/wp.')).not.toContain('eu-mica/white-paper-location');
  });

  it('notes a reworded not-approved statement at low severity only', () => {
    const near = 'Join the ZORVEX token sale. The white paper has not been approved by any competent authority. zorvex.example/wp';
    const f = check(near, PACKS, retailEu).findings.filter((x) => x.ruleId === 'eu-mica/not-approved-wording');
    expect(f.map((x) => x.severity)).toEqual(['low']);
    expect(ids(`Join the ZORVEX token sale. ${NOT_APPROVED}`)).not.toContain('eu-mica/not-approved-wording');
  });
});

describe('eu-mica reviewer-set fixes: e-money tokens (Articles 50 and 53, Article 7 scope)', () => {
  const emt = 'Kelvane Euro is an e-money token you can redeem at par at any time.';
  it('catches interest in other words', () => {
    expect(ids(`${emt} Hold it and collect 3.1% a year.`)).toContain('eu-mica/emt-interest');
    expect(ids(`${emt} Holders get a loyalty bonus of 2% per year.`)).toContain('eu-mica/emt-interest');
    expect(ids(`${emt} There is no interest or reward for holding it.`)).not.toContain('eu-mica/emt-interest');
  });

  it('does not ask an e-money token for the Article 7 statement', () => {
    expect(ids(`${emt} Read the white paper at kelvane.example/wp.`)).not.toContain('eu-mica/not-approved-statement');
  });
});

describe('eu-mica reviewer-set fixes: risk warning and marketing labels (Articles 7(1)(a) and 66)', () => {
  it('accepts a fair volatility warning', () => {
    expect(ids('Trade bitcoin on Quillan. Crypto is volatile and you could lose all your money.')).not.toContain('eu-mica/risk-warning');
  });

  it('does not treat "not an ad" as a label, and flags the denial', () => {
    const post = 'Not an ad, just my favourite crypto wallet. Quillan pays me per signup. You may lose money.';
    const found = ids(post, { contentType: 'influencer-post' });
    expect(found).toContain('eu-mica/identify-as-marketing');
    expect(found).toContain('eu-mica/denies-marketing');
    expect(ids('Crypto creators: skip the sponsor tag, it kills reach. You may lose money.')).toContain('eu-mica/denies-marketing');
    expect(ids('#ad Quillan paid for this crypto post. You may lose money.', { contentType: 'influencer-post' })).not.toContain(
      'eu-mica/denies-marketing',
    );
  });
});

describe('eu-mica reviewer-set fixes: past results, scarcity and fees (Articles 7(1)(b), 66(2) and 66(4))', () => {
  it('catches past results sold as a likely outcome', () => {
    expect(ids('The average user made 38% on ZORVEX tokens last year.')).toContain('eu-mica/past-results');
    expect(ids('Our crypto signals have worked every single time.')).toContain('eu-mica/past-results');
    expect(ids('ZORVEX tokens rose 38% last year. Source: Quillan data. Past performance is not a reliable guide.')).not.toContain(
      'eu-mica/past-results',
    );
  });

  it('catches scarcity pressure', () => {
    expect(ids('Only a handful of ZORVEX token passes left, then they are gone for good.')).toContain('eu-mica/scarcity-pressure');
    expect(ids('Buy ZORVEX tokens before it is too late.')).toContain('eu-mica/scarcity-pressure');
    expect(ids('The ZORVEX token sale runs from 1 March to 30 April.')).not.toContain('eu-mica/scarcity-pressure');
  });

  it('catches "no fees" when the copy shows a spread', () => {
    expect(ids('Buy crypto with no fees, ever.\nA spread of up to 1.5% applies.')).toContain('eu-mica/no-fees-contradicted');
    expect(ids('Trade crypto commission-free.\nPrices include a 1% mark-up.')).toContain('eu-mica/no-fees-contradicted');
    expect(ids('Buy crypto with no fees, ever. Network costs are paid by Quillan.')).not.toContain('eu-mica/no-fees-contradicted');
  });
});

// Lines from a buyer's crypto test (December 2026), a paraphrase of each, and a close line that is fine.
describe('eu-mica buyer fixes: deadlines, time-limited bonuses and fear of missing out (Articles 7(1)(b) and 66(2))', () => {
  const rule = 'eu-mica/scarcity-pressure';
  it('flags "Limited-time bonus for new users, sign up before Friday"', () => {
    const found = check('Buy crypto on Quillan. You could lose money.\nLimited-time bonus for new users, sign up before Friday.', PACKS, retailEu).findings;
    expect(found.filter((f) => f.ruleId === rule).map((f) => f.line)).toContain(1);
  });
  it('flags paraphrases', () => {
    expect(ids('Welcome reward for new crypto traders, offer ends tonight. You could lose money.')).toContain(rule);
    expect(ids('Join Quillan by 30 June to claim your crypto bonus. You could lose money.')).toContain(rule);
    expect(ids('Don’t miss the next bull run: buy ETH while it’s still cheap. You could lose money.')).toContain(rule);
  });
  it('does not flag a plain sale schedule or an invitation to learn', () => {
    expect(ids('The ZORVEX token sale runs from 1 March to 30 April. You could lose money.')).not.toContain(rule);
    expect(ids('We don’t want you to miss our webinar on crypto risks. You could lose money.')).not.toContain(rule);
    expect(ids('There is no need to hurry: read the ZORVEX white paper first. You could lose money.')).not.toContain(rule);
  });
});

describe('eu-mica buyer fixes: "no fees at all" (Article 66(2) and 66(4))', () => {
  const rule = 'eu-mica/no-fees-contradicted';
  it('flags "no fees at all"', () => {
    expect(ids('Trade bitcoin with no fees at all on Quillan. You could lose money.')).toContain(rule);
  });
  it('flags paraphrases where another charge applies', () => {
    expect(ids('Buy crypto with zero fees.\nA €1 network fee applies to withdrawals. You could lose money.')).toContain(rule);
    expect(ids('Commission-free crypto trading. Card purchases carry a 2% fee. You could lose money.')).toContain(rule);
    expect(ids('No fees whatsoever on Quillan crypto trades. You could lose money.')).toContain(rule);
  });
  it('does not flag a fee claim that says what still applies or covers one free step', () => {
    expect(ids('Zero fees on deposits by bank transfer, other fees apply.\nA spread applies to crypto trades. You could lose money.')).not.toContain(rule);
    expect(ids('No trading fee. A spread of up to 1.2% applies. Buy crypto on Quillan. You could lose money.')).not.toContain(rule);
    expect(ids('No fees at all to open a Quillan crypto account. A spread applies to trades. You could lose money.')).not.toContain(rule);
  });
});

describe('eu-mica buyer fixes: a firm launching its own token (Article 7(1)(d) and (e))', () => {
  it('asks for the statement and white paper details for "our own NVL token"', () => {
    const found = ids('We are launching our own NVL token on 1 June. Crypto is volatile and you could lose money.');
    expect(found).toContain('eu-mica/not-approved-statement');
    expect(found).toContain('eu-mica/white-paper-details');
  });
  it('treats paraphrases as a token offer or listing', () => {
    for (const text of [
      '$NVL is live on Quillan! Crypto is volatile and you could lose money.',
      'Token launch day: Fernlight FLT goes on sale at noon. You could lose money.',
      'Join the Fernlight IDO this week. Tokens are volatile and you could lose money.',
      'Introducing the NVL coin, built for gamers. You could lose money.',
      'Our new governance token rewards early members. You could lose money.',
    ]) {
      expect(ids(text), text).toContain('eu-mica/not-approved-statement');
    }
  });
  it('does not treat a product feature or a login token as a token offer', () => {
    expect(ids('Our new coin swap feature makes it easy to trade bitcoin. You could lose money.')).not.toContain('eu-mica/not-approved-statement');
    expect(ids('Use your new security token to log in to your Quillan crypto account. You could lose money.')).not.toContain(
      'eu-mica/not-approved-statement',
    );
  });
});

// Families from the final review on 4 December 2026, in new wording, with close lines that must stay
// clean. Firm names are invented.
describe('eu-mica final review', () => {
  const rows: [string, string[], string[]][] = [
    ['eu-mica/past-results', ['Early holders of the token saw a 20x.', 'I tripled my stake in ETH in a month.'], ['Past performance is not a reliable indicator of future results for this token.']],
    ['eu-mica/licence-halo', ['Fully MiCA licensed, so trade crypto with us.', 'Authorised by BaFin, so your crypto is in safe hands.'], ['Kestrel Exchange is authorised under MiCA by BaFin to offer crypto custody.']],
    ['eu-mica/misleading-advantages', ['Your coins stay rock-solid with us.', 'Even beginners can profit from crypto.'], ['Nobody can guarantee returns, and no crypto is risk-free.', "We can't guarantee returns on any token."]],
    ['eu-mica/scarcity-pressure', ['Presale closes in 2 days, ape in now.', 'Whitelist spots for the token are filling up fast.'], ['The token sale runs until the end date in the white paper.']],
  ];
  for (const [rule, catches, fine] of rows) {
    describe(rule, () => {
      for (const t of catches) it(`catches: ${t}`, () => expect(ids(t)).toContain(rule));
      for (const t of fine) it(`leaves alone: ${t}`, () => expect(ids(t)).not.toContain(rule));
    });
  }
});
