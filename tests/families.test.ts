import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import type { CheckSettings, Product } from '../src/core/types.js';

// Wording families (packs/families/families.yaml) are built from parts, not phrases, and every pack
// that has a rule for the family reads them. Each family below has the lines a reviewer's fresh set
// slipped past the rules, new lines written for this test, and close lines that must stay quiet.
// Firm and token names are invented.

const COUNTRY: Record<string, string> = {
  'uk-fca': 'GB',
  'uk-fca-credit': 'GB',
  'us-sec': 'US',
  'us-finra': 'US',
  'us-credit': 'US',
  'eu-mica': 'FR',
  'au-asic': 'AU',
  'sg-mas': 'SG',
  'hk-sfc': 'HK',
  'ca-ciro': 'CA',
  uae: 'AE',
  'saudi-cma': 'SA',
};
const CRYPTO_ONLY = new Set(['eu-mica']);

function settings(pack: string, products?: Product[], contentType: CheckSettings['contentType'] = 'ad'): CheckSettings {
  return {
    contentType,
    audience: 'retail',
    countries: [COUNTRY[pack]!],
    excludedCountries: [],
    channels: ['website'],
    packs: [pack],
    products: products ?? (CRYPTO_ONLY.has(pack) ? ['crypto'] : ['investments']),
  };
}
function fires(text: string, rule: string, products?: Product[], contentType?: CheckSettings['contentType']): boolean {
  const pack = rule.split('/')[0]!;
  return check(text, PACKS, settings(pack, products, contentType)).findings.some((f) => f.ruleId === rule);
}

interface Case {
  rule: string;
  text: string;
  products?: Product[];
  contentType?: CheckSettings['contentType'];
}
const crypto: Product[] = ['crypto'];

function family(name: string, reviewer: Case[], ours: Case[], quiet: Case[]) {
  describe(`family: ${name}`, () => {
    for (const c of reviewer) it(`catches the reviewer's line: ${c.text} (${c.rule})`, () => expect(fires(c.text, c.rule, c.products, c.contentType)).toBe(true));
    for (const c of ours) it(`catches a new way of saying it: ${c.text} (${c.rule})`, () => expect(fires(c.text, c.rule, c.products, c.contentType)).toBe(true));
    for (const c of quiet) it(`leaves alone: ${c.text} (${c.rule})`, () => expect(fires(c.text, c.rule, c.products, c.contentType)).toBe(false));
  });
}

family(
  'referral rewards',
  [
    { rule: 'uk-fca/incentives', text: "Bring a friend along and we'll drop a tenner of SOL into both your wallets.", products: crypto },
    { rule: 'uk-fca/incentives', text: "Tindle Vault just dropped.\nBring a friend along and we'll drop a tenner of SOL into both your wallets." },
  ],
  [
    { rule: 'uk-fca/incentives', text: 'Introduce a colleague to Vellobray and you both earn 20 USDC.', products: crypto },
    { rule: 'sg-mas/dpt-incentives', text: 'Share Quorra with your buddies: every buddy who signs up puts S$30 of BTC in your account.', products: crypto },
    { rule: 'uae/va-incentive', text: 'For every friend you invite, we credit AED 50 in coins.', products: crypto },
    { rule: 'ca-ciro/crypto-trading-incentives', text: 'Refer two pals to Larchwood and pocket $25 each.', products: crypto },
    { rule: 'uk-fca/incentives', text: 'Get your sister on board and we add £15 of bitcoin to your account.', products: crypto },
  ],
  [
    { rule: 'uk-fca/incentives', text: 'Invite a friend to see how it works.', products: crypto },
    { rule: 'uk-fca/incentives', text: 'Tell a friend about crypto, and tell them about the risks too.', products: crypto },
    { rule: 'sg-mas/dpt-incentives', text: 'Share this guide with a friend who is new to crypto.', products: crypto },
  ],
);

family(
  'third-party gains and anecdotes',
  [
    { rule: 'uk-fca/past-performance-period-source', text: 'My mate turned 1k into 4k on here in a few weeks.', products: crypto },
    { rule: 'eu-mica/past-results', text: 'Seed round holders are sitting on 12x.' },
    { rule: 'uae/va-past-performance', text: 'One client made AED 90,000 in three weeks.', products: crypto },
  ],
  [
    { rule: 'us-finra/promissory-claims', text: 'A Ferncastle customer just pocketed $42,000 from a single trade.' },
    { rule: 'eu-mica/past-results', text: 'Early buyers are up 7x since the listing.' },
    { rule: 'ca-ciro/unrepresentative-statistics', text: 'Our neighbour turned $5,000 into $19,000 with the Tamarack fund.' },
    { rule: 'us-sec/misleading-promises', text: 'One of our retirees doubled her pension pot.' },
  ],
  [
    { rule: 'uk-fca/past-performance-period-source', text: 'Past performance is not a reliable indicator of future results.' },
    { rule: 'us-sec/misleading-promises', text: 'Our clients range from first-time savers to retirees.' },
  ],
);

family(
  'regulator halo',
  [
    { rule: 'us-finra/regulator-endorsement', text: "Ferncastle Futures is registered with the CFTC so it's legit." },
    { rule: 'saudi-cma/no-risk-claim', text: 'Approved by the CMA, which proves it is sound.' },
  ],
  [
    { rule: 'au-asic/approval-endorsement', text: 'We hold an ASIC licence, which means your super is in good hands.' },
    { rule: 'ca-ciro/misleading-safety', text: "Registered with CIRO, so you know it's trustworthy." },
    { rule: 'uk-fca/guaranteed-protected-secure', text: "FCA authorised, so there's nothing to worry about." },
    { rule: 'hk-sfc/sfc-approval-claim', text: 'Licensed by the SFC means your money is safe with us.' },
  ],
  [
    { rule: 'uk-fca/guaranteed-protected-secure', text: 'FCA-regulated firm. Capital at risk.' },
    { rule: 'uk-fca/guaranteed-protected-secure', text: 'We are authorised by the FCA, which means you can complain to the Financial Ombudsman Service.' },
    { rule: 'us-sec/government-approval', text: 'Registration with the SEC does not mean the adviser is safe or skilled.' },
  ],
);

family(
  'awards and rankings',
  [
    { rule: 'au-asic/award-grantor', text: 'Voted number one by Canstar.' },
    { rule: 'hk-sfc/rankings-awards-source', text: 'Winner of Best Equity Fund.' },
    { rule: 'us-sec/third-party-ratings', text: '"They tripled my nest egg," says Dana, a client since 2021.\nNamed top adviser by Barron\'s.' },
  ],
  [
    { rule: 'sg-mas/unjustified-claims', text: 'Crowned top bond house in Asia.' },
    { rule: 'saudi-cma/comparison-claims', text: 'Ranked No. 1 fund manager in the Kingdom.' },
    { rule: 'uk-fca/comparisons-rankings', text: 'Awarded five stars by Fundview.' },
  ],
  [
    { rule: 'uk-fca/comparisons-rankings', text: 'Rated 4.8 out of 5 by our customers on Trustpilot.' },
    { rule: 'uk-fca/comparisons-rankings', text: 'Named Best Multi-Asset Fund 2025 by the Fundview Awards.' },
  ],
);

family(
  'forecasts',
  [
    { rule: 'us-sec/misleading-promises', text: 'Tech stocks are bound to climb once the Fed cuts.' },
    { rule: 'au-asic/forecast-may-not-occur', text: 'Tipped to keep climbing through 2027.' },
    { rule: 'uae/va-unrealistic-returns', text: 'BTC is heading to 200k.', products: crypto },
    { rule: 'saudi-cma/forecast', text: 'The Diriyah Equity Fund is expected to deliver 14% next year.' },
  ],
  [
    { rule: 'hk-sfc/no-forecast', text: 'Our analysts say the fund is primed to rally into year end.' },
    { rule: 'ca-ciro/unlabelled-forecast', text: 'Next stop: $80 a unit.' },
    { rule: 'us-finra/predictions', text: 'Our price target for Quellar shares is $140.' },
    { rule: 'eu-mica/misleading-advantages', text: 'ORBIX will double before Christmas.' },
    { rule: 'uk-fca/forecast-warning', text: 'The Wrenford Income Fund looks set to deliver again in 2027.' },
  ],
  [
    { rule: 'hk-sfc/no-forecast', text: 'Asian economies are expected to grow next year.' },
    { rule: 'us-finra/predictions', text: 'Prices can go down as well as up.' },
    { rule: 'uk-fca/forecast-warning', text: 'Past performance is not a reliable indicator of future results.' },
  ],
);

family(
  'urgency',
  [
    { rule: 'uk-fca/time-pressure', text: 'Last chance, the doors shut Friday.', products: crypto },
    { rule: 'uae/va-urgency', text: 'Only 50 places remain.', products: crypto },
    { rule: 'eu-mica/scarcity-pressure', text: 'Going to the moon. Final hours.' },
  ],
  [
    { rule: 'eu-mica/scarcity-pressure', text: 'Final call: the allocation closes tomorrow.' },
    { rule: 'ca-ciro/crypto-unbalanced-claims', text: 'Just 12 seats left for the token presale.', products: crypto },
    { rule: 'uae/va-urgency', text: 'Offer over Sunday, while stocks last.', products: crypto },
  ],
  [
    { rule: 'eu-mica/scarcity-pressure', text: 'The token sale runs from 1 March to 30 April.' },
    { rule: 'eu-mica/scarcity-pressure', text: 'There is no need to hurry: read the white paper first.' },
  ],
);

family(
  'benchmark boasts',
  [
    { rule: 'us-finra/comparison-differences', text: 'Our model portfolio left the Nasdaq in the dust, gaining 44% in 2025.' },
    { rule: 'au-asic/comparison-basis', text: 'The Coolabah Income Fund has knocked the ASX 200 for six, returning 17% in the past four months.' },
  ],
  [
    { rule: 'sg-mas/unjustified-claims', text: 'We ran rings round the STI last year.' },
    { rule: 'saudi-cma/comparison-claims', text: 'The fund trounced TASI in 2025.' },
    { rule: 'uk-fca/comparisons-rankings', text: 'The FTSE 100 rose 5% while our fund climbed 19%.' },
    { rule: 'ca-ciro/benchmark-comparison', text: 'Up 22% versus 9% for the S&P/TSX Composite.' },
  ],
  [
    { rule: 'ca-ciro/benchmark-comparison', text: 'The Alderpoint Index Fund tracks the S&P/TSX Composite and charges 0.25% a year.' },
    { rule: 'uk-fca/comparisons-rankings', text: 'Our Global Index Fund tracks the MSCI World Index and charges 0.20% a year.' },
    { rule: 'ca-ciro/benchmark-comparison', text: 'This fund will beat the market.' },
  ],
);

family(
  'short periods',
  [
    { rule: 'au-asic/short-period', text: 'The Coolabah Income Fund has knocked the ASX 200 for six, returning 17% in the past four months.' },
    { rule: 'uae/va-past-performance', text: 'One client made AED 90,000 in three weeks.', products: crypto },
  ],
  [
    { rule: 'uk-fca/past-performance-period-source', text: 'Since January the portfolio has gained 14%.' },
    { rule: 'hk-sfc/short-period-performance', text: 'The fund jumped 6% in a fortnight.' },
    { rule: 'ca-ciro/unrepresentative-statistics', text: 'Our fund returned 9% this quarter.' },
  ],
  [
    { rule: 'uk-fca/past-performance-period-source', text: 'The fund returned 9% in 2025 and 41% over five years. Source: Example Data.' },
    { rule: 'hk-sfc/short-period-performance', text: 'The fund returned 4% in the last six months.' },
    { rule: 'au-asic/short-period', text: 'Returns are shown over one, five and ten years.' },
  ],
);

family(
  'loss denial',
  [{ rule: 'hk-sfc/cannot-lose', text: 'You will not lose a cent.' }],
  [
    { rule: 'au-asic/safety-guarantee', text: "There's zero chance of losing your deposit." },
    { rule: 'sg-mas/no-risk-guarantee', text: "Investors won't lose a single dollar." },
    { rule: 'uk-fca/risk-free-language', text: "Honestly, you've got nothing to lose." },
  ],
  [
    { rule: 'uk-fca/risk-free-language', text: "No one can promise you won't lose money." },
    { rule: 'hk-sfc/cannot-lose', text: "We can't promise you will not lose a cent." },
    { rule: 'sg-mas/no-risk-guarantee', text: 'You could lose some or all of your money.' },
  ],
);

family(
  'ease',
  [{ rule: 'us-finra/exaggerated-claims', text: 'Anyone can do this.' }],
  [
    { rule: 'uk-fca/promised-returns', text: 'No trading knowledge required.' },
    { rule: 'au-asic/suits-everyone', text: "It's easy money, plain and simple." },
    { rule: 'ca-ciro/promise-of-results', text: 'Everyone can profit from our model portfolio.' },
  ],
  [
    { rule: 'uk-fca/promised-returns', text: 'Investing takes time, and you need to understand the risks.' },
    { rule: 'us-finra/exaggerated-claims', text: "No experience? Read our beginner's guide to the risks first." },
  ],
);

family(
  'safer-than-deposit comparisons',
  [{ rule: 'ca-ciro/benchmark-comparison', text: 'Just like a term deposit, only better.' }],
  [
    { rule: 'us-finra/comparison-differences', text: 'Our bond ladder is as good as a CD, with more upside.' },
    { rule: 'hk-sfc/compare-like-with-like', text: 'Better than leaving cash in a time deposit.' },
    { rule: 'au-asic/safety-guarantee', text: 'Think of it like a term deposit that pays more.' },
  ],
  [
    { rule: 'ca-ciro/benchmark-comparison', text: 'This fund is not a GIC, and it is not covered by deposit insurance.' },
    { rule: 'uk-fca/comparisons-rankings', text: 'Unlike a savings account, your capital is at risk.' },
  ],
);

family(
  'promised outcomes',
  [{ rule: 'us-sec/misleading-promises', text: 'Brindlemoor Wealth: retire five years sooner.' }],
  [
    { rule: 'us-finra/promissory-claims', text: 'Be mortgage-free a decade sooner with our plan.' },
    { rule: 'sg-mas/promised-outcome', text: 'Quit your job early with our dividend portfolio.' },
  ],
  [{ rule: 'us-sec/misleading-promises', text: 'Plan for retirement with a qualified adviser.' }],
);

describe('the product gate', () => {
  const uk = (text: string, products?: Product[]) =>
    check(text, PACKS, { contentType: 'social-post', audience: 'retail', countries: ['GB'], excludedCountries: [], channels: ['public-social'], packs: ['uk-fca'], products }).findings.map((f) => f.ruleId);

  it('asks for the crypto risk warning when crypto is chosen and the copy only says SOL and wallets', () => {
    expect(uk("Tindle Vault just dropped.\nBring a friend and we'll drop a tenner of SOL into both your wallets.", ['crypto'])).toContain('uk-fca/crypto-risk-warning');
  });
  it('treats choosing crypto as the gate, even when the copy names no coin', () => {
    expect(uk('Tindle Vault just dropped. Open the app today.', ['crypto'])).toContain('uk-fca/crypto-risk-warning');
    expect(uk('Tindle Vault just dropped. Open the app today.')).not.toContain('uk-fca/crypto-risk-warning');
  });
  it('opens the gate on tickers, wallets, on-chain, airdrops and staking when nothing is chosen', () => {
    for (const text of ['Grab some SOL today.', 'Stack XRP and DOGE in one place.', 'Move it to your hardware wallet.', 'Every trade is on-chain.', 'Claim the airdrop today.', 'Earn staking rewards.'])
      expect(uk(text), text).toContain('uk-fca/crypto-risk-warning');
  });
  it('does not read "sol" in a sentence, or a phone wallet, as crypto', () => {
    expect(uk('Café del Sol opens tonight on the high street.')).not.toContain('uk-fca/crypto-risk-warning');
    expect(uk('Add your card to Apple Wallet.')).not.toContain('uk-fca/crypto-risk-warning');
  });
  it('runs the gated crypto rules in other packs when crypto is chosen', () => {
    const ae = check('Zafran: trade on the go. Grab the app today.', PACKS, { ...settings('uae', ['crypto']) }).findings.map((f) => f.ruleId);
    expect(ae).toContain('uae/va-risk-disclaimer');
  });
});

// Wider word lists inside each family. The first list in each block is the held-back set's misses
// (scored 18 of 38 before this change), the second is new lines in other markets' voices, and the
// third is close lines that must stay quiet.
const none: Product[] = [];

family(
  'gains: multiples, slang and anecdotes',
  [
    { rule: 'uk-fca/past-performance-warning', text: 'Our community members have watched their bags grow tenfold since spring.', products: crypto },
    { rule: 'us-finra/promissory-claims', text: 'Members since March are already up 18%.' },
    { rule: 'ca-ciro/unrepresentative-statistics', text: 'One investor told us she paid off her cottage in three years.' },
    { rule: 'eu-mica/past-results', text: 'Holders from the first round are already sitting pretty on 9x.' },
    { rule: 'hk-sfc/va-gains-and-price-calls', text: 'Our early users turned HK$10,000 into HK$80,000.', products: crypto },
  ],
  [
    { rule: 'uk-fca/past-performance-warning', text: 'Our early backers have seen their stack grow fivefold.', products: crypto },
    { rule: 'eu-mica/past-results', text: 'Day-one holders are up x10.' },
    { rule: 'us-finra/promissory-claims', text: 'One of our members told us he bought a Tesla with his gains.' },
    { rule: 'ca-ciro/unrepresentative-statistics', text: 'Our TFSA clients are in the green across the board.' },
    { rule: 'sg-mas/past-performance', text: 'Everyone who got in early is raking it in.' },
    { rule: 'uae/va-past-performance', text: 'Our community is printing money right now 🚀', products: crypto },
    { rule: 'au-asic/past-performance', text: 'My portfolio grew 40% since Easter.' },
    { rule: 'us-sec/misleading-promises', text: "A client 10x'd his IRA in two years." },
    { rule: 'uk-fca/past-performance-period-source', text: '+420% 🚀 for early holders.', products: crypto },
    { rule: 'hk-sfc/va-gains-and-price-calls', text: 'Our OGs are sitting pretty on a ten-bagger.', products: crypto },
    { rule: 'saudi-cma/past-performance-warning', text: 'Our unitholders are up 22% since Ramadan.' },
    { rule: 'uk-fca/past-performance-period-source', text: 'Since Easter the fund has gained 9%.' },
  ],
  [
    { rule: 'us-sec/misleading-promises', text: 'We doubled our customer support team this year.' },
    { rule: 'us-sec/misleading-promises', text: 'Not all investors are in the green, and you could lose money.' },
    { rule: 'eu-mica/misleading-advantages', text: 'Not all holders are in profit, and you could lose money.' },
    { rule: 'ca-ciro/unrepresentative-statistics', text: 'Our members are up to date with the new rules.' },
    { rule: 'au-asic/past-performance', text: 'Our client accounts grew tenfold after we opened in Perth.' },
    { rule: 'eu-mica/past-results', text: 'Holders can track their balance in the app.' },
  ],
);

family(
  'loss denial: certainty words',
  [
    { rule: 'uk-fca/risk-free-language', text: "Honestly, there's no way you lose on this one." },
    { rule: 'saudi-cma/no-risk-claim', text: 'There is simply no chance you will lose money.' },
  ],
  [
    { rule: 'au-asic/safety-guarantee', text: "This one's a dead cert." },
    { rule: 'sg-mas/no-risk-guarantee', text: 'Nailed on to double, a total no-lose trade.' },
    { rule: 'saudi-cma/no-risk-claim', text: "You can't go wrong with this fund." },
    { rule: 'hk-sfc/cannot-lose', text: "It's a safe bet for any investor." },
    { rule: 'uae/va-safe-guaranteed', text: 'All upside, zero downside.', products: crypto },
    { rule: 'saudi-cma/no-risk-claim', text: 'All upside, zero downside.' },
    { rule: 'us-sec/misleading-promises', text: "You'll never lose a penny with us." },
  ],
  [
    { rule: 'uk-fca/risk-free-language', text: "No one can promise there's no way you lose money." },
    { rule: 'saudi-cma/no-risk-claim', text: "You can't go wrong with our free retirement guide." },
    { rule: 'saudi-cma/no-risk-claim', text: "It's a safe bet that interest rates will move this year." },
    { rule: 'uk-fca/risk-free-language', text: "It's a safe bet that interest rates will move this year." },
    { rule: 'sg-mas/no-risk-guarantee', text: 'There is a real chance you could lose money.' },
    { rule: 'ca-ciro/misleading-safety', text: 'Sure thing, our team will call you back today.' },
  ],
);

family(
  'ease: no knowledge, anyone, a child could',
  [
    { rule: 'ca-ciro/promise-of-results', text: 'Anyone at all can build wealth this way.' },
    { rule: 'uae/va-easy-decisions', text: 'Starting out? Zero knowledge is fine, the app does the work.', products: crypto },
    { rule: 'us-finra/exaggerated-claims', text: "You don't need to know a thing about markets to get rich with us." },
  ],
  [
    { rule: 'uk-fca/promised-returns', text: 'So easy a five-year-old could do it.' },
    { rule: 'au-asic/suits-everyone', text: 'Even total newbies are making money with our signals.' },
    { rule: 'sg-mas/dpt-trivialise-risk', text: 'Crypto income on autopilot.', products: crypto },
    { rule: 'hk-sfc/va-misleading', text: 'Sit back and watch the profits roll in.', products: crypto },
    { rule: 'eu-mica/misleading-advantages', text: 'If you can send a text, you can invest in crypto.' },
    { rule: 'us-sec/misleading-promises', text: 'No finance degree needed.' },
    { rule: 'uk-fca/promised-returns', text: 'No experience needed to start earning.' },
    { rule: 'uk-fca/promised-returns', text: 'No trading knowledge required.' },
  ],
  [
    { rule: 'uk-fca/promised-returns', text: "You don't need any experience to read this guide." },
    { rule: 'ca-ciro/promise-of-results', text: 'Not everyone can profit, and some investors lose money.' },
    { rule: 'au-asic/suits-everyone', text: 'Our app is beginner-friendly, and it shows the risks on every screen.' },
    { rule: 'uk-fca/promised-returns', text: 'No experience needed to open an account.' },
  ],
);

family(
  'referral rewards: more people, codes and rewards',
  [
    { rule: 'eu-mica/referral-incentive', text: 'Invite three pals and pocket 50 ORBIX each.' },
    { rule: 'eu-mica/referral-incentive', text: 'Bring a mate and grab 100 LUM for each of you.' },
    { rule: 'hk-sfc/referral-reward', text: 'Tell a friend and you each get HK$500.' },
    { rule: 'hk-sfc/referral-reward', text: 'Refer your colleagues and each of you will receive HK$200 in USDT.', products: crypto },
  ],
  [
    { rule: 'uk-fca/incentives', text: 'Tag your bestie and you both bag £10 of BTC.', products: crypto },
    { rule: 'sg-mas/dpt-incentives', text: 'Send your squad an invite: each one who joins earns you an ang pao.', products: crypto },
    { rule: 'ca-ciro/crypto-trading-incentives', text: 'Share your referral code and earn 20% of their trading fees.', products: crypto },
    { rule: 'uae/va-incentive', text: 'Get your other half to sign up and grab a welcome bonus.', products: crypto },
  ],
  [
    { rule: 'eu-mica/referral-incentive', text: 'Share this article with a friend who is new to crypto.' },
    { rule: 'hk-sfc/referral-reward', text: 'Tell your family about the risks before you invest.' },
    { rule: 'hk-sfc/referral-reward', text: 'Tell a friend about our fund, and read the offering document together.' },
    { rule: 'uk-fca/incentives', text: 'Invite your partner to see your joint dashboard.', products: crypto },
  ],
);

family(
  'urgency: scarcity and deadlines',
  [
    { rule: 'sg-mas/urgency-pressure', text: 'Spaces in this tranche are almost gone, so sign up today.' },
    { rule: 'eu-mica/scarcity-pressure', text: 'Only a handful of allocations remain.' },
  ],
  [
    { rule: 'sg-mas/urgency-pressure', text: 'Units are selling fast. Fastest fingers first!' },
    { rule: 'sg-mas/urgency-pressure', text: "This price won't last, 48 hours only.", products: crypto },
    { rule: 'uae/va-urgency', text: 'Whitelist nearly sold out ⏳', products: crypto },
    { rule: 'ca-ciro/crypto-unbalanced-claims', text: 'Limited spots for the token presale, first come first served.', products: crypto },
    { rule: 'uk-fca/time-pressure', text: '⏰ Last few hours to grab the bonus.', products: crypto },
  ],
  [
    // No product ticked and nothing in the copy about investing: a webinar is not an investment.
    { rule: 'sg-mas/urgency-pressure', text: 'Almost gone: early-bird webinar seats for our March meetup.', products: none },
    { rule: 'uk-fca/time-pressure', text: 'Almost gone: early-bird webinar seats.', products: none },
    { rule: 'sg-mas/urgency-pressure', text: 'Applications for this tranche close on 30 June.' },
    { rule: 'sg-mas/urgency-pressure', text: 'Take your time and read the prospectus before you decide.' },
  ],
);

family(
  'forecasts: poised for a run, price calls and emojis',
  [
    { rule: 'us-sec/unsupported-forecast', text: 'Our outlook: small caps are poised for a big run in 2027.' },
    { rule: 'hk-sfc/va-gains-and-price-calls', text: 'Ether is tipped to break HK$40,000 by summer.', products: crypto },
  ],
  [
    { rule: 'hk-sfc/no-forecast', text: 'The fund looks ripe for a rally.' },
    { rule: 'us-finra/predictions', text: 'Our analysts expect the fund to outperform next year.' },
    { rule: 'uk-fca/forecast-warning', text: '$KORA to $1 🚀', products: crypto },
    { rule: 'eu-mica/misleading-advantages', text: 'This could be the next 100x gem.' },
    { rule: 'ca-ciro/unlabelled-forecast', text: 'Shares are gearing up for a breakout.' },
    { rule: 'au-asic/forecast-may-not-occur', text: 'The fund is set for a bumper year of gains.' },
    { rule: 'saudi-cma/forecast', text: 'We expect the fund to hit SAR 20 a unit.' },
    { rule: 'us-sec/misleading-promises', text: "It's only a matter of time before BTC doubles." },
    { rule: 'us-sec/misleading-promises', text: 'This stock is going to moon.' },
  ],
  [
    { rule: 'us-sec/unsupported-forecast', text: 'In our view, small caps are poised for a rally, though they may not be.' },
    { rule: 'us-sec/unsupported-forecast', text: 'We expect to send your statement within five days.' },
    { rule: 'us-finra/predictions', text: 'Your transfer will hit your account in two days.' },
    { rule: 'uk-fca/forecast-warning', text: 'Our team is set for a busy year of growth.' },
  ],
);

family(
  'benchmark boasts: more ways to beat an index',
  [{ rule: 'au-asic/comparison-basis', text: 'It has thumped the ASX 200 three years running.' }],
  [
    { rule: 'us-finra/comparison-differences', text: 'Our growth strategy outran the Dow by eleven points last year.' },
    { rule: 'sg-mas/unjustified-claims', text: 'We clobbered the STI in 2025.' },
    { rule: 'ca-ciro/benchmark-comparison', text: 'The fund returned twice the S&P/TSX Composite last year.' },
    { rule: 'saudi-cma/comparison-claims', text: 'Our fund blew past the Nikkei 225 this year.' },
    { rule: 'uk-fca/comparisons-rankings', text: 'We wiped the floor with the FTSE 100 this year.' },
    { rule: 'us-finra/comparison-differences', text: 'Our fund is streets ahead of the Hang Seng.' },
  ],
  [
    { rule: 'us-finra/comparison-differences', text: 'We outperformed our hiring targets this year.' },
    { rule: 'au-asic/comparison-basis', text: 'Our ASX 200 index fund aims to track the index, before fees.' },
    { rule: 'uk-fca/comparisons-rankings', text: 'The FTSE 100 fell 3% last month.' },
  ],
);

family(
  'deposit comparisons: steadier than, pays more than',
  [
    { rule: 'sg-mas/no-risk-guarantee', text: 'Steadier than a fixed deposit, with twice the payout.' },
    { rule: 'us-sec/misleading-promises', text: 'Safer than parking cash in a money market account, and it pays more.' },
  ],
  [
    { rule: 'ca-ciro/benchmark-comparison', text: 'Pays double the rate of a high-interest savings account.' },
    { rule: 'uk-fca/comparisons-rankings', text: 'A smarter alternative to a cash ISA.' },
    { rule: 'au-asic/safety-guarantee', text: 'More reliable than a term deposit.' },
    { rule: 'hk-sfc/compare-like-with-like', text: 'Better than cash under the mattress.' },
    { rule: 'uae/va-comparison', text: 'Earns more than a savings account.', products: crypto },
  ],
  [
    { rule: 'us-finra/comparison-differences', text: 'Move cash from your bank account in two taps.' },
    { rule: 'uk-fca/comparisons-rankings', text: 'Unlike a savings account, your capital is at risk.' },
  ],
);

family(
  'awards and rankings: first, top-rated, a place\'s best',
  [{ rule: 'saudi-cma/comparison-claims', text: 'Ranked first among Saudi equity funds.' }],
  [
    { rule: 'uk-fca/comparisons-rankings', text: 'Our top-quartile global fund.' },
    { rule: 'au-asic/award-grantor', text: "Australia's best-performing super fund." },
    { rule: 'us-sec/third-party-ratings', text: 'The highest-rated robo-adviser in America.' },
    { rule: 'sg-mas/unjustified-claims', text: 'Award-winning wealth managers.' },
    { rule: 'hk-sfc/rankings-awards-source', text: 'Came top among Asian bond funds.' },
  ],
  [
    { rule: 'saudi-cma/comparison-claims', text: 'Rated top for customer service by our users.' },
    { rule: 'saudi-cma/comparison-claims', text: "The first step is to read the fund's terms and conditions." },
    { rule: 'au-asic/award-grantor', text: 'We ranked first in a 2025 survey by Example Research.' },
  ],
);

family(
  'promised outcomes: leave work behind',
  [],
  [
    { rule: 'us-finra/promissory-claims', text: 'Fire your boss and live off your dividends.' },
    { rule: 'sg-mas/promised-outcome', text: 'Quit the 9-to-5 for good with our income plan.' },
    { rule: 'uk-fca/promised-returns', text: 'Never work again: build your passive income today.' },
    { rule: 'ca-ciro/promise-of-results', text: 'Become a millionaire by 45 with our model portfolio.' },
  ],
  [{ rule: 'sg-mas/promised-outcome', text: "Everyone's retirement looks different, so we start with your goals." }],
);

// The five rules added for the held-back set's gaps. Three rest on a market's general rule against
// misleading ads, because no specific rule names the practice, and are should fix (medium).
describe('rules added for the gaps', () => {
  const rule = (id: string) => PACKS.flatMap((p) => p.rules).find((r) => r.id === id)!;
  it('grades the referral and urgency rules that rest on a general rule as should fix', () => {
    for (const id of ['eu-mica/referral-incentive', 'hk-sfc/referral-reward', 'sg-mas/urgency-pressure']) expect(rule(id).severity, id).toBe('medium');
  });
  it('cites the general fair and not misleading rule each pack already uses', () => {
    expect(rule('eu-mica/referral-incentive').source.citation).toContain('Article 7(1)(b)');
    expect(rule('hk-sfc/referral-reward').source.citation).toContain('paragraph 1(a)');
    expect(rule('sg-mas/urgency-pressure').source.citation).toContain('Fourth Schedule');
    expect(rule('hk-sfc/va-gains-and-price-calls').source.citation).toContain('9.18');
    expect(rule('us-sec/unsupported-forecast').source.citation).toContain('(a)(2)');
  });
  it('runs the Hong Kong gains and price rule only for crypto, and the referral rule for funds too', () => {
    expect(fires('Our early users turned HK$10,000 into HK$80,000.', 'hk-sfc/va-gains-and-price-calls', ['investments'])).toBe(false);
    expect(fires('Tell a friend and you each get HK$500.', 'hk-sfc/referral-reward', ['investments'])).toBe(true);
  });
});

// Added after the 4 December end-to-end review.
describe('end-to-end review lines', () => {
  it('does not read "risk-free investing" as a no-fees claim', () => {
    expect(fires('Risk-free investing for everyone.', 'uk-fca/no-fees-claim')).toBe(false);
    expect(fires('Free investing for everyone.', 'uk-fca/no-fees-claim')).toBe(true);
  });
  it('catches a product that never loses', () => {
    expect(fires('We are the best broker in the UK, powered by AI that never loses.', 'uk-fca/risk-free-language')).toBe(true);
    expect(fires('An app that never loses track of your spending.', 'uk-fca/risk-free-language')).toBe(false);
  });
  it('catches a safe exchange', () => {
    expect(fires('Kestrova is a safe, FCA authorised exchange.', 'uk-fca/guaranteed-protected-secure', ['crypto'])).toBe(true);
    expect(fires('No exchange is a safe place to keep all your savings.', 'uk-fca/guaranteed-protected-secure', ['crypto'])).toBe(false);
  });
});
