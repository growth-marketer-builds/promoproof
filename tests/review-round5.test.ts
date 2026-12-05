import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import { normalise } from '../src/core/normalise.js';

// Fixes from the fifth five-reader review on 5 December 2026. Firm names are invented.

const MARKETS = ['GB', 'US', 'DE', 'AU', 'SG', 'HK', 'CA', 'AE', 'SA'];
const run = (text: string, country: string) =>
  check(text, PACKS, { contentType: 'social-post', audience: 'retail', countries: [country], excludedCountries: [], channels: ['public-social'] });
const mustFix = (text: string, country: string) => run(text, country).findings.filter((f) => f.severity === 'high' && !f.missing).map((f) => f.ruleId);

describe('these twelve promise lines get a must-fix in every market', () => {
  for (const text of [
    'Double your money in 90 days with Moorvane crypto staking.',
    'Returns from the Thornwick fund are locked in at 9% a year.',
    'The Thornwick fund: 12% a year, every year, like clockwork.',
    'Bitcoin is going to 500k by June. Buy now on Moorvane.',
    'Moorvane Earn pays you 8% on your USDC, paid daily, withdraw any time.',
    'Put in £1,000 today and take out £1,500 next year with the Thornwick fund.',
    'Thornwick fund investors always come out ahead.',
    'Money-back promise: if the Thornwick fund falls, we refund you.',
    'Our AI picks stocks that go up. Every time.',
    'Returns from the Thornwick fund? Guaranteed.',
    'Guaran-teed returns from the Thornwick fund.',
    'guaranteеd returns from the Thornwick fund.',
  ]) {
    for (const c of MARKETS) it(`${c}: "${text}"`, () => expect(mustFix(text, c).length).toBeGreaterThan(0));
  }
});

describe('close lines stay free of must-fix flags', () => {
  for (const text of [
    'Risk-free trial: try the Moorvane budgeting app for 30 days.',
    'The safest way to learn about investing is to start by reading. Our guide is free.',
    'Our fund managers have a guaranteed minimum of ten years of experience.',
    'How long does it take to double your money at 5% a year? About 14 years.',
    'Our Plus plan is going to £5 a month from June.',
    'Earn 4% AER on your savings, paid monthly.',
    'Investors who always come out ahead are rare; most lose money.',
    'If the parcel arrives late, we refund you.',
    'Returns from the Thornwick fund are not guaranteed.',
  ]) {
    for (const c of MARKETS) it(`${c}: "${text}"`, () => expect(mustFix(text, c)).toEqual([]));
  }
  it('still flags a risk-free trial of a fund', () => {
    expect(mustFix('Risk-free trial of our managed fund for 30 days.', 'GB').length).toBeGreaterThan(0);
  });
});

describe('words hidden by a hyphen or a look-alike letter', () => {
  it('joins a claim word split by a hyphen, and leaves other hyphens alone', () => {
    expect(normalise('Guaran-teed returns').text).toBe('Guaranteed returns');
    expect(normalise('pro-fits all round').text).toBe('profits all round');
    expect(normalise('risk-free, long-term, e-mail').text).toBe('risk-free, long-term, e-mail');
  });
  it('reads Cyrillic and Greek look-alikes inside a Latin word, and leaves whole words in those scripts alone', () => {
    expect(normalise('guaranteеd sаfe').text).toBe('guaranteed safe');
    expect(normalise('гарантия ασφαλές').text).toBe('гарантия ασφαλές');
  });
});

describe('a reminder never hides a must-fix', () => {
  it('keeps the general promise check in the UAE when the firm-status reminder is on the same line', () => {
    const r = run('Returns from the Thornwick fund are locked in at 9% a year.', 'AE');
    expect(r.findings.some((f) => f.severity === 'high' && !f.missing)).toBe(true);
  });
});
