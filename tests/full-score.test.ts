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
