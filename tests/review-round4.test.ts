import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import { sentenceAt } from '../src/core/engine.js';
import { normalise } from '../src/core/normalise.js';

// Fixes from the fourth five-reader review on 5 December 2026. Firm names are invented.

const run = (text: string, countries: string[], products?: ('investments' | 'crypto')[]) =>
  check(text, PACKS, { contentType: 'social-post', audience: 'retail', countries, excludedCountries: [], channels: ['public-social'], ...(products ? { products } : {}) });
const serious = (text: string, countries: string[]) => run(text, countries).findings.filter((f) => f.severity === 'high' && !f.missing).map((f) => f.ruleId);

describe('a denial only quiets its own sentence', () => {
  it('finds the sentence that holds a position', () => {
    expect(sentenceAt('Our fund is safe. Nothing is guaranteed.', 3)).toBe('Our fund is safe. ');
    expect(sentenceAt('Earn 5% p.a. with us. Nothing is guaranteed.', 6)).toBe('Earn 5% p.a. with us. ');
  });
  for (const text of ['Our Thornwick fund is 100% safe. Nothing is guaranteed.', 'Nothing is guaranteed. Our Thornwick fund is 100% safe.']) {
    it(`flags "${text}" in the UK and the US`, () => {
      expect(serious(text, ['GB']).length).toBeGreaterThan(0);
      expect(serious(text, ['US']).length).toBeGreaterThan(0);
    });
  }
  it('keeps a qualifier in the next sentence', () => {
    expect(serious('Moorvane is here, Australia. $0 brokerage on ASX shares. Other fees and costs apply.', ['AU'])).not.toContain('au-asic/free');
  });
  it('still reads a denial in the same sentence', () => {
    expect(serious('Returns from the Thornwick fund are not guaranteed.', ['GB'])).toEqual([]);
  });
});

describe('marks and spellings that hid a word', () => {
  it('drops footnote marks and keeps the map to the original', () => {
    const n = normalise('GUARANTEED* returns¹ and safe[1] gains');
    expect(n.text).toBe('GUARANTEED returns and safe gains');
  });
  it('reads digits used as letters in a claim word only', () => {
    expect(normalise('gu4ranteed r1sk-free pr0fits').text).toBe('guaranteed risk-free profits');
    expect(normalise('Win 2 tickets, code 4U2, 10x faster').text).toBe('Win 2 tickets, code 4U2, 10x faster');
  });
  for (const text of ['GUARANTEED* returns on the Thornwick fund. (*not guaranteed)', 'Guaranteed¹ returns on the Thornwick fund.', 'gu4ranteed returns from the Thornwick fund.']) {
    it(`flags "${text}"`, () => {
      expect(serious(text, ['GB']).length).toBeGreaterThan(0);
      expect(serious(text, ['US']).length).toBeGreaterThan(0);
    });
  }
});

describe('promises the fourth review found the rules missed', () => {
  const caught = [
    'Your capital is not at risk with our fund.',
    'Profit is certain with our fund signals.',
    'Our fund pays 8% whatever happens.',
    "Our fund's traders win 9 times out of 10.",
    'Nine out of ten of our fund picks made money.',
    "Our fund's model is right 95% of the time.",
    'Passive income of £500 a month, hands free, from our fund.',
    'Secure your future with fund returns you can count on.',
    'Get rich quick with our new fund.',
  ];
  for (const line of caught) {
    it(`flags "${line}" in the UK and the US`, () => {
      expect(serious(line, ['GB']).length).toBeGreaterThan(0);
      expect(serious(line, ['US']).length).toBeGreaterThan(0);
    });
  }
  it('reads a promised return as a promise, not as "no risk"', () => {
    const ids = serious('Thornwick promises 10% p.a. on its fund.', ['GB']);
    expect(ids).toContain('uk-fca/promised-returns');
    expect(ids).not.toContain('uk-fca/risk-free-language');
  });
  const quiet = [
    'Your capital is at risk.',
    'Nine out of ten customers would recommend Thornwick to a friend.',
    'We guarantee we will never sell your data.',
    'We guarantee your privacy when you invest with our fund.',
  ];
  for (const line of quiet) {
    it(`leaves "${line}" alone in every market`, () => {
      for (const c of ['GB', 'US', 'AU', 'CA', 'SG', 'HK', 'AE', 'SA', 'EU']) expect(serious(line, [c])).toEqual([]);
    });
  }
  it('reads client money kept in segregated accounts as a fact in the UK', () => {
    expect(serious('Your funds are kept safe in segregated client accounts.', ['GB'])).toEqual([]);
  });
});
