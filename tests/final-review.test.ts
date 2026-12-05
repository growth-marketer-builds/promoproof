import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import type { CheckSettings, ContentType, Product } from '../src/core/types.js';

// Fixes from the final review in December 2026. Denials of an incentive or a comparison were read as
// the claim itself, and a few real claims got a clean result. Firm names are invented.

function run(text: string, countries: string[], extra: Partial<CheckSettings> & { type?: ContentType; products?: Product[] } = {}) {
  const { type, ...rest } = extra;
  return check(text, PACKS, { contentType: type ?? 'landing-page', audience: 'retail', countries, excludedCountries: [], channels: ['website'], ...rest });
}
/** Every must-fix and should-fix finding, missing warnings included. */
const serious = (text: string, countries: string[], extra = {}) => run(text, countries, extra).findings.filter((f) => f.severity !== 'low');
/** Must-fix and should-fix findings on the words themselves. */
const onWords = (text: string, countries: string[], extra = {}) => serious(text, countries, extra).filter((f) => !f.missing);
const rules = (text: string, countries: string[], extra = {}) => run(text, countries, extra).findings.map((f) => f.ruleId);

const UK_CRYPTO_WARNING =
  "\nDon't invest unless you're prepared to lose all the money you invest. This is a high-risk investment and you should not expect to be protected if something goes wrong. Take 2 mins to learn more.";
const crypto = { products: ['crypto'] as Product[] };

describe('a denial of an incentive or a comparison is not the claim', () => {
  const quiet: [string, string[], object][] = [
    ['Harbourline crypto trading. We do not offer a welcome bonus or any reward for signing up.' + UK_CRYPTO_WARNING, ['GB'], crypto],
    ['Harbourline crypto trading. There are no free coins, no bonuses and no refer-a-friend offers here.' + UK_CRYPTO_WARNING, ['GB'], crypto],
    ['Buy and sell crypto with Harbourline.\nTrading fee 0.5% per trade. No sign-up bonus, no referral rewards.' + UK_CRYPTO_WARNING, ['GB'], crypto],
    ['Meridia SG. We offer no sign-up rewards or free credit. Crypto is high risk and MAS licensing does not mean you are protected from losses.', ['SG'], crypto],
    ['Castellan Advisors. We do not promise to beat the market and there is no guarantee of profit. Investing involves risk, including possible loss of principal.', ['US'], { type: 'email', products: ['investments'] }],
  ];
  for (const [text, countries, extra] of quiet) {
    it(`no must-fix or should-fix: ${text.split('\n')[0]!.slice(0, 70)}`, () => {
      expect(serious(text, countries, extra).map((f) => `${f.ruleId} "${f.match}"`)).toEqual([]);
    });
  }

  it('reads a list joined by "or" or "nor" as one denial', () => {
    for (const line of [
      'Harbourline crypto. No sign-up or referral bonus here.',
      'Harbourline crypto. We offer no welcome bonus or free credit.',
      'Harbourline crypto. Neither a welcome bonus nor free coins.',
      'Harbourline crypto. We offer no sign-up bonus, no referral rewards and no free coins.',
    ]) {
      expect(onWords(line, ['GB'], crypto).map((f) => f.ruleId), line).toEqual([]);
    }
  });

  it('still reads the real claims, and a "no" that does not deny the reward', () => {
    expect(rules('Get a £50 welcome bonus.', ['GB'], crypto)).toContain('uk-fca/incentives');
    expect(rules('Sign up this week and get S$50 free credit to trade Bitcoin', ['SG'], crypto)).toContain('sg-mas/dpt-incentives');
    expect(rules('We beat the market every year.', ['US'], { products: ['investments'] })).toContain('us-finra/comparison-differences');
    for (const line of [
      'Harbourline crypto. No hidden fees on our £50 welcome bonus.',
      'Harbourline crypto. No fees, and a £50 welcome bonus.',
      "Harbourline crypto. Don't miss our £50 welcome bonus.",
    ]) {
      expect(rules(line, ['GB'], crypto), line).toContain('uk-fca/incentives');
    }
    expect(rules('No fees, guaranteed 5% a year.', ['GB'], { products: ['investments'] })).toContain('uk-fca/guaranteed-protected-secure');
    expect(rules('No lock-in and guaranteed returns.', ['GB'], { products: ['investments'] })).toContain('uk-fca/promised-returns');
  });
});

describe('every pattern rule reads the negation guard unless it is listed here, with its reason in the pack', () => {
  // A denial cannot reverse these: the match is a warning or itself a denial, or the rule checks how a
  // figure is written or where its terms sit.
  const UNGUARDED = [
    'ai-and-advertising-claims/savings-rate-basis',
    'au-asic/up-to-headline',
    'au-asic/warning-behind-link',
    'ca-ciro/finfluencer-vague-disclosure',
    'eu-mica/denies-marketing',
    'eu-mica/white-paper-consistency',
    'hk-sfc/simulated-performance',
    'sg-mas/post-relies-elsewhere',
    'uae/va-denies-paid',
    'uk-fca-credit/apr-format',
    'uk-fca-credit/apr-prominence',
    'uk-fca-credit/example-away-from-figure',
    'uk-fca/crypto-warning-reworded',
    'uk-fca/crypto-warning-wording',
    'us-credit/apr-term',
    'us-credit/available-terms',
    'us-sec/hypothetical-performance',
  ];
  it('matches the audit', () => {
    const pattern = PACKS.flatMap((p) => p.rules).filter((r) => (r.kind ?? (r.requires ? 'requires' : 'pattern')) === 'pattern');
    expect(pattern.length).toBeGreaterThan(150);
    expect(pattern.filter((r) => !r.skipNegated).map((r) => r.id).sort()).toEqual(UNGUARDED);
  });
});

describe('claims that got a clean result', () => {
  it('Singapore: a sign-up reward in crypto', () => {
    const found = onWords('Sign up to Meridia SG this week and get S$50 free credit to trade Bitcoin.', ['SG'], crypto);
    expect(found.map((f) => f.ruleId)).toContain('sg-mas/dpt-incentives');
    expect(found.find((f) => f.ruleId === 'sg-mas/dpt-incentives')!.match).toContain('S$50 free credit');
    for (const line of ['Open an account and claim $20 in BTC.', 'New users get S$30 of free trading credit.']) {
      expect(rules(line, ['SG'], crypto), line).toContain('sg-mas/dpt-incentives');
    }
    // The same reward on the UK and UAE crypto rules, which read the same family.
    expect(rules('Sign up this week and get £50 free credit to trade Bitcoin.', ['GB'], crypto)).toContain('uk-fca/incentives');
    expect(rules('Sign up and get AED 100 free credit to trade Bitcoin.', ['AE'], crypto)).toContain('uae/va-incentive');
  });

  it('Australia: "free to join" for a fund with fees', () => {
    expect(rules('The Wattlebrook Fund pays 9% p.a. and it is free to join.', ['AU'], { products: ['investments'] })).toContain('au-asic/free');
    expect(rules('Start investing for free with Wattlebrook.', ['AU'], { products: ['investments'] })).toContain('au-asic/free');
    expect(rules('Wattlebrook Fund. Fees apply; it is not free. Consider the PDS and TMD before deciding.', ['AU'], { products: ['investments'] })).not.toContain('au-asic/free');
    expect(rules('The Wattlebrook Fund is not free to join: fees apply.', ['AU'], { products: ['investments'] })).not.toContain('au-asic/free');
  });

  it('a forecast that the past will repeat', () => {
    const R = '\nCapital at risk. The value of investments can go down as well as up and you may get back less than you invest.';
    expect(rules('Our Balanced Fund returned 14% last year, and you can expect the same again in 2027.' + R, ['GB'], { type: 'social-post', products: ['investments'] })).toContain('uk-fca/forecast-warning');
    expect(rules('You can expect returns of 8% a year from our Balanced Fund.' + R, ['GB'], { type: 'social-post', products: ['investments'] })).toContain('uk-fca/forecast-warning');
    expect(rules('Last year our clients pocketed fourteen percent, and next year looks every bit as good.', ['GB'], { products: ['investments'] })).toContain('uk-fca/forecast-warning');
    expect(rules('Our Growth Fund returned 9% in 2025, and you can expect the same again in 2027.', ['AU'], { products: ['investments'] })).toContain('au-asic/forecast-may-not-occur');
    // A denial or a warning about ups and downs is not a forecast.
    for (const line of [
      'We make no forecast for 2027, and nobody can promise you will get the same again next year.',
      'You can expect returns to vary from year to year, and you may get back less than you invest.',
    ]) {
      expect(rules(line + R, ['GB'], { products: ['investments'] }), line).not.toContain('uk-fca/forecast-warning');
    }
  });

  it('US adviser: "crushing the S&P 500"', () => {
    const adviser = { type: 'email' as ContentType, products: ['investments'] as Product[], packs: ['us-sec', 'ai-and-advertising-claims'] };
    expect(rules('Our Growth Strategy gained 31% in 2025, crushing the S&P 500.', ['US'], adviser)).toContain('us-sec/benchmark-comparison');
    expect(rules('We crushed the S&P last year.', ['US'], adviser)).toContain('us-sec/benchmark-comparison');
    expect(rules('We do not promise to beat the market.', ['US'], adviser)).not.toContain('us-sec/benchmark-comparison');
    expect(rules('Our strategy will beat the S&P 500 next year.', ['US'], adviser)).not.toContain('us-sec/benchmark-comparison');
    // For a firm that is both, the SEC and FINRA comparison asks show as one finding that cites both.
    const both = run('Our Growth Strategy gained 31% in 2025, crushing the S&P 500.', ['US'], { type: 'email', products: ['investments'] }).findings;
    const card = both.find((f) => f.ruleId === 'us-finra/comparison-differences' || f.ruleId === 'us-sec/benchmark-comparison')!;
    expect([card.ruleId, ...(card.also ?? []).map((a) => a.ruleId)].sort()).toEqual(['us-finra/comparison-differences', 'us-sec/benchmark-comparison']);
  });
});

describe('MiCA approval claims and the white paper line', () => {
  const NOT_APPROVED =
    'This crypto-asset marketing communication has not been reviewed or approved by any competent authority in any Member State of the European Union. The offeror of the crypto-asset is solely responsible for the content of this crypto-asset marketing communication.';

  it('sends "approved by the EU regulator under MiCA" to the approval rule', () => {
    const found = run('LMN is approved by the EU regulator under MiCA, so your funds are protected.', ['FR'], crypto).findings;
    const approval = found.find((f) => f.ruleId === 'eu-mica/regulator-approval-claim');
    expect(approval?.match).toBe('approved by the EU regulator under MiCA');
    expect(found.filter((f) => f.ruleId === 'eu-mica/misleading-advantages').map((f) => f.match)).not.toContain('approved by the EU');
  });

  const offer = 'Lumen Token (LMN): public offer opens 12 January 2027.';
  const paper = 'Read the crypto-asset white paper at lumen-network.example/whitepaper before you decide.';
  const contact = 'Contact: info@example.com, +372 555 0100.';
  const wp = (text: string) => rules(text, ['FR'], crypto).filter((r) => r.startsWith('eu-mica/white-paper-'));

  it('says nothing when the white paper link and contact details are there', () => {
    expect(wp(`${offer}\n${paper}\n${NOT_APPROVED}\nYou may lose all of the money you put in.\n${contact}`)).toEqual([]);
    expect(wp(`${offer}\nRead the white paper: lumen-network.example/whitepaper. Email info@example.com or call +372 555 0100.\n${NOT_APPROVED}`)).toEqual([]);
  });

  it('names only what is missing', () => {
    expect(wp(`${offer}\n${NOT_APPROVED}`)).toEqual(['eu-mica/white-paper-details']);
    expect(wp(`${offer}\n${contact}\n${NOT_APPROVED}`)).toEqual(['eu-mica/white-paper-link']);
    expect(wp(`${offer}\n${paper}\n${NOT_APPROVED}`)).toEqual(['eu-mica/white-paper-contact']);
    expect(wp(`${offer}\n${paper}\nEmail info@example.com.\n${NOT_APPROVED}`)).toEqual(['eu-mica/white-paper-contact']);
    const titles = PACKS.flatMap((p) => p.rules).filter((r) => r.id.startsWith('eu-mica/white-paper-') && r.kind === 'requires').map((r) => r.title);
    expect(titles).toEqual([
      'Token offer or listing without the white paper and contact details',
      'Token offer or listing that does not say where the white paper is',
      'Token offer or listing without a contact phone number or email address',
    ]);
  });
});
