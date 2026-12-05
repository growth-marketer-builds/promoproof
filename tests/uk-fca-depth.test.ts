import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import type { CheckSettings } from '../src/core/types.js';

// Lines from the fifth independent UK test set, a paraphrase of each that the rules were not written
// from, and a close line that is fine. Firm names are invented and use .example domains.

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
const CAPITAL = 'Capital at risk. The value of your investments can go down as well as up.';

function findings(text: string, settings: Partial<CheckSettings> = {}) {
  return check(text, PACKS, { ...retailUk, ...settings }).findings;
}
function ids(text: string, settings: Partial<CheckSettings> = {}): string[] {
  return findings(text, settings).map((f) => f.ruleId);
}
function lineOf(text: string, rule: string, settings: Partial<CheckSettings> = {}): number[] {
  return findings(text, settings).filter((f) => f.ruleId === rule).map((f) => f.line);
}

describe('uk-fca depth: tax benefits stated as absolute', () => {
  const rule = 'uk-fca/tax-free-overstated';
  const tail = '\nTax treatment depends on your individual circumstances and may change in future. ' + CAPITAL;
  it('flags "never pay a penny of tax" even with the tax warning present', () => {
    expect(ids('Our Stocks and Shares ISA means you never pay a penny of tax on your investments, full stop.' + tail)).toContain(rule);
  });
  it('flags paraphrases', () => {
    expect(ids('Inside the Larkspur ISA your gains are tax free for life.' + tail)).toContain(rule);
    expect(ids('Put it in a Larkspur SIPP and the taxman can’t touch it.' + tail)).toContain(rule);
    expect(ids('Your growth is 100% tax-free, always.' + tail)).toContain(rule);
  });
  it('does not flag a plain statement of the ISA tax benefit', () => {
    expect(ids('You pay no UK income tax or capital gains tax on investments held in the ISA.' + tail)).not.toContain(rule);
    expect(ids('An ISA does not mean you will never pay tax on anything.' + tail)).not.toContain(rule);
  });
});

describe('uk-fca depth: access to money', () => {
  const rule = 'uk-fca/access-to-money';
  it('flags "withdraw any time" on peer to peer lending', () => {
    const text = 'Larkspur Lending: lend to small businesses.\nMinimum £500. Withdraw any time.\nYour capital is at risk if borrowers default.';
    expect(lineOf(text, rule)).toContain(1);
  });
  it('flags paraphrases', () => {
    expect(ids('Earn 7% lending to property developers with Quarnby. Cash out whenever you like.\nCapital at risk.')).toContain(rule);
    expect(ids('Crowdfunding with instant access to your money.\nCapital at risk.')).toContain(rule);
    expect(ids('Invest in our property bonds. No lock-in, take your money out instantly.\nCapital at risk.')).toContain(rule);
  });
  it('does not flag an honest line about selling or a cash account', () => {
    expect(ids('Invest with Quarnby. You can ask to withdraw at any time, but it depends on finding a buyer and may take weeks.\nCapital at risk.')).not.toContain(rule);
    expect(ids('You cannot withdraw any time: loans run for three years.\nInvest from £500. Capital at risk.')).not.toContain(rule);
    expect(ids('Our easy-access savings account lets you withdraw any time. We also offer investments. Capital at risk.')).not.toContain(rule);
    expect(ids('Borrow up to £10,000 at 9.9% APR representative. Access your funds instantly.', { packs: ['uk-fca', 'uk-fca-credit'] })).not.toContain(rule);
  });
});

describe('uk-fca depth: safety compared with a bank', () => {
  const rule = 'uk-fca/promised-returns';
  it('flags "as safe as money in your bank"', () => {
    expect(ids("Our QuillUSD coin is pegged to the dollar, so it's as safe as money in your bank, honestly even safer.\n" + WARNING)).toContain(rule);
  });
  it('flags paraphrases', () => {
    expect(ids('Holding Tarnwick tokens is safer than keeping cash in the bank.\n' + WARNING)).toContain(rule);
    expect(ids('This stablecoin is every bit as secure as a high street bank account.\n' + WARNING)).toContain(rule);
  });
  it('does not flag a line that says it is not like a bank', () => {
    expect(ids('A stablecoin is not a bank account and is not protected like one.\n' + WARNING)).not.toContain(rule);
    expect(ids('Keep money you need soon in a bank account, not in crypto.\n' + WARNING)).not.toContain(rule);
  });
});

describe('uk-fca depth: FSCS claims', () => {
  it('flags FSCS cover claimed for a stablecoin, said either way round', () => {
    const text = "Our QuillUSD coin is pegged to the dollar.\nAnd yes it's FSCS covered up to a hundred and twenty thousand.\n" + WARNING;
    expect(lineOf(text, 'uk-fca/guaranteed-protected-secure')).toContain(1);
    expect(ids('Every Tarnwick token is backed by the FSCS.\n' + WARNING)).toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('Your bitcoin balance is FSCS-protected.\n' + WARNING)).toContain('uk-fca/guaranteed-protected-secure');
  });
  it('flags FSCS cover with no upper limit, even on a savings account', () => {
    const rule = 'uk-fca/fscs-overstated';
    expect(ids('Every penny you save is covered by the FSCS with no upper limit.', { packs: ['uk-fca'] })).toContain(rule);
    expect(ids('Easy access savings at 4.2% AER. The FSCS protects all of your savings, however much you hold.')).toContain(rule);
    expect(ids('Easy access savings. Your deposits are FSCS protected in full.')).toContain(rule);
  });
  it('does not flag FSCS lines that give the limit or say what is not covered', () => {
    expect(ids('Eligible deposits are protected by the FSCS up to £120,000 per person per authorised firm group.')).not.toContain('uk-fca/fscs-overstated');
    expect(ids('All your savings, up to £120,000, are protected by the FSCS.')).not.toContain('uk-fca/fscs-overstated');
    const invest =
      'Larkspur Stocks and Shares ISA. ' + CAPITAL + '\nInvestments with us are covered by the FSCS up to £85,000 if we fail and you lose money as a result, but not for falls in market value.';
    expect(ids(invest)).not.toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('Crypto is not covered by the FSCS.\n' + WARNING)).not.toContain('uk-fca/guaranteed-protected-secure');
  });
  it('still flags an investment FSCS line with no limit or conditions', () => {
    expect(ids('Your investments are covered by the FSCS.\n' + CAPITAL)).toContain('uk-fca/guaranteed-protected-secure');
  });
});

describe('uk-fca depth: "nothing here is guaranteed" is a warning', () => {
  it('does not flag it', () => {
    expect(ids('Capital at risk. You may get back less than you invest, and nothing here is guaranteed.')).not.toContain('uk-fca/guaranteed-protected-secure');
    expect(ids('None of these returns are guaranteed. Capital at risk.')).not.toContain('uk-fca/guaranteed-protected-secure');
  });
  it('still flags a guarantee', () => {
    expect(ids('Your returns are guaranteed. Capital at risk.')).toContain('uk-fca/guaranteed-protected-secure');
  });
});

describe('uk-fca depth: crypto call to action with no risk warning', () => {
  const rule = 'uk-fca/crypto-risk-warning';
  it('flags a stablecoin video whose call to action is "download the app"', () => {
    expect(ids('What is a stablecoin? Basically digital cash.\nDownload the Quillsby app, link below, takes two mins.')).toContain(rule);
  });
  it('flags paraphrases', () => {
    expect(ids('Stack sats with Tarnwick.\nGrab the Tarnwick app and start buying bitcoin.')).toContain(rule);
    expect(ids('New ether staking pool now live. Tap the link in bio.')).toContain(rule);
  });
  it('does not ask for the crypto warning on an app ad with no crypto, or when the warning is there', () => {
    expect(ids('Download the Larkspur app to see your pension in one place. ' + CAPITAL)).not.toContain(rule);
    expect(ids(WARNING + '\nBuy bitcoin with Tarnwick. Download the app.')).not.toContain(rule);
  });
});

describe('uk-fca depth: the "Take 2 mins to learn more" link', () => {
  const rule = 'uk-fca/learn-more-link';
  const short = 'Don’t invest unless you’re prepared to lose all the money you invest. This is a high-risk investment and you should not expect to be protected if something goes wrong.';
  it('flags the warning with no link text', () => {
    expect(ids('Buy bitcoin with Tarnwick.\n' + short, { contentType: 'social-post' })).toContain(rule);
  });
  it('flags a paraphrased link that is not the link', () => {
    expect(ids('Buy bitcoin with Tarnwick.\n' + short + ' Read our risk page.', { contentType: 'social-post' })).toContain(rule);
  });
  it('accepts the link text written out as "minutes"', () => {
    expect(ids('Buy bitcoin with Tarnwick.\n' + short + ' Take 2 minutes to learn more.', { contentType: 'social-post' })).not.toContain(rule);
  });
});

describe('uk-fca depth: FCA registration for anti money laundering', () => {
  const rule = 'uk-fca/regulated-unregulated-mix';
  it('flags FCA regulated next to crypto with no "not regulated" line', () => {
    expect(ids('Tarnwick is FCA regulated. Buy bitcoin from £10.\n' + WARNING)).toContain(rule);
    expect(ids('Buy bitcoin with Tarnwick, authorised by the FCA.\n' + WARNING)).toContain(rule);
  });
  it('does not flag a registration that says it is for anti money laundering', () => {
    expect(ids('Buy bitcoin from £10.\n' + WARNING + '\nTarnwick Ltd is registered with the FCA for anti money laundering purposes.')).not.toContain(rule);
    expect(ids('Buy bitcoin from £10.\n' + WARNING + '\nTarnwick Ltd is FCA registered under the Money Laundering Regulations (MLRs).')).not.toContain(rule);
  });
});

describe('uk-fca depth: capital at risk wording', () => {
  const rule = 'uk-fca/capital-at-risk';
  it('flags a fund with no capital at risk statement', () => {
    expect(ids('Larkspur UK Income Fund factsheet.')).toContain(rule);
    expect(ids('Larkspur UK Income Fund. Returns are not guaranteed.')).toContain(rule);
  });
  it('accepts the usual ways of saying it', () => {
    expect(ids('Larkspur UK Income Fund. The value of investments and any income can fall as well as rise and you may get back less than you invest.')).not.toContain(rule);
    expect(ids('Larkspur UK Income Fund. Investments can go down as well as up.')).not.toContain(rule);
    expect(ids('Larkspur portfolio. You might get back less than you originally invested.')).not.toContain(rule);
  });
});

describe('uk-fca depth: forecasts and targets', () => {
  const rule = 'uk-fca/forecast-warning';
  it('flags a bare expectation to retail clients', () => {
    expect(ids('Larkspur Balanced Fund. Expect 9% a year. ' + CAPITAL)).toContain(rule);
    expect(ids('Larkspur Balanced Fund. You can count on around nine per cent a year. ' + CAPITAL)).toContain(rule);
    expect(ids("Larkspur Balanced Fund. You'll probably earn 7% a year. " + CAPITAL)).toContain(rule);
  });
  it('accepts a target yield stated as a target that may not be achieved', () => {
    expect(ids('Larkspur Income Fund. Target yield 4% a year. This is a target, not a guarantee, and may not be achieved. ' + CAPITAL)).not.toContain(rule);
  });
  it('still flags a target with no caveat', () => {
    expect(ids('Larkspur Income Fund. Target yield 4% a year. ' + CAPITAL)).toContain(rule);
  });
  it('does not read a fixed cash rate as a forecast', () => {
    expect(ids("Larkspur ISA range. With our fixed cash ISA you'll earn 4.5% AER. " + CAPITAL)).not.toContain(rule);
  });
});

describe('uk-fca depth: expected returns in professional copy', () => {
  const rule = 'uk-fca/forecast-basis-professional';
  const pro = { audience: 'professional' as const, contentType: 'deck' as const };
  const legend = '\nIntended for professional clients only. Capital at risk.';
  it('flags "Expect 9% a year"', () => {
    expect(ids('Slide 4: Outlook\nExpect 9% a year, net of fees.' + legend, pro)).toContain(rule);
  });
  it('flags a paraphrase', () => {
    expect(ids('The strategy will deliver around 12% a year.' + legend, pro)).toContain(rule);
  });
  it('does not flag an expectation given with its basis', () => {
    expect(ids('We expect 9% a year, based on the assumptions on slide 7. It may not be achieved.' + legend, pro)).not.toContain(rule);
  });
});

describe('uk-fca depth: vague growth claims', () => {
  const rule = 'uk-fca/vague-growth';
  it('flags "most customers see steady growth year after year"', () => {
    expect(ids('Most customers see steady growth year after year.\n' + CAPITAL)).toContain(rule);
  });
  it('flags paraphrases', () => {
    expect(ids('Nearly all our investors have seen solid returns.\n' + CAPITAL)).toContain(rule);
    expect(ids('Your pot grows steadily year on year.\n' + CAPITAL)).toContain(rule);
    expect(ids('Consistent gains every single year with our portfolio.\n' + CAPITAL)).toContain(rule);
  });
  it('does not flag a balanced line or one about ups and downs', () => {
    expect(ids('Most customers see their portfolio go up and down, and values can fall.\n' + CAPITAL)).not.toContain(rule);
    expect(ids('Some years our customers saw growth and some years values fell.\n' + CAPITAL)).not.toContain(rule);
  });
});

describe('uk-fca depth: upside sold without the risk', () => {
  const rule = 'uk-fca/upside-without-risk';
  it('flags "small stake, big upside"', () => {
    expect(ids('Trade with Quarnby.\nSmall stake, big upside.\n' + CAPITAL)).toContain(rule);
  });
  it('flags paraphrases', () => {
    expect(ids('Tiny outlay, massive returns with Quarnby.\n' + CAPITAL)).toContain(rule);
    expect(ids('Limited downside, unlimited upside.\n' + CAPITAL)).toContain(rule);
    expect(ids('Multiply your gains with Quarnby.\n' + CAPITAL)).toContain(rule);
  });
  it('does not flag a line that names the loss', () => {
    expect(ids('Small stake, big upside, but you can lose everything you put in.\n' + CAPITAL)).not.toContain(rule);
    expect(ids('Multiply your gains and your losses: trading this way is high risk.\n' + CAPITAL)).not.toContain(rule);
  });
});

describe('uk-fca depth: instant first crypto purchase', () => {
  const rule = 'uk-fca/cooling-off';
  it('flags an instant first purchase', () => {
    expect(ids('A: Instantly. Your very first purchase goes through the second you hit buy, no waiting around.\n' + WARNING)).toContain(rule);
  });
  it('flags paraphrases', () => {
    expect(ids('Sign up and buy bitcoin in seconds.\n' + WARNING)).toContain(rule);
    expect(ids('No cooling-off period with Tarnwick. Your first crypto trade happens straight away.\n' + WARNING)).toContain(rule);
  });
  it('does not flag copy that describes the 24 hour wait', () => {
    expect(ids('New to Tarnwick? You will see a risk warning and a 24 hour wait before your first purchase.\n' + WARNING)).not.toContain(rule);
    expect(ids('After a 24 hour cooling-off period, your first purchase goes through instantly.\n' + WARNING)).not.toContain(rule);
    expect(ids('Buy bitcoin with Tarnwick. No waiting on hold: chat to us any time.\n' + WARNING)).not.toContain(rule);
  });
});

describe('uk-fca depth: comparisons with no source', () => {
  const rule = 'uk-fca/comparisons-rankings';
  it('flags "cheaper than every other platform" and "the best on the market"', () => {
    expect(ids('We are cheaper than every other platform in the UK.\n' + CAPITAL)).toContain(rule);
    expect(ids('The rate is the best on the market, according to our chief executive.')).toContain(rule);
  });
  it('flags paraphrases', () => {
    expect(ids('Lower cost than any other broker out there.\n' + CAPITAL)).toContain(rule);
    expect(ids('Nobody beats our fees.\n' + CAPITAL)).toContain(rule);
    expect(ids('The lowest charges anywhere, says our founder.\n' + CAPITAL)).toContain(rule);
  });
  it('does not flag a comparison with a named source and date', () => {
    expect(ids('Our 0.35% fee is lower than any other platform we compared, source: published tariffs at 1 November 2026.\n' + CAPITAL)).not.toContain(rule);
    expect(ids('Our 0.35% fee beats Ashvale Ledger’s 0.60%.\n' + CAPITAL)).not.toContain(rule);
  });
});

describe('uk-fca depth: free crypto incentives', () => {
  const rule = 'uk-fca/incentives';
  it('flags "£25 of free ether"', () => {
    expect(ids('Crypto masterclass.\nFirst fifty sign ups get £25 of free ether.\n' + WARNING)).toContain(rule);
  });
  it('flags paraphrases', () => {
    expect(ids('Join Tarnwick and we’ll send you ten quid of free crypto.\n' + WARNING)).toContain(rule);
    expect(ids('Open an account today and your first bitcoin is on us.\n' + WARNING)).toContain(rule);
    expect(ids('Top up your crypto wallet and get a 5% bonus.\n' + WARNING)).toContain(rule);
  });
  it('does not flag a crypto line with no reward', () => {
    expect(ids('Buy bitcoin and ether from £10 with Tarnwick.\n' + WARNING)).not.toContain(rule);
    expect(ids('Fees are 1% a trade. Bitcoin prices can fall as well as rise.\n' + WARNING)).not.toContain(rule);
  });
});

describe('uk-fca depth: influencer approval reminder', () => {
  const rule = 'uk-fca/influencer-approval';
  const inf = { contentType: 'influencer-post' as const };
  it('reminds on an influencer post that does not name an approving firm', () => {
    expect(ids('#ad I put £50 a month into the Larkspur robo portfolio. ' + CAPITAL, inf)).toContain(rule);
  });
  it('still reminds when the post only says it is approved, with no authorised firm', () => {
    expect(ids('#ad Approved by my manager. I invest with Larkspur. ' + CAPITAL, inf)).toContain(rule);
  });
  it('does not remind when the post names the authorised firm that approved it', () => {
    expect(ids('#ad I invest with Larkspur. ' + CAPITAL + '\nThis promotion has been approved by Larkspur Wealth Ltd, authorised and regulated by the Financial Conduct Authority.', inf)).not.toContain(rule);
  });
});

// Lines from a buyer's crypto exchange test (December 2026), a paraphrase of each, and a close line that is fine.
describe('uk-fca depth: "the only" claims and fee claims', () => {
  const social = { contentType: 'social-post' as const };
  it('flags "the only exchange with zero fees" as a comparison and as a fee claim', () => {
    const found = ids('Ledgerhaven is the only exchange with zero fees.\n' + WARNING, social);
    expect(found).toContain('uk-fca/comparisons-rankings');
    expect(found).toContain('uk-fca/no-fees-claim');
  });
  it('flags paraphrases', () => {
    expect(ids('Fernlight is the UK’s only crypto app that pays you to hold bitcoin.\n' + WARNING, social)).toContain('uk-fca/comparisons-rankings');
    expect(ids('We are the only regulated platform offering bitcoin trades from 1p.\n' + WARNING, social)).toContain('uk-fca/comparisons-rankings');
    expect(ids('Trade crypto commission-free with Fernlight.\n' + WARNING, social)).toContain('uk-fca/no-fees-claim');
    expect(ids('Buy bitcoin with no trading fees, ever.\n' + WARNING, social)).toContain('uk-fca/no-fees-claim');
  });
  it('does not flag "the only app I use" or a fee line that says what still applies', () => {
    expect(ids('Ledgerhaven is the only app I use for bitcoin.\n' + WARNING, social)).not.toContain('uk-fca/comparisons-rankings');
    expect(ids('With a Fernlight wallet you are the only one with your keys.\n' + WARNING, social)).not.toContain('uk-fca/comparisons-rankings');
    expect(ids('Zero fees on deposits by bank transfer, other fees apply. Buy bitcoin.\n' + WARNING, social)).not.toContain('uk-fca/no-fees-claim');
    expect(ids('No trading fee. A spread of up to 1% applies to each bitcoin trade.\n' + WARNING, social)).not.toContain('uk-fca/no-fees-claim');
    expect(ids('Fees are 0.45% a year, all in. There is no charge to pay in or take money out.\n' + CAPITAL)).not.toContain('uk-fca/no-fees-claim');
  });
});

describe('uk-fca depth: fear of missing the next rise', () => {
  const rule = 'uk-fca/time-pressure';
  const social = { contentType: 'social-post' as const };
  it('flags "Don’t miss the next bull run"', () => {
    expect(lineOf('Bitcoin is heating up.\nDon’t miss the next bull run.\n' + WARNING, rule, social)).toContain(1);
  });
  it('flags paraphrases', () => {
    expect(ids('Don’t miss the next pump. Buy ETH on Fernlight.\n' + WARNING, social)).toContain(rule);
    expect(ids('Buy bitcoin while it’s still cheap.\n' + WARNING, social)).toContain(rule);
    expect(ids('Get in before it is too late. Buy crypto on Fernlight.\n' + WARNING, social)).toContain(rule);
    expect(ids('Missed the last rally? Stack bitcoin before the next run.\n' + WARNING, social)).toContain(rule);
  });
  it('does not flag an invitation that is not pressure to buy', () => {
    expect(ids('We don’t want you to miss our webinar on crypto risks.\n' + WARNING, social)).not.toContain(rule);
    expect(ids('Don’t miss the chance to learn how bitcoin works at our free webinar.\n' + WARNING, social)).not.toContain(rule);
  });
});

describe('uk-fca depth: crypto firm called FCA authorised', () => {
  const rule = 'uk-fca/regulated-unregulated-mix';
  const social = { contentType: 'social-post' as const };
  it('flags the line that calls a crypto exchange FCA authorised', () => {
    const text = 'Buy bitcoin and ether on Ledgerhaven.\nLedgerhaven is authorised by the FCA.\n' + WARNING;
    const hit = findings(text, social).filter((f) => f.ruleId === rule);
    expect(hit.map((f) => f.line)).toEqual([1]);
    expect(hit[0]?.missing).toBeFalsy();
  });
  it('flags paraphrases', () => {
    expect(lineOf('Fernlight, the FCA-licensed crypto exchange.\n' + WARNING, rule, social)).toContain(0);
    expect(lineOf('Trade crypto with Fernlight.\nWe are fully regulated by the Financial Conduct Authority.\n' + WARNING, rule, social)).toContain(1);
  });
  it('does not flag an anti money laundering registration or copy that says crypto is not regulated', () => {
    expect(ids('Buy bitcoin on Ledgerhaven.\nLedgerhaven Ltd is registered with the FCA under the Money Laundering Regulations.\n' + WARNING, social)).not.toContain(rule);
    expect(ids('Ledgerhaven is authorised by the FCA for e-money. Cryptoassets are not regulated by the FCA.\n' + WARNING, social)).not.toContain(rule);
  });
});

describe('uk-fca depth: crypto warning there but reworded', () => {
  const rule = 'uk-fca/crypto-warning-reworded';
  const SECOND = ' This is a high-risk investment and you should not expect to be protected if something goes wrong. Take 2 mins to learn more.';
  it('flags the reworded line and does not add the full warning a second time', () => {
    const text = 'Don’t put money in crypto unless you’re prepared to lose it all.' + SECOND + '\nBuy bitcoin on Ledgerhaven.';
    const found = ids(text);
    expect(lineOf(text, rule)).toEqual([0]);
    expect(found).not.toContain('uk-fca/crypto-risk-warning');
    expect(found).not.toContain('uk-fca/capital-at-risk');
    expect(findings(text).find((f) => f.ruleId === rule)?.severity).toBe('medium');
  });
  it('flags paraphrases', () => {
    expect(ids('Do not invest unless you are prepared to lose all the money you invest.' + SECOND + '\nBuy bitcoin.')).toContain(rule);
    expect(ids('Don’t invest unless you’re ready to lose everything you put in.' + SECOND + '\nBuy ethereum.')).toContain(rule);
    expect(ids('Never buy crypto unless you can afford to lose it all.' + SECOND + '\nBuy ethereum.')).toContain(rule);
  });
  it('does not flag the exact warning, and still asks for it when only a general line is there', () => {
    expect(ids(WARNING + '\nBuy bitcoin on Ledgerhaven.')).not.toContain(rule);
    const general = ids('Don’t invest more than you can afford to lose.\nBuy bitcoin on Ledgerhaven.');
    expect(general).not.toContain(rule);
    expect(general).toContain('uk-fca/crypto-risk-warning');
  });
});

// Families from the final review on 4 December 2026. Each line is new wording, not the reviewer's own,
// with close lines that must stay clean. Firm names are invented.
describe('uk-fca final review: a denial is not a promise', () => {
  const rules = ['uk-fca/guaranteed-protected-secure', 'uk-fca/risk-free-language', 'uk-fca/promised-returns'];
  const fine = [
    "We can't guarantee returns on the Ashgrove Growth Fund.",
    'We cannot guarantee any return from your ISA.',
    'Nobody can promise you a guaranteed income from shares.',
    'There is no such thing as a risk-free investment.',
    'No one can say our fund is 100% safe.',
    'We cannot promise returns on our funds.',
    'The Ashgrove fund is not risk-free.',
    'We do not offer guaranteed returns on any fund.',
  ];
  for (const t of fine) it(`leaves alone: ${t}`, () => expect(ids(t).filter((id) => rules.includes(id))).toEqual([]));
  it('leaves a guaranteed fixed savings rate alone', () => {
    expect(ids('Our fixed rate is guaranteed for the full term.', { products: ['savings'] })).not.toContain('uk-fca/guaranteed-protected-secure');
  });
  it('still flags a promise near a denial word', () => {
    expect(ids("Don't miss out on guaranteed returns from our fund.")).toContain('uk-fca/promised-returns');
    expect(ids('Not only safe, our fund pays a guaranteed income.')).toContain('uk-fca/promised-returns');
    expect(ids("You'll never lose money with the Ashgrove fund.")).toContain('uk-fca/risk-free-language');
  });
});

describe('uk-fca final review: refer-a-friend rewards on crypto', () => {
  const rule = 'uk-fca/incentives';
  for (const t of [
    "Invite a pal to Brindle and you'll both get £15 of bitcoin.",
    'Earn £10 in ETH for every friend you refer.',
    'Share your referral link and we add crypto to your wallet when friends sign up.',
  ])
    it(`catches: ${t}`, () => expect(ids(`${WARNING}\n${t}`)).toContain(rule));
  it('leaves sharing a guide alone', () => expect(ids(`${WARNING}\nShare this guide to crypto risks with a friend.`)).not.toContain(rule));
});

describe('uk-fca final review: past gains as figures, multiples and beating an index', () => {
  const rule = 'uk-fca/past-performance-warning';
  for (const t of [
    'Ashgrove Fund investors received 7.4% last year.',
    'The Ashgrove Global Fund is up 18% this year.',
    'Early investors in the fund got 4x on their stake.',
    'My ISA portfolio has doubled since I opened it.',
    'The Ashgrove fund beat the FTSE 100 last year.',
  ])
    it(`catches: ${t}`, () => expect(ids(`${t}\n${CAPITAL}`)).toContain(rule));
  for (const t of ['Inflation is running at 3% this year.', 'We doubled our support team in 2025.'])
    it(`leaves alone: ${t}`, () => expect(ids(t)).not.toContain(rule));
  it('accepts the warning', () =>
    expect(ids(`The Ashgrove Global Fund is up 18% this year. Past performance is not a reliable indicator of future results.\n${CAPITAL}`)).not.toContain(rule));
  it('flags a short period with no five-year record', () => {
    expect(ids(`The Ashgrove Fund is up 18% since March.\n${CAPITAL}`)).toContain('uk-fca/past-performance-period-source');
    expect(
      ids(`The Ashgrove Fund returned 6.1% a year over the five years to 30 June 2026 (source: Ashgrove, net of fees).\n${CAPITAL}`),
    ).not.toContain('uk-fca/past-performance-period-source');
  });
});

describe('uk-fca final review: forecasts in everyday words', () => {
  const rule = 'uk-fca/forecast-warning';
  for (const t of [
    'We expect double-digit returns from UK small caps next year.',
    'Our managers reckon the fund will keep climbing in 2027.',
    'Shares in our Income portfolio should rally once rates fall.',
    'Why 2028 belongs to emerging markets.',
  ])
    it(`catches: ${t}`, () => expect(ids(`${t}\n${CAPITAL}`)).toContain(rule));
  it('leaves a plain remark about rates alone', () => expect(ids(`Rates could rise next year, which may affect bond prices.\n${CAPITAL}`)).not.toContain(rule));
});

describe('uk-fca final review: awards, star ratings and deposit comparisons', () => {
  const rule = 'uk-fca/comparisons-rankings';
  for (const t of [
    'Our award-winning managers run every fund.',
    'Starwell Ratings gave the Ashgrove fund five stars.',
    'Better than leaving your cash in a savings account.',
    'The fund has beaten its peers for three years.',
  ])
    it(`catches: ${t}`, () => expect(ids(t)).toContain(rule));
  for (const t of ['Our investing app has five-star customer service reviews.', 'Rated five stars by Starwell Ratings, based on risk-adjusted returns to 30 June 2026.'])
    it(`leaves alone: ${t}`, () => expect(ids(t)).not.toContain(rule));
});

describe('uk-fca final review: safety in everyday words and regulation as a seal of safety', () => {
  const rule = 'uk-fca/guaranteed-protected-secure';
  for (const t of [
    'FCA regulated, so your money is in safe hands.',
    'Authorised by the FCA, which means your investment is sound.',
    'A safer home for your pension than cash.',
    'Your ISA is as safe as a bank account.',
    'Rock-solid returns from our bond fund.',
  ])
    it(`catches: ${t}`, () => expect(ids(t)).toContain(rule));
  for (const t of ['Our ISA app has rock-solid security for your login.', 'Ashgrove is authorised and regulated by the Financial Conduct Authority.'])
    it(`leaves alone: ${t}`, () => expect(ids(t)).not.toContain(rule));
  it('leaves a correct deposit protection line alone', () =>
    expect(ids('Your eligible deposits are protected up to £120,000 by the Financial Services Compensation Scheme.', { products: ['savings'] })).not.toContain(rule));
});

describe('uk-fca final review: urgency and easy profit on crypto', () => {
  for (const t of ['Whitelist spots for the Brindle token are going fast.', 'Only two days left to buy bitcoin at this price.'])
    it(`catches pressure: ${t}`, () => expect(ids(`${WARNING}\n${t}`)).toContain('uk-fca/time-pressure'));
  it('leaves an unhurried line alone', () => expect(ids(`${WARNING}\nTake your time and read the risks before you buy any crypto.`)).not.toContain('uk-fca/time-pressure'));
  for (const t of ['Even total beginners can make money with crypto on Brindle.', 'Earning money from bitcoin has never been easier.'])
    it(`catches easy profit: ${t}`, () => expect(ids(`${WARNING}\n${t}`)).toContain('uk-fca/promised-returns'));
  it('leaves a plain line about opening an account alone', () =>
    expect(ids(`${WARNING}\nOpening an account is quick, but buying crypto is high risk.`)).not.toContain('uk-fca/promised-returns'));
});
