// Two money promises read by their numbers, not their words. A pattern rule reads the wording it was written
// for; these compare the figures themselves, so a new way of saying the same thing is still read.
//
// 1. A sum that grows: two sums on one line about the reader's money, the later one bigger, as in "your
//    £5,000 becomes £9,000" or "€200 a month makes you a millionaire".
// 2. A rate by the day, night or week paid to the reader, in digits or words: "half a percent every single
//    day", "$40 into your account every night".
//
// Added after the ninth review on 5 December 2026. Each shape stands aside for prices, fees, loans, limits,
// ranges and news about the firm, where two sums or a daily figure are ordinary.

export interface ShapeHit {
  start: number;
  end: number;
  match: string;
  shape: 'sum-grows' | 'rate-by-day';
}

const CURRENCY = String.raw`(?:[£$€¥]|(?<![\w$])(?:S|HK|A|C|NZ|US)\$|\b(?:AED|SAR|USD|SGD|HKD|CAD|AUD|EUR|GBP)\s?)`;
const SCALE: Record<string, number> = { k: 1e3, thousand: 1e3, grand: 1e3, m: 1e6, million: 1e6, bn: 1e9, billion: 1e9 };
const SUM = new RegExp(
  String.raw`${CURRENCY}\s?(\d[\d,]*(?:\.\d+)?)\s?(k|m|bn|million|billion|thousand|grand)?\b` +
    String.raw`|\b(\d[\d,]*(?:\.\d+)?)\s?(k|m|bn|million|billion|thousand)?\s?(?:dollars?|pounds?|euros?|riyals?|dirhams?)\b` +
    String.raw`|\b(?:a|your\s+first|one|a\s+cool)\s+million\b|\bmillionaires?\b|\bsix[- ]figures?\b|\bseven[- ]figures?\b`,
  'gi',
);

function valueOf(m: RegExpExecArray): number {
  const raw = m[0].toLowerCase();
  if (/million(?:aire)?s?\b/.test(raw) && !/\d/.test(raw)) return 1e6;
  if (/six[- ]figure/.test(raw)) return 1e5;
  if (/seven[- ]figure/.test(raw)) return 1e6;
  const n = Number((m[1] ?? m[3] ?? '0').replace(/,/g, ''));
  const unit = (m[2] ?? m[4] ?? '').toLowerCase();
  return n * (SCALE[unit] ?? 1);
}

/** The reader's own money, or a promise made to the reader. */
const READER = /\b(?:you|your|you['’]ll|you['’]re|yours)\b/i;
/** Lines where two sums or a daily sum are ordinary: prices, fees, loans, limits, cover, the firm's own figures. */
const ORDINARY = new RegExp(
  String.raw`\b(?:fees?|charges?|costs?|prices?|priced|was|save|saving|spend|spent|off|discount\w*|loans?|borrow\w*|repay\w*` +
    String.raw`|APR|credit|mortgages?|instal?ments?|limits?|up\s+to|minimum|maximum|max|min|between|protect\w*|cover(?:s|ed|age)?` +
    String.raw`|insur\w*|compensat\w*|refund\w*|cashback|cash\s+back|bonus|rewards?|refer\w*|AUM|assets\s+under\s+management` +
    String.raw`|raised|funding|revenue|turnover|valuation|sales|salary|salaries|wages?|rent|bills?|budget\w*|target\w*` +
    String.raw`|goal|aim\w*|example|illustrat\w*|scenario|calculator|projection|gift\w*|vouchers?|prizes?|competitions?|draws?` +
    String.raw`|tickets?|orders?|baskets?|delivery|shipping|subscriptions?|memberships?)\b`,
  'i',
);
// "£100-£500" is a range. "From £100 to £10,000" is a range too, unless the line says the money grows.
const RANGE = new RegExp(
  String.raw`\d[\d,.]*\s?(?:k|m|bn)?\s*(?:-|\u2013)\s*${CURRENCY}?\s?\d|\bfrom\s+${CURRENCY}?\s?\d[\d,.]*\s?(?:k|m|bn)?\s+to\s+${CURRENCY}?\s?\d`,
  'i',
);
const GROWS = /\b(?:grows?|grew|grown|turns?|turned|becomes?|became|makes?|made|doubles?|triples?|multipl\w*|into)\b/i;

const PCT_WORDS = String.raw`(?:\d+(?:\.\d+)?\s*(?:%|per\s?cent\b|percent\b)|\b(?:half\s+a|a\s+quarter\s+of\s+a|a|one|two|three|four|five|ten)\s+(?:per\s?cent|percent)\b)`;
const PER_DAY = String.raw`(?:(?:a|per|every|each)\s+(?:single\s+)?(?:day|night|week|weekday|fortnight)|daily|nightly|weekly|fortnightly)\b`;
const RATE_BY_DAY = new RegExp(`${PCT_WORDS}[^.!?;\\n]{0,40}?${PER_DAY}|${PER_DAY}[^.!?;\\n]{0,40}?${PCT_WORDS}`, 'i');
const SUM_TO_READER_BY_DAY = new RegExp(
  String.raw`${CURRENCY}\s?\d[\d,]*(?:\.\d+)?\s?(?:k|m)?\b[^.!?\n]{0,40}?\b(?:into|to|in)\s+your\s+(?:account|wallet|pocket|bank)\b[^.!?\n]{0,30}?${PER_DAY}` +
    String.raw`|\b(?:earn|make|get|collect|receive|pocket|bank)\s+${CURRENCY}\s?\d[\d,]*(?:\.\d+)?\s?(?:k|m)?\b\s*${PER_DAY}`,
  'i',
);
/**
 * A charge or interest by the day is a cost, a limit by the day is a limit, and a price that moves by the day
 * is a risk: none is a return.
 */
const COST_BY_DAY =
  /\b(?:fees?|charges?|costs?|interest|late|overdraft|APR|borrow\w*|loans?|penalt\w*|fines?|parking|rent\w*|hire|subscription|up\s+to|limits?|margin|exchange\s+rate|transfers?|moves?|moving|swings?|falls?|drops?|volatil\w*)\b/i;
/** A line that already warns: "not guaranteed", "you could get back less", "could lose". */
const WARNED =
  /\bnot\s+guaranteed\b|\bget\s+back\s+less\b|\b(?:could|may|might|can)\s+(?:also\s+)?(?:lose|fall|go\s+down|drop)\b|\bat\s+risk\b|\bpast\s+performance\b/i;

/** The money shapes on one line, as spans of the line. */
export function moneyShapes(line: string): ShapeHit[] {
  const out: ShapeHit[] = [];
  if (line.includes('?') || WARNED.test(line)) return out;
  if (READER.test(line) && !ORDINARY.test(line) && !(RANGE.test(line) && !GROWS.test(line))) {
    const sums = [...line.matchAll(SUM)];
    for (let i = 0; i + 1 < sums.length; i++) {
      const a = sums[i]!;
      const b = sums.slice(i + 1).find((x) => valueOf(x) > valueOf(a) && valueOf(a) > 0);
      if (!b) continue;
      const start = a.index!;
      const end = b.index! + b[0].length;
      out.push({ start, end, match: line.slice(start, end), shape: 'sum-grows' });
      break;
    }
  }
  if (!COST_BY_DAY.test(line)) {
    const r = RATE_BY_DAY.exec(line) ?? (READER.test(line) ? SUM_TO_READER_BY_DAY.exec(line) : null);
    if (r) out.push({ start: r.index, end: r.index + r[0].length, match: r[0], shape: 'rate-by-day' });
  }
  return out;
}
