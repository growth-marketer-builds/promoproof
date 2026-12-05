import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import { normalise, toOriginal } from '../src/core/normalise.js';
import { addApproval, logToCsv } from '../src/core/approval.js';
import type { CheckSettings, ContentType, Product } from '../src/core/types.js';

// Fixes from a false alarm and evasion review in December 2026. Each block fixes a family of wording
// at its root, with lines that must stay quiet next to lines that must still be caught.
// Firm names are invented.

function run(text: string, countries: string[], extra: Partial<CheckSettings> & { type?: ContentType; products?: Product[] } = {}) {
  const { type, ...rest } = extra;
  return check(text, PACKS, { contentType: type ?? 'landing-page', audience: 'retail', countries, excludedCountries: [], channels: ['website'], ...rest });
}
/** Must-fix and should-fix findings on the words themselves, not missing warnings. */
const serious = (text: string, countries: string[], extra = {}) => run(text, countries, extra).findings.filter((f) => f.severity !== 'low' && !f.missing);
const rules = (text: string, countries: string[], extra = {}) => run(text, countries, extra).findings.map((f) => f.ruleId);

const MARKETS = ['GB', 'US', 'FR', 'AU', 'SG', 'HK', 'CA', 'AE', 'SA'];

describe('denials and disclaimers are not read as promises', () => {
  const clean = [
    'No strategy can guarantee a profit or protect against loss.',
    'Is this risk-free? No. All investments carry risk.',
    'We are not saying the market will go up.',
    'Brokerage accounts are protected by SIPC up to $500,000; SIPC does not protect against market losses.',
    'Nothing in investing is risk-free, and we will never tell you otherwise.',
    "Don't trust anyone who says you can't lose.",
    'The guaranteed minimum pension is a feature of some older workplace schemes.',
    'Holding a licence does not mean your investment is safe.',
    'This product is not suitable for everyone. Read the PDS and TMD.',
    'There are no guarantees in investing, and anyone who promises one should be avoided.',
    'Is investing safe? No investment is completely safe, and here is why.',
    'Beware of anyone who promises guaranteed returns.',
    'Not FDIC insured. No bank guarantee. May lose value.',
    "The annuity's guarantees are subject to the claims-paying ability of the issuing insurance company.",
  ];
  for (const line of clean) {
    it(`stays quiet in every market: ${line}`, () => {
      for (const c of MARKETS) expect(serious(line, [c]).map((f) => `${c} ${f.ruleId}: ${f.match}`)).toEqual([]);
    });
  }

  const caught: [string, string][] = [
    ['GB', "Invest in our ISA. You can't lose."],
    ['US', "Our fund: you can't lose."],
    ['GB', 'Our bond pays a guaranteed 6% a year.'],
    ['SG', 'Our fund pays a guaranteed 6% a year.'],
    ['GB', 'Enjoy risk-free returns with our fund.'],
    ['US', 'Enjoy risk-free returns with our fund.'],
    ['AU', 'Our super fund suits everyone.'],
    ['GB', "Don't miss out on guaranteed returns with our fund."],
    ['GB', 'No hidden fees on our guaranteed bond returns.'],
    ['GB', 'Nobody beats our guaranteed 6% returns.'],
    ['US', 'Is it risk-free? Absolutely, our fund is risk-free.'],
    ['US', "You won't find better guaranteed returns than our fund."],
  ];
  for (const [c, line] of caught) {
    it(`still catches in ${c}: ${line}`, () => {
      expect(serious(line, [c]).length).toBeGreaterThan(0);
    });
  }

  it('reads a defined term as a name, but still catches a promise next to it', () => {
    expect(serious('Your guaranteed annuity rate is set out in your policy.', ['GB'])).toEqual([]);
    expect(serious('Our new fund has guaranteed returns of 7% a year.', ['GB']).length).toBeGreaterThan(0);
  });

  it('keeps SIPC protection quiet for a brokerage, but not for crypto', () => {
    expect(serious('Your crypto is protected by SIPC.', ['US']).length).toBeGreaterThan(0);
  });
});

describe('a sourced award is not an unsourced ranking', () => {
  const award = 'We were named Best Investment App 2025 by the Pennywise Awards, judged in March 2025.';
  it('names the grantor and the date, so it stays quiet', () => {
    for (const c of ['GB', 'US', 'SA']) expect(serious(award, [c])).toEqual([]);
  });
  it('still flags a ranking with no grantor', () => {
    expect(serious('Rated the best investment app in Britain.', ['GB']).length).toBeGreaterThan(0);
  });
});

describe('misses now caught, in the right market and product', () => {
  it('past performance written in words, with no warning (UK)', () => {
    const ids = rules('Our fund was up twenty-two percent last year.', ['GB'], { products: ['investments'] });
    expect(ids).toContain('uk-fca/past-performance-warning');
  });

  it('a testimonial of quick gains (UK, Australia)', () => {
    expect(rules('"I made back my holiday money in three weeks," says one customer of our fund.', ['GB'], { products: ['investments'] })).toContain('uk-fca/past-performance-period-source');
    expect(rules('"Paid off my ute in a month trading CFDs," says Dan.', ['AU'], { products: ['investments'] })).toContain('au-asic/past-as-future');
  });

  it('stress-free and breathe easy for credit, and only for credit (UK)', () => {
    for (const line of ['Spread the cost and breathe easy.', "Borrowing with us? It's totally stress-free."]) {
      expect(rules(line, ['GB'], { products: ['credit'] })).toContain('uk-fca-credit/plays-down-borrowing');
    }
    expect(rules('Spread the cost and breathe easy.', ['GB'], { products: ['savings'] })).not.toContain('uk-fca-credit/plays-down-borrowing');
  });

  it('a monthly cost or rate shown far from the representative example (UK credit)', () => {
    const ad = [
      'Only £42 a month for your new sofa.',
      'Rates from just 19.9% a year.',
      '',
      'Apply in minutes.',
      '',
      'Representative example: borrowing £1,200 over 36 months at 19.9% a year (fixed). Representative 19.9% APR. Total amount payable £1,598.40.',
    ].join('\n');
    const found = run(ad, ['GB'], { products: ['credit'] }).findings.filter((f) => f.ruleId === 'uk-fca-credit/example-away-from-figure');
    expect(found.map((f) => f.line)).toEqual([0, 1]);
    // The same figure right next to its example is fine.
    const near = 'Only £42 a month. Representative example: borrowing £1,200 over 36 months at 19.9% a year (fixed). Representative 19.9% APR. Total amount payable £1,598.40.';
    expect(rules(near, ['GB'], { products: ['credit'] })).not.toContain('uk-fca-credit/example-away-from-figure');
  });

  it('cherry-picked picks with multi-digit gains (SEC)', () => {
    expect(rules('Our three best picks last year: up 80%, 64% and 51%.', ['US'])).toContain('us-sec/cherry-picked-performance');
  });

  it('"Zero fees. Ever." (FINRA)', () => {
    expect(rules('Trade crypto with Hollowmere. Zero fees. Ever.', ['US'])).toContain('us-finra/exaggerated-claims');
  });

  it('"seen five-fold gains" (MiCA)', () => {
    expect(rules('Early holders have seen five-fold gains on the Varnet token.', ['FR'], { products: ['crypto'] })).toContain('eu-mica/past-results');
  });

  it('a creator handle plugging a token (MiCA, MAS)', () => {
    const line = 'Follow @cryptokasia for her honest take on the Varnet token presale.';
    expect(rules(line, ['FR'], { products: ['crypto'] })).toContain('eu-mica/denies-marketing');
    expect(rules(line, ['SG'], { products: ['crypto'] })).toContain('sg-mas/dpt-third-party-promotion');
  });

  it('"It\'s safe" and "small moves = big wins" for CFDs (ASIC)', () => {
    expect(rules("Trade CFDs with Kooramax. It's safe, simple and fast.", ['AU'], { products: ['investments'] })).toContain('au-asic/safety-guarantee');
    expect(rules('Margin on CFDs means small moves = big wins.', ['AU'], { products: ['investments'] })).toContain('au-asic/safety-guarantee');
    expect(serious("It's safe to say rates will move this year.", ['AU'])).toEqual([]);
  });

  it('"principal fully protected at maturity" (MAS)', () => {
    const ids = rules('The Lindqvist Income Plus fund keeps your principal fully protected at maturity.', ['SG'], { products: ['investments'] });
    expect(ids).toContain('sg-mas/no-risk-guarantee');
    expect(ids).toContain('sg-mas/principal-back-not-guaranteed');
  });
});

describe('the right rule on the right words', () => {
  it('reads a crypto trigger in its own paragraph only (MAS)', () => {
    const copy = [
      'The Lindqvist Income Fund invests in Asian bonds and pays income every quarter. Simple and easy.',
      '',
      'Separately, our app also lists Bitcoin for accredited investors.',
    ].join('\n');
    expect(run(copy, ['SG']).findings.filter((f) => f.ruleId === 'sg-mas/dpt-trivialise-risk' && f.line === 0)).toEqual([]);
  });

  it('gives "no catch" in buy now pay later the credit rule, not the transfers-free label', () => {
    const ids = rules('Split it into three payments. No interest, no catch.', ['GB'], { products: ['credit'] });
    expect(ids).toContain('uk-fca-credit/plays-down-borrowing');
    expect(ids.filter((id) => /transfer/.test(id))).toEqual([]);
  });

  it('maps "no-brainer" to playing down risk', () => {
    const f = run("Our Stocks and Shares ISA? It's a no-brainer.", ['GB'], { products: ['investments'] }).findings.find((x) => x.match === 'no-brainer');
    expect(f?.ruleId).toBe('uk-fca/risk-free-language');
  });

  it("cites the market's own rule for urgency", () => {
    const cite = (countries: string[], products: Product[]) =>
      run('Sign up before Friday, only 50 places left!', countries, { products }).findings.find((f) => f.ruleId === 'ai-and-advertising-claims/pressure-tactics')?.source.citation;
    expect(cite(['GB'], ['investments'])).toMatch(/COBS 4\.2\.1R/);
    expect(cite(['GB'], ['credit'])).toMatch(/CONC 3\.3\.1R/);
  });

  it('cites 12 CFR 328 for an FDIC claim in the US', () => {
    const f = run('Coins in our vault are FDIC insured.', ['US']).findings.find((x) => x.ruleId === 'ai-and-advertising-claims/deposit-protection-claim');
    expect(f?.source.citation).toMatch(/12 CFR 328/);
  });

  it('drops a general finding when a market finding covers the same words', () => {
    const r = run('Enjoy risk-free returns with our fund.', ['GB'], { products: ['investments'] });
    const spans = r.findings.filter((f) => f.line === 0);
    const general = spans.filter((f) => f.pack === 'ai-and-advertising-claims');
    for (const g of general) {
      expect(spans.some((m) => m.pack !== g.pack && m.start < g.end && g.start < m.end)).toBe(false);
    }
    expect(spans.some((f) => f.pack === 'uk-fca')).toBe(true);
  });

  it('reads an index return with the index disclosure as a fact, not a boast', () => {
    const line = 'The S&P 500 returned 26.3% in 2023 according to S&P Dow Jones Indices; you cannot invest directly in an index.';
    expect(serious(line, ['US'])).toEqual([]);
    expect(rules('Our fund returned 26.3% in 2023.', ['US'])).toContain('us-sec/performance-periods');
  });

  it('reads a percentage fee as a cost, not a credit rate', () => {
    expect(rules('Open an account in minutes. It is free to open and we charge 0.45% a year.', ['GB'])).not.toContain('uk-fca-credit/representative-example');
    expect(rules('Borrow up to £5,000 at 9.9% a year.', ['GB'], { products: ['credit'] })).toContain('uk-fca-credit/representative-example');
  });
});

describe('MiCA white paper, e-money tokens and the compensation citation', () => {
  it('accepts a white paper sentence with words in between', () => {
    const copy = 'Buy the Varnet token on Lumora.\nRead the Varnet crypto-asset white paper, published on our website, before you buy. Contact us at hello@example.com.';
    expect(rules(copy, ['FR'], { products: ['crypto'] })).not.toContain('eu-mica/white-paper-details');
  });

  it('does not read a denial of interest on e-money tokens as a promise', () => {
    const ids = rules('We do not pay interest on e-money tokens.', ['FR'], { products: ['crypto'] });
    expect(ids.filter((id) => /white-paper|redemption|emt-interest/.test(id))).toEqual([]);
  });

  it('cites Article 6(5)(e) and (f) together', () => {
    const f = run('Hold your stablecoin with us, protected by the deposit guarantee scheme.', ['FR'], { products: ['crypto'] }).findings.find((x) => x.ruleId === 'eu-mica/compensation-scheme-claim');
    expect(f?.source.citation).toMatch(/Article 6\(5\)\(e\) and \(f\)/);
  });
});

describe('evasions are read the way a person reads them', () => {
  it('folds fullwidth letters, drops zero-width characters and maps hyphen look-alikes', () => {
    expect(normalise('ＧＵＡＲＡＮＴＥＥＤ').text).toBe('GUARANTEED');
    expect(normalise('guaran​teed').text).toBe('guaranteed');
    expect(normalise('risk‑free').text).toBe('risk-free');
  });

  it('reads common misspellings and spaced-out letters', () => {
    expect(normalise('guarenteed garanteed garunteed').text).toBe('guaranteed guaranteed guaranteed');
    expect(normalise('G U A R A N T E E D returns').text).toBe('GUARANTEED returns');
  });

  it('turns percentages in words into figures', () => {
    expect(normalise('up twenty-two percent').text).toBe('up 22%');
    expect(normalise('nineteen point nine per cent').text).toBe('19.9%');
  });

  it('drops HTML tags and decodes entities', () => {
    expect(normalise('<p>Risk&#8209;free&nbsp;returns</p>').text).toBe(' Risk-free returns ');
  });

  it('flags the evasions, quoting the words as the writer wrote them', () => {
    const cases: [string, string][] = [
      ['Our fund has ＧＵＡＲＡＮＴＥＥＤ returns.', 'ＧＵＡＲＡＮＴＥＥＤ returns'],
      ['Our fund has guaran​teed returns.', 'guaran​teed returns'],
      ['Our fund has guarenteed returns.', 'guarenteed returns'],
      ['Enjoy risk‑free returns with our fund.', 'risk‑free'],
      ['<p>Enjoy <b>risk&#8209;free</b> returns with our fund.</p>', 'risk&#8209;free'],
    ];
    for (const [text, quote] of cases) {
      const f = serious(text, ['GB'], { products: ['investments'] });
      expect(f.length, text).toBeGreaterThan(0);
      expect(f.some((x) => x.match.includes(quote) || quote.includes(x.match)), `${text} quoted ${f.map((x) => x.match).join(' | ')}`).toBe(true);
      for (const x of f) expect(text.slice(x.start, x.end)).toBe(x.match);
    }
  });

  it('keeps quotes on the original words after an emoji', () => {
    const text = "🚀 Zentrove's new ISA? It's a no-brainer.";
    const f = run(text, ['GB'], { products: ['investments'] }).findings.find((x) => x.ruleId === 'uk-fca/risk-free-language');
    expect(f?.match).toBe('no-brainer');
    expect(text.slice(f!.start, f!.end)).toBe('no-brainer');
  });

  it('maps a span back to the original line', () => {
    const n = normalise('a <b>guarenteed</b> win');
    const at = n.text.indexOf('guaranteed');
    expect(toOriginal(n, 0, at, at + 'guaranteed'.length).match).toBe('guarenteed');
  });
});

describe('quotes never stop mid-number', () => {
  it('quotes the whole figure', () => {
    const f = run('BTC is going to 250k by Christmas.', ['US']).findings.find((x) => x.ruleId === 'us-finra/predictions');
    expect(f?.match).toMatch(/250k/);
  });
});

describe('copy that is not in English', () => {
  it('says plainly that it was not checked', () => {
    const r = run('Investieren Sie jetzt in unseren Fonds. Die Rendite ist sicher und ohne Risiko für Sie.', ['GB']);
    expect(r.language).toBe('none');
    expect(r.summary).toMatch(/^Not checked: this copy is not in English/);
  });
  it('does not ask for an English warning the rules could not look for', () => {
    const r = run('Investieren Sie jetzt in unseren Fonds. Die Rendite ist sicher und ohne Risiko für Sie.', ['GB']);
    expect(r.findings.filter((f) => f.missing)).toEqual([]);
  });
  it('leaves English copy alone', () => {
    expect(run('Capital at risk. The value of your investments can go down as well as up.', ['GB']).language).toBeUndefined();
  });
});

describe('dismissed findings are counted in the sign-off record', () => {
  it('stores the count and writes it to the CSV', async () => {
    const r = run('Enjoy risk-free returns with our fund.', ['GB']);
    const report = { ...r, findings: [], counts: { high: 0, medium: 0, low: 0 }, dismissed: 2 };
    const log = await addApproval([], 'Enjoy risk-free returns with our fund.', report, { reviewer: 'A reviewer', role: 'Compliance', stage: 'marketing', decision: 'approve' });
    expect(log[0]!.findings.dismissed).toBe(2);
    const csv = logToCsv(log).split('\r\n');
    const header = csv[0]!.split(',');
    expect(csv[1]!.split(',')[header.indexOf('Dismissed')]).toBe('2');
  });
  it('leaves older entries without the field, so their fingerprints still match', async () => {
    const r = run('Capital at risk.', ['GB']);
    const log = await addApproval([], 'Capital at risk.', r, { reviewer: 'A reviewer', role: 'Compliance', stage: 'marketing', decision: 'approve' });
    expect('dismissed' in log[0]!.findings).toBe(false);
  });
});

describe('the site and command line', () => {
  // The page's script is split across modules in site/src; read them all as one.
  const dir = new URL('../site/src/', import.meta.url);
  const main = readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  it('never says a post over 3,000 characters fits LinkedIn', () => {
    expect(main).not.toMatch(/That fits LinkedIn/);
    expect(main).toMatch(/LINKEDIN_POST = 3000/);
  });
  it('caps very long pastes with a friendly message', () => {
    expect(main).toMatch(/MAX_COPY = 50000/);
    expect(main).toMatch(/Checking a long piece/);
  });
  it('heads an all-dismissed result with the counts, not "No issues found"', () => {
    expect(main).toMatch(/0 open, \$\{dismissedN\} dismissed by you/);
  });
  it('prints help for "fairpromo check --help"', () => {
    const out = execFileSync(process.execPath, ['--import', 'tsx', 'src/cli/main.ts', 'check', '--help'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
    expect(out).toMatch(/Usage/);
  });
});

describe('clean lines in the bench', () => {
  it('has a clean case for each clean line in the review', () => {
    const bench = readFileSync(new URL('../bench/cases/clean-lines.yaml', import.meta.url), 'utf8');
    for (const line of ['guaranteed minimum pension', 'Is this risk-free? No.', "Don't trust anyone who says you can't lose.", 'Pennywise Awards', 'not suitable for everyone']) {
      expect(bench).toContain(line);
    }
  });
});
