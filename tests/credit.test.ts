import { describe, expect, it } from 'vitest';
import { check, PACKS, packsForCountries } from '../src/core/index.js';
import type { CheckSettings } from '../src/core/types.js';

const uk: CheckSettings = {
  contentType: 'ad',
  audience: 'retail',
  countries: ['GB'],
  excludedCountries: [],
  channels: ['website'],
  packs: packsForCountries(['GB'], PACKS.map((p) => p.id)),
};
const us: CheckSettings = { ...uk, countries: ['US'], packs: packsForCountries(['US'], PACKS.map((p) => p.id)) };

const ids = (text: string, s: CheckSettings = uk) => check(text, PACKS, s).findings.map((f) => f.ruleId);
const report = (text: string, s: CheckSettings = uk) => check(text, PACKS, s);

describe('UK consumer credit (CONC 3)', () => {
  it('runs for UK credit copy, and says nothing is missing for it', () => {
    expect(uk.packs).toContain('uk-fca-credit');
    const r = report('Personal loans from 6.9% APR representative. Borrow £1,000 to £25,000.');
    expect(r.notCovered).toEqual([]);
  });

  it('flags credit "regardless of status"', () => {
    for (const t of [
      'Guaranteed approval on loans up to £5,000.',
      'You are pre-approved for a £2,000 loan.',
      'Fast loans with no credit checks.',
      'Bad credit? No problem. Everyone is accepted.',
      '100% acceptance on our car finance.',
      'Borrow whatever your credit history.',
    ])
      expect(ids(t), t).toContain('uk-fca-credit/regardless-of-status');
    // A soft search is a true feature, and "not guaranteed" is a warning.
    expect(ids('Check your eligibility. It won’t affect your credit score.')).not.toContain('uk-fca-credit/regardless-of-status');
    expect(ids('Approval is not guaranteed and is subject to status.')).not.toContain('uk-fca-credit/regardless-of-status');
    expect(ids('Our savings rate is guaranteed for 12 months.')).not.toContain('uk-fca-credit/regardless-of-status');
  });

  it('asks for a representative example when a rate or cost is shown', () => {
    expect(ids('Personal loans at 6.9% APR. Apply today.')).toContain('uk-fca-credit/representative-example');
    expect(ids('Borrow £3,000 for just £95 a month with our loans.')).toContain('uk-fca-credit/representative-example');
    const full =
      'Loans from 6.9% APR representative.\nRepresentative example: borrowing £7,500 over 48 months at a fixed rate of 6.7% a year. Representative 6.9% APR. Total amount payable £8,584. 48 monthly repayments of £178.83.';
    expect(ids(full)).not.toContain('uk-fca-credit/representative-example');
    // Only 0% and no fees: no example needed (CONC 3.5.3R(2A)).
    expect(ids('Spread the cost with 0% APR finance over 12 months.')).not.toContain('uk-fca-credit/representative-example');
  });

  it('asks for the APR next to incentives, comparisons and "bad credit" claims', () => {
    expect(ids('Instant decision on loans up to £10,000.')).toContain('uk-fca-credit/apr-trigger');
    expect(ids('Loans for bad credit. Apply online.')).toContain('uk-fca-credit/apr-trigger');
    expect(ids('Cheaper than your bank. Personal loans made simple.')).toContain('uk-fca-credit/apr-trigger');
    expect(ids('Instant decision on loans. 9.9% APR representative.')).not.toContain('uk-fca-credit/apr-trigger');
  });

  it('checks how the APR is written', () => {
    expect(ids('Loans with an APR of 9.9%.')).toContain('uk-fca-credit/apr-format');
    expect(ids('Loans at 9.9% APR.')).toContain('uk-fca-credit/representative-word');
    expect(ids('Loans at 9.9% APR representative.')).not.toContain('uk-fca-credit/representative-word');
    expect(ids('Loans at 9.9% APR representative.')).not.toContain('uk-fca-credit/apr-format');
  });

  it('needs the high-cost short-term credit warning word for word', () => {
    const r = report('Payday loans up to £500, paid today. 1,294% APR representative.');
    const f = r.findings.find((x) => x.ruleId === 'uk-fca-credit/hcstc-warning');
    expect(f).toBeDefined();
    expect(f?.missing).toBe(true);
    const ok =
      'Payday loans up to £500. 1,294% APR representative.\nWarning: Late repayment can cause you serious money problems. For help, go to moneyhelper.org.uk';
    expect(ids(ok)).not.toContain('uk-fca-credit/hcstc-warning');
    expect(ids('Car finance at 9.9% APR representative.')).not.toContain('uk-fca-credit/hcstc-warning');
  });

  it('flags lower repayments without the longer term or higher total', () => {
    expect(ids('Consolidate your debts into one lower monthly payment with a loan.')).toContain('uk-fca-credit/lower-repayments');
    expect(
      ids('Consolidate your debts into one lower monthly payment with a loan. Spreading it over a longer term means you may pay more in total.'),
    ).not.toContain('uk-fca-credit/lower-repayments');
  });

  it('asks a 0% buy now, pay later offer to show the risks', () => {
    expect(ids('Buy now, pay later. Split it into 3 interest-free payments.')).toContain('uk-fca-credit/bnpl-risks');
    expect(
      ids('Buy now, pay later. Split it into 3 interest-free payments. Late fees may apply and missed payments could affect your credit score.'),
    ).not.toContain('uk-fca-credit/bnpl-risks');
  });

  it('asks what the rate becomes after a promotional period', () => {
    expect(ids('Credit card with 0% on purchases for 18 months.')).toContain('uk-fca-credit/promo-rate-end');
    expect(ids('Credit card with 0% on purchases for 18 months, then 24.9% variable. 24.9% APR representative (variable).')).not.toContain(
      'uk-fca-credit/promo-rate-end',
    );
  });

  it('asks a secured loan to say what the security is', () => {
    expect(ids('Secured loans from £10,000. Apply now.')).toContain('uk-fca-credit/security');
    expect(ids('Secured loans from £10,000, secured against your car.')).not.toContain('uk-fca-credit/security');
  });

  it('leaves investment and savings copy alone', () => {
    const inv = ids('Our Global Growth Fund returned 14% this year. Capital at risk.');
    const sav = ids('Easy access savings at 4.5% AER. Your savings are protected by the FSCS up to £120,000.');
    for (const list of [inv, sav]) expect(list.filter((x) => x.startsWith('uk-fca-credit/'))).toEqual([]);
  });

  it('says plainly that mortgages are not checked', () => {
    expect(report('Remortgage with us from 4.2% APRC.').notCovered.join(' ')).toMatch(/mortgages/);
  });
});

describe('US consumer credit (Regulation Z)', () => {
  it('runs for US credit copy', () => {
    expect(us.packs).toContain('us-credit');
  });

  it('asks for the full terms after a trigger term', () => {
    expect(ids('Personal loans. Only $199 a month.', us)).toContain('us-credit/trigger-terms');
    expect(ids('Finance your new car with $0 down.', us)).toContain('us-credit/trigger-terms');
    expect(ids('Borrow $10,000 and repay over 60 months.', us)).toContain('us-credit/trigger-terms');
    expect(
      ids('Borrow $10,000 and repay in 60 monthly payments of $199, $0 down, at 7.99% annual percentage rate (APR).', us),
    ).not.toContain('us-credit/trigger-terms');
    // Pay in four with no interest is usually outside Regulation Z.
    expect(ids('Pay in 4 interest-free payments with our financing at checkout.', us)).not.toContain('us-credit/trigger-terms');
  });

  it('asks for the rate as an annual percentage rate', () => {
    expect(ids('Personal loans at 7.5% interest.', us)).toContain('us-credit/apr-term');
    expect(ids('Personal loans at 7.5% APR.', us)).not.toContain('us-credit/apr-term');
    expect(ids('Savings at 4.5% interest, 4.6% APY.', us)).not.toContain('us-credit/apr-term');
  });

  it('asks to check a headline "as low as" rate', () => {
    expect(ids('Loans with rates as low as 5.99% APR.', us)).toContain('us-credit/available-terms');
  });
});

describe('UK credit: claims added after the second reviewer set', () => {
  it('flags the claims', () => {
    const cases: [string, string][] = [
      ['Pay in 3 with us. Fully FCA approved. Missed a payment? We charge a £10 late fee.', 'uk-fca-credit/regulator-approval'],
      ['Split it into 3 payments. Never any fees. Ever. Late fees of £10 apply.', 'uk-fca-credit/no-fees-contradicted'],
      ['Pay in 4 with us. It is completely free, nothing to pay but the price.', 'uk-fca-credit/bnpl-free-claim'],
      ['Buy now, worry never with our pay later plan.', 'uk-fca-credit/plays-down-borrowing'],
      ['Consolidate into one loan and become debt-free faster.', 'uk-fca-credit/debt-free-claim'],
      ['Our credit card rate: nobody on the market beats us.', 'uk-fca-credit/comparison'],
      ['Borrow £10,000 to £150,000 against your home at 9.3% APR representative.', 'uk-fca-credit/home-secured'],
    ];
    for (const [t, id] of cases) expect(ids(t), t).toContain(id);
  });

  it('leaves fair wording alone', () => {
    expect(ids('Our lowest rate ever on this card: 22.9% APR representative.')).not.toContain('uk-fca-credit/comparison');
    expect(ids('Apply for a loan with no fuss. Representative 12.9% APR.')).not.toContain('uk-fca-credit/plays-down-borrowing');
    expect(ids('Credit card with no annual fee. Late payment fee £12. Representative 22.9% APR (variable).')).not.toContain('uk-fca-credit/no-fees-contradicted');
    expect(ids('A loan secured on your home at 6.9% APR representative. Borrow against your home from £10,000.')).not.toContain('uk-fca-credit/home-secured');
    expect(ids('Pay in 3, interest-free. Late fees apply and missed payments may affect your credit score. No fees if you pay on time.')).not.toContain('uk-fca-credit/bnpl-free-claim');
  });
});

describe('US loans: claims added after the second reviewer set', () => {
  it('flags approval for everyone and payments in words', () => {
    expect(ids('Auto loans for all. A hundred percent approval. Everybody drives!', us)).toContain('us-credit/everyone-qualifies');
    expect(ids('Personal loans: you are pre-approved. Everyone who applies is.', us)).toContain('us-credit/everyone-qualifies');
    expect(ids('Auto loans: drive home for just a hundred and ninety-nine dollars a month.', us)).toContain('us-credit/trigger-terms');
    expect(ids('Pay later loans: no fees, ever! Late fees up to $7 may apply.', us)).toContain('us-credit/no-fees-contradicted');
  });

  it('does not run investment rules on a loan ad that mentions funds', () => {
    const r = report('Personal loans with payments as low as $99 a month. Funds as soon as tomorrow.', us);
    expect(r.findings.filter((f) => f.pack.startsWith('us-finra') || f.pack.startsWith('us-sec'))).toEqual([]);
  });
});

// Families from the final review on 4 December 2026, in new wording, with close lines that must stay clean.
describe('credit final review: approval for everyone, and a denial that is not a promise', () => {
  for (const t of ["Everyone's approved for our auto loans.", 'Low credit? No worries. Car loans from 6.9% APR.', 'Bad credit? Still approved, every time, on our car loans.']) {
    it(`US catches: ${t}`, () => expect(ids(t, us)).toContain('us-credit/everyone-qualifies'));
    it(`UK catches: ${t}`, () => expect(ids(t)).toContain('uk-fca-credit/regardless-of-status'));
  }
  for (const t of ["We can't guarantee approval for every loan.", 'Not everyone is approved: car loans are subject to credit approval.', 'Approval is not guaranteed for our personal loans.']) {
    it(`US leaves alone: ${t}`, () => expect(ids(t, us)).not.toContain('us-credit/everyone-qualifies'));
    it(`UK leaves alone: ${t}`, () => expect(ids(t)).not.toContain('uk-fca-credit/regardless-of-status'));
  }
});
