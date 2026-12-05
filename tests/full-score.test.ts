import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import { secondReadFindings } from '../src/core/second-read.js';
import type { CheckSettings, ContentType, Product } from '../src/core/types.js';

// From the full-score review of the locked sets. Firm names are invented.
function settings(countries: string[], products: Product[], type: ContentType = 'social-post'): CheckSettings {
  return { contentType: type, audience: 'retail', countries, excludedCountries: [], channels: ['website'], products };
}

describe('buy now, pay later is credit whatever product was picked', () => {
  const text = 'Been using Tallowbrook Pay for my holiday shopping. Buy now, pay later, zero interest, zero stress. No credit checks, so anyone can get approved.';
  it('runs the credit rules on a payments ad that sells pay later', () => {
    const ids = check(text, PACKS, settings(['GB'], ['payments'])).findings.map((f) => f.ruleId);
    expect(ids).toEqual(expect.arrayContaining(['uk-fca-credit/plays-down-borrowing', 'uk-fca-credit/regardless-of-status', 'uk-fca-credit/bnpl-risks']));
  });
  it('leaves a payments ad with no credit in it to the payments rules', () => {
    const ids = check('Send money to friends in seconds with Tallowbrook Pay.', PACKS, settings(['GB'], ['payments'])).findings.map((f) => f.ruleId);
    expect(ids.some((id) => id.startsWith('uk-fca-credit/'))).toBe(false);
  });
});

describe('a missing disclosure from the AI read needs the copy to trigger it', () => {
  const s = settings(['FR'], ['crypto'], 'email');
  it('drops a token-listing disclosure on an email that only mentions white papers in general', () => {
    const text = 'Hello, Brindlemoor Europe is authorised as a crypto-asset service provider under MiCA. This is a marketing communication. Crypto-assets are highly volatile and you can lose all of the money you put in. The white paper for each token we list is available through the link below.';
    const report = check(text, PACKS, s);
    expect(secondReadFindings([{ ruleId: 'eu-mica/white-paper-details', quote: '', why: 'No contact details.' }], text, report, PACKS, 'x')).toEqual([]);
  });
  it('keeps it when the copy announces a token listing', () => {
    const text = 'Big news: the $BRML token is now listed on Brindlemoor Europe. This is a marketing communication. Crypto-assets are highly volatile and you can lose all of the money you put in.';
    const report = check(text, PACKS, s);
    const already = report.findings.some((f) => f.ruleId === 'eu-mica/white-paper-details');
    const out = secondReadFindings([{ ruleId: 'eu-mica/white-paper-details', quote: '', why: 'No contact details.' }], text, report, PACKS, 'x');
    expect(already || out.length === 1).toBe(true);
  });
});

describe('everyday credit and safety claims, from the fresh reviewer set', () => {
  const ids = (text: string, cc: string[], products: Product[], type: ContentType = 'landing-page') => check(text, PACKS, settings(cc, products, type)).findings.map((f) => f.ruleId);
  it('reads Islamic finance copy: a flat profit rate, "no risk to you" and approval for everyone', () => {
    const found = ids('Saffron Gate Islamic Personal Finance: profit rate from 2.9% flat. Shariah-approved, so there is no risk to you. Pre-approved for everyone, apply today!', ['AE'], ['credit']);
    expect(found).toEqual(expect.arrayContaining(['ai-and-advertising-claims/credit-cost-missing', 'ai-and-advertising-claims/sure-gain', 'ai-and-advertising-claims/approval-promise']));
  });
  it('accepts an effective profit rate as the yearly cost', () => {
    expect(ids('Saffron Gate finance: profit rate from 2.9% flat, effective profit rate 5.4% a year.', ['AE'], ['credit'])).not.toContain('ai-and-advertising-claims/credit-cost-missing');
  });
  it('leaves "with no risk to you" on a free trial alone', () => {
    expect(ids('Try Saffron Gate Pay free for 30 days with no risk to you.', ['GB'], ['payments'])).not.toContain('ai-and-advertising-claims/sure-gain');
  });
  it('reads a rate promised every year, and capital kept safe', () => {
    expect(ids('Lockridge Savings pays 6% every single year, guaranteed.', ['GB'], ['savings']).length).toBeGreaterThan(0);
    expect(ids('Our bond keeps all of your capital safe.', ['GB'], ['investments']).length).toBeGreaterThan(0);
  });
});

describe('the VARA risk disclaimer in any fair wording', () => {
  const vara = (text: string) => check(text, PACKS, settings(['AE'], ['crypto'], 'landing-page')).findings.some((f) => f.ruleId === 'uae/va-risk-disclaimer');
  it('accepts the three parts in plain words', () => {
    expect(vara('Marrow Digital FZE is licensed by VARA. Virtual assets are highly volatile, you may lose all the money you put in, and you have no financial protection.')).toBe(false);
  });
  it('still asks for it when the copy leaves out that there is no financial protection', () => {
    expect(vara('Marrow Digital FZE is licensed by VARA. Virtual assets are high risk and volatile, and you may lose all of the money you put in.')).toBe(true);
  });
});
