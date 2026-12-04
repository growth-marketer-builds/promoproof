import { PRODUCTS, PRODUCT_LABELS } from './types.js';
import type { CheckSettings, Finding, Product, Report, Rule, RulePack, Severity } from './types.js';
import { readability } from './readability.js';

export const DISCLAIMER =
  "FairPromo is a pre-check, not legal advice. It can miss issues and can flag lines that are fine. A qualified compliance or legal professional must review and approve every communication before it is published. “No issues found by FairPromo” does not mean a communication is compliant. The software is provided as is, without warranty, under the PolyForm Shield License 1.0.0.";

/** Which packs cover which countries. The AI and advertising claims pack runs everywhere. */
export const COUNTRY_PACKS: Record<string, string[]> = {
  GB: ['uk-fca', 'uk-fca-credit'],
  US: ['us-sec', 'us-finra', 'us-credit'],
  CA: ['ca-ciro'],
  SG: ['sg-mas'],
  HK: ['hk-sfc'],
  AU: ['au-asic'],
  AE: ['uae'],
  SA: ['saudi-cma'],
};
export const EU_COUNTRIES = [
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT',
  'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE',
];
for (const c of EU_COUNTRIES) COUNTRY_PACKS[c] = ['eu-mica'];
export const ALWAYS_PACKS = ['ai-and-advertising-claims'];

export function packsForCountries(countries: string[], available: string[]): string[] {
  const wanted = new Set<string>(ALWAYS_PACKS);
  for (const c of countries) for (const p of COUNTRY_PACKS[c.toUpperCase()] ?? []) wanted.add(p);
  return [...wanted].filter((p) => available.includes(p));
}

const regexCache = new Map<string, RegExp>();
function re(pattern: string, global = false): RegExp {
  const key = (global ? 'g:' : '') + pattern;
  let r = regexCache.get(key);
  if (!r) {
    r = new RegExp(pattern, global ? 'gi' : 'i');
    regexCache.set(key, r);
  }
  r.lastIndex = 0;
  return r;
}

/**
 * Words that deny the claim that follows them: "we can't guarantee", "nobody can promise you a",
 * "there is no such thing as a", "not". Only a short run of linking words may sit between the denial
 * and the match, so "don't miss out on guaranteed returns" is still read as a promise. A denial
 * of two things at once, as in "not backed or guaranteed by any government", denies both.
 */
const NEGATION = new RegExp(
  String.raw`(?:^|[^\w'’])(?:can(?:'|’)?t|cannot|can\s+not|could(?:n(?:'|’)?t|\s+not)|nobody|no[\s-]?one|nothing|none|no|not|never|do\s+not|don(?:'|’)?t|does\s+not|doesn(?:'|’)?t|did\s+not|didn(?:'|’)?t|will\s+not|won(?:'|’)?t|isn(?:'|’)?t|aren(?:'|’)?t|wasn(?:'|’)?t|no\s+such\s+thing\s+as)` +
    String.raw`(?:\s+(?:can|could|will|would|be|ever|always|really|fully|completely|totally|entirely|truly|honestly|100%|an?|any|the|your|you|our|its?|this|that|such|is|are|offer|offers|promise|promises|give|gives|provide|provides|make|makes|say|says|claim|claims|call|calls|guarantee|guarantees|investments?|funds?|products?|portfolios?|money|capital|returns?|income|profits?|crypto|coins?|tokens?|thing|as|been|being|you(?:'|’)ll|we(?:'|’)ll|it(?:'|’)ll|they(?:'|’)ll|\w+(?:ed|en),?\s+(?:or|nor)))*\s+$`,
  'i',
);
// "There is no safer place" and "never been a better time" deny nothing: a comparative after the denial still makes the claim.
const COMPARATIVE = /^(?:safer|better|more|less|lower|higher|bigger|greater|easier|surer)\b/i;
/**
 * A promise denied with a short subject in between: "we can't promise this rate will", "no one can
 * guarantee the fund will", "we don't know if prices will". The subject may be any few words, so
 * the denial covers what follows the modal. It never reaches back past the end of a sentence.
 */
const DENIED_PROMISE = new RegExp(
  String.raw`(?:^|[^\w'’])(?:can(?:'|’)?t|cannot|can\s+not|could(?:n(?:'|’)?t|\s+not)|won(?:'|’)?t|will\s+not|don(?:'|’)?t|do\s+not|doesn(?:'|’)?t|does\s+not|never|nobody\s+can|no[\s-]?one\s+can)` +
    String.raw`\s+(?:\w+\s+)?(?:promise|guarantee|say|claim|predict|know\s+(?:for\s+sure\s+)?(?:if|whether|that))\s+(?:that\s+)?(?:(?:[\w%'’-]+\s+){0,4}?(?:will|would|can|could|is|are|to)|there(?:'|’)s|there\s+(?:is|are|will\s+be)|it(?:'|’)s|you(?:'|’)ll|you(?:'|’)re)(?:\s+(?:always|ever|still|be|keep|continue\s+to|definitely|really))*\s+$`,
  'i',
);
function negated(lineText: string, start: number, match: string): boolean {
  if (COMPARATIVE.test(match)) return false;
  const before = lineText.slice(Math.max(0, start - 80), start);
  return NEGATION.test(before) || DENIED_PROMISE.test(before.replace(/^.*[.!?]\s/s, ''));
}

function anyMatch(patterns: string[] | undefined, text: string): boolean {
  return (patterns ?? []).some((p) => re(p).test(text));
}

/** Whether a rule runs for these settings and products, before its own patterns are read. */
export function ruleApplies(rule: Rule, settings: CheckSettings, products: Product[]): boolean {
  if (rule.contentTypes && !rule.contentTypes.includes(settings.contentType)) return false;
  if (rule.audiences && !rule.audiences.includes(settings.audience)) return false;
  if (rule.products && !rule.products.some((p) => products.includes(p))) return false;
  return true;
}

/** Words that say what the copy promotes. Several can match, and copy with none runs every rule. */
const PRODUCT_WORDS: Record<Product, string> = {
  crypto: String.raw`\b(crypto\w*|bitcoin|btc|eth(ereum)?|solana|tokens?|tokeni[sz]\w*|stablecoins?|usdt|usdc|defi|nfts?|web3|blockchain|altcoins?|memecoins?|coins?|(virtual|digital)\s+assets?|staking|airdrops?|hodl|on-?chain|monero|xmr|zcash|privacy\s+coins?|VARA|MiCA|CASPs?|(?<!(?:apple|google|samsung|mobile|phone|digital|leather|payment|pay|your|the)\s)(?<!e-)wallets?(?!\s+(?:app\s+)?(?:pay|top[- ]?ups?|friendly|will))|redeem\w*\s+(?:\w+\s+){0,3}at\s+par\s+(?:value\s+)?(?:at\s+any\s+time|on\s+(?:request|demand)))\b`,
  // A promise that money will grow, double or be worth more is an investment claim, whatever the copy calls the pot.
  investments: String.raw`\b(invest\w*|funds?\b(?!\s+(in|into|to|could|will|can|arrive|reach|available|sent|paid|released?|as\s+soon|at\s+(closing|completion)|same|the\s+same|today|tomorrow|next|the|your|a|an|it|this|that|my|our)\b)|portfolios?|shares|(?<!in\s)stocks?|equit(y|ies)|bonds?|isas?|sipps?|pensions?|etfs?|returns?|dividends?|wealth|trading|trade|brokerage|securities|pots?|will\s+(double|triple|\d+x)|(grow|worth)\b[^.\n]{0,25}\d+(\.\d+)?\s?%)`,
  savings: String.raw`\b(savings?|savers?|aer|easy[\s-]access|fixed[\s-]rate\s+(saver|bond|account)s?|(notice|deposit|current)\s+accounts?|interest\s+rates?|deposits?)\b`,
  payments: String.raw`\b(payments?|pay\s+(anyone|friends|in\s+store|online)|send(ing)?\s+money|money\s+transfers?|transfers?|e-?money|debit\s+cards?|prepaid|remittances?|fx|exchange\s+rates?|cards?)\b`,
  credit: String.raw`\b(loans?|apr|credit\s+cards?|borrow\w*|mortgages?|overdrafts?|bnpl|buy\s+now,?\s+pay\s+later|pay\s+(in\s+(3|4|three|four)|later|monthly)|credit\s+(limit|line|score|check|history)s?|(car|motor|vehicle|0\s?%|interest[- ]free)\s+finance|finance\s+(options?|available|deals?)|financ(e|ing)\s+(your|a|the)\b|financing\s+(provided|offered|through|by)|auto\s+(loans?|credit|financing)|0\s?%\s+on\s+(purchases|balance\s+transfers)|purchase\s+rate|credit\s+(trouble|problems|is\s+subject\s+to\s+status)|subject\s+to\s+status|logbook|guarantor\s+loans?|financing\s+(options?|available|plans?|offers?)|payday|lend(er|ers|ing)|instal?lments?|representative\s+example|balance\s+transfers?|(nothing|zero|no\s+money)\s+down|\d+\s+monthly\s+payments\s+of|down\s+payments?|finance\s+charges?|finance\s+rates?|credit\s+approval|annual\s+percentage\s+rates?|(a|per)\s+month\s+for\s+\d+\s+months|split\s+(it|(the|your|any)(\s+\w+){1,3})\s+(into|over|across)\s+(\d+|three|four|six|twelve)|(interest[- ]free|equal)\s+(payments|instal?ments))\b`,
};

/** The products the copy seems to promote, from its own words. Empty when it does not say. */
// Tickers are only read in capitals, so "sol" or "link" in a sentence is not a coin. "$KORA" is a ticker, "$30" is not.
const TICKERS = /\b(?:BTC|ETH|SOL|XRP|ADA|DOGE|BNB|DOT|AVAX|MATIC|LTC|TRX|SHIB|LINK|TON|PEPE)\b|\$[A-Z]{2,6}\b/;

/**
 * Cues that open a product gate in every pack, besides the pack's own cues. Narrower than the words
 * that pick the product on the page: these must mean the product on their own. Tickers are read in
 * capitals only, so "sol" or "link" in a sentence is not a coin.
 */
const GATE_CUES: Partial<Record<Product, RegExp>> = {
  crypto: new RegExp(
    String.raw`\b(?:BTC|ETH|SOL|XRP|ADA|DOGE|BNB|AVAX|MATIC|LTC|TRX|SHIB|TON|PEPE|USDT|USDC)\b|\$[A-Z]{2,6}\b|` +
      String.raw`\b(?:[Cc]rypto\w*|[Bb]itcoin|[Ee]thereum|[Ss]olana|[Dd]ogecoin|[Aa]ltcoins?|[Mm]emecoins?|[Ss]tablecoins?|[Oo]n-?chain|[Aa]irdrop(?:s|ped)?|[Ss]tak(?:e|ed|ing)\s+(?:rewards?|yields?|your|it|them|\w+\s+tokens?)|[Ss]taking|DeFi|[Ww]eb3|NFTs?|HODL|[Hh]odl)\b|` +
      String.raw`(?<!(?:[Aa]pple|[Gg]oogle|[Ss]amsung|[Mm]obile|[Pp]hone|[Ll]eather|e-|E-)\s?)\b[Ww]allets\b|\b(?:[Cc]rypto|[Dd]igital\s+asset|[Hh]ardware|[Cc]old|[Hh]ot|[Ss]elf-custody|[Nn]on-custodial|[Ww]eb3)\s+wallets?\b|\b[Ww]allet\s+address(?:es)?\b`,
  ),
};

// "$0 down" starts with a currency sign, which a word boundary never matches after a space.
const ZERO_DOWN = /(?:\$|£)0\s+down\b/i;

export function detectProducts(text: string): Product[] {
  return PRODUCTS.filter((p) => re(PRODUCT_WORDS[p]).test(text) || (p === 'crypto' && TICKERS.test(text)) || (p === 'credit' && ZERO_DOWN.test(text)));
}

/** What the rules run for: what the person chose, else what the words say, else everything. */
export function effectiveProducts(text: string, settings: CheckSettings): Product[] {
  if (settings.products?.length) return [...settings.products];
  const found = detectProducts(text);
  return found.length ? found : [...PRODUCTS];
}

const PACK_PLACES: Record<string, string> = {
  'uk-fca': 'UK',
  'uk-fca-credit': 'UK',
  'us-sec': 'US',
  'us-finra': 'US',
  'us-credit': 'US',
  'ca-ciro': 'Canada',
  'sg-mas': 'Singapore',
  'hk-sfc': 'Hong Kong',
  'au-asic': 'Australia',
  uae: 'UAE',
  'saudi-cma': 'Saudi Arabia',
  'eu-mica': 'EU',
};

function listWords(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} or ${items[items.length - 1]}`;
}

/** A place, or a place and product, that FairPromo has no rules for, so a clean result there is not a pass. */
export interface CoverageGap {
  /** The country code the person chose. */
  country: string;
  /** The market in plain words: "UK", "US", "Japan". */
  place: string;
  /** The products the copy promotes that the market's rules are not written for. Empty for a market with no rules. */
  products: Product[];
  /** none: no rules for the market at all. product: no rules for these products there, so only general checks ran. */
  kind: 'none' | 'product';
  /** The sentence shown to the person. */
  note: string;
}

/**
 * What FairPromo could not check: a country with no rules at all, or a country whose rules are written
 * for other products. A clean result never hides one of these. A market counts as covering a product
 * when one of its packs is written for it, or when it has rules written for that product alone (such
 * as the Singapore crypto rules in a pack written for funds). The packs are the ones that run.
 */
export function coverageGaps(packs: RulePack[], settings: CheckSettings, products: Product[]): CoverageGap[] {
  const gaps: CoverageGap[] = [];
  const seen = new Set<string>();
  const add = (gap: CoverageGap) => {
    if (!seen.has(gap.note)) gaps.push(gap), seen.add(gap.note);
  };
  const productWords = listWords(products.map((p) => PRODUCT_LABELS[p]));
  const wanted = (list: Product[] | undefined) => !!list?.some((x) => products.includes(x));
  for (const country of settings.countries) {
    const code = country.toUpperCase();
    const ids = COUNTRY_PACKS[code];
    if (!ids) {
      add({ country: code, place: countryLabel(code).replace(/^the /, ''), products: [], kind: 'none', note: `FairPromo has no rules for ${countryLabel(code)} yet, so nothing was checked against its rules.` });
      continue;
    }
    const here = packs.filter((p) => ids.includes(p.id));
    if (!here.length) continue;
    // A pack with no products set is written for every product.
    const covered = here.some(
      (pack) => !pack.products || wanted(pack.products) || pack.rules.some((r) => wanted(r.products) && !r.products!.some((x) => pack.products!.includes(x))),
    );
    if (covered) continue;
    const place = PACK_PLACES[here[0]!.id] ?? countryLabel(code);
    // Packs here with at least one rule that still runs for this copy, general or shared with these products.
    const running = here.filter((pack) => pack.rules.some((r) => !r.products || wanted(r.products)));
    const note = running.length
      ? `FairPromo's ${place} rules are written for ${listWords([...new Set(running.flatMap((p) => p.products ?? []))].map((p) => PRODUCT_LABELS[p]))}. This copy looks like ${productWords}, so only a few general ${place} checks ran.`
      : `FairPromo has no ${place} rules for ${productWords} yet, so this copy was not checked against them.`;
    add({ country: code, place, products: [...products], kind: 'product', note });
  }
  return gaps;
}

/**
 * Markets the copy itself points to: a currency, a regulator or a product only sold there. Used to
 * guess where copy will run when the person has not said, and always shown as a guess they can change.
 * Only clear signals count, so a plain "$KORA" ticker or a passing word is not read as a market.
 */
const MARKET_CUES: [string, RegExp][] = [
  ['GB', /£\s?\d|\bGBP\b|\bFCA\b|\bFSCS\b|\bFinancial Ombudsman\b|\b(?:stocks and shares|cash|lifetime|junior) ISAs?\b|\bSIPPs?\b|\bHMRC\b/i],
  ['US', /(?<![A-Za-z])\$\s?\d|\bUSD\b|\bUS\$|\bSEC\b|\bFINRA\b|\bSIPC\b|\bFDIC\b|\b401\(?k\)?|\bRoth IRA\b|\bNasdaq\b|\bNYSE\b/],
  ['AU', /\bA\$|\bAUD\b|\bASIC\b|\bAFSL\b|\bAFCA\b|\bsuperannuation\b|\bASX\b/],
  ['CA', /\bC\$|\bCAD\b|\bCIRO\b|\bIIROC\b|\bTFSAs?\b|\bRRSPs?\b|\bCIPF\b|\bTSX\b/],
  ['SG', /\bS\$|\bSGD\b|\bMAS\b|\bCPF\b|\bSGX\b/],
  ['HK', /\bHK\$|\bHKD\b|\bSFC\b|\bHKMA\b|\bHKEX\b/],
  ['EU', /€\s?\d|\d\s?€|\bEUR\b|\bMiCA\b|\bESMA\b|\bBaFin\b|\bCySEC\b|\bUCITS\b/],
  ['AE', /\bAED\b|\bVARA\b|\bDFSA\b|\bFSRA\b|\bADGM\b|\bdirhams?\b/i],
  ['SA', /\bSAR\b|\bSR\s?\d|\briyals?\b|\bTadawul\b|\bCapital Market Authority\b/i],
];
export function guessMarkets(text: string): string[] {
  return MARKET_CUES.filter(([, cue]) => cue.test(text)).map(([code]) => code);
}

export function finding(rule: Rule, line: number, start: number, end: number, match: string): Finding {
  return {
    ruleId: rule.id,
    pack: rule.pack,
    check: rule.check,
    title: rule.title,
    plain: rule.plain,
    severity: rule.severity,
    explanation: rule.explanation,
    source: rule.source,
    line,
    start,
    end,
    match,
    suggestion: rule.fix.replace(/\{match\}/g, match),
    insert: rule.insert,
    insertFirst: rule.insertFirst,
    alsoCheck: rule.alsoCheck,
  };
}

/**
 * The line an inserted text goes after: -1 means the very top of the copy. Text that has to come
 * first still goes below an email's "Subject:" line, so it opens the body.
 */
export function insertAfterLine(f: Finding, firstLine = ''): number {
  if (f.insertFirst) return /^\s*subject\s*:/i.test(firstLine) ? 0 : -1;
  return f.line < 0 ? -1 : f.line;
}

const LEGEND = {
  professional: String.raw`(for|only for|intended for)\s+(use\s+by\s+)?professional\s+(clients|investors)\s+only|professional\s+(clients|investors)\s+only|not\s+for\s+(use\s+by\s+)?retail\s+(clients|investors)`,
  institutional: String.raw`(for|only for|intended for)\s+institutional\s+(investors|clients|use)\s+only|institutional\s+(investors|clients|use)\s+only|not\s+for\s+(use\s+by\s+)?retail`,
};

const COUNTRY_NAMES: Record<string, string> = {
  US: String.raw`(the\s+)?(united\s+states|u\.?s\.?a?\.?|us\s+persons)`,
  GB: String.raw`(the\s+)?(united\s+kingdom|u\.?k\.?)`,
  CA: String.raw`canada`,
  AU: String.raw`australia`,
  SG: String.raw`singapore`,
  HK: String.raw`hong\s+kong`,
  AE: String.raw`(the\s+)?(united\s+arab\s+emirates|u\.?a\.?e\.?)`,
  SA: String.raw`saudi\s+arabia`,
  JP: String.raw`japan`,
  EU: String.raw`(the\s+)?(european\s+union|e\.?u\.?|eea|european\s+economic\s+area)`,
};

export function splitLines(text: string): string[] {
  return text.replace(/\r\n?/g, '\n').split('\n');
}

export function check(text: string, allPacks: RulePack[], settings: CheckSettings): Report {
  const available = allPacks.map((p) => p.id);
  const packIds = settings.packs?.length ? settings.packs.filter((p) => available.includes(p)) : packsForCountries(settings.countries, available);
  const packs = allPacks.filter((p) => packIds.includes(p.id));
  const lines = splitLines(text);
  const findings: Finding[] = [];
  const products = effectiveProducts(text, settings);
  // The product gate: a rule that names '@product:crypto' in when or alsoWhen runs when the person
  // chose crypto, or when the copy names a coin, a ticker or a wallet, as well as on the pack's own cues.
  const gateOpen = new Set<Product>(settings.products ?? []);
  for (const p of PRODUCTS) if (GATE_CUES[p]?.test(text)) gateOpen.add(p);
  const passes = (list: string[] | undefined, gates: Product[] | undefined) =>
    !list || gates?.some((g) => gateOpen.has(g)) || anyMatch(list, text);

  for (const pack of packs) {
    for (const rule of pack.rules) {
      if (!ruleApplies(rule, settings, products)) continue;
      if (!passes(rule.when, rule.gates?.when)) continue;
      if (!passes(rule.alsoWhen, rule.gates?.alsoWhen)) continue;
      if (rule.unlessAnywhere && anyMatch(rule.unlessAnywhere, text)) continue;
      const kind = rule.kind ?? (rule.requires ? 'requires' : 'pattern');

      if (kind === 'pattern') {
        lines.forEach((lineText, i) => {
          if (rule.headline && !isHeadline(lines, i)) return;
          if (anyMatch(rule.unless, lineText)) return;
          // A family's matches are always read with the negation guard, and its own unless list only quiets them.
          const sets = [{ patterns: rule.patterns ?? [], guard: !!rule.skipNegated }];
          for (const f of rule.families ?? []) if (!anyMatch(f.unless, lineText)) sets.push({ patterns: f.patterns, guard: true });
          for (const h of lineMatches(sets, lineText)) {
            findings.push(finding(rule, i, h.start, h.end, h.match));
          }
        });
      } else if (kind === 'requires') {
        // For a whole-copy check, unless is read across the whole copy too.
        if (!anyMatch(rule.requires, text) && !anyMatch(rule.unless, text)) {
          const trigger = firstMatch(rule.when ?? [], lines);
          findings.push({ ...finding(rule, trigger?.line ?? -1, trigger?.start ?? 0, trigger?.end ?? 0, trigger?.match ?? ''), missing: true });
        }
      } else if (kind === 'placement') {
        const hit = placementProblem(rule, lines);
        if (hit) findings.push({ ...finding(rule, hit.line, hit.start, hit.end, hit.match), missing: hit.line < 0 || undefined });
      } else if (kind === 'reminder') {
        findings.push({ ...finding(rule, -1, 0, 0, ''), missing: true });
      } else if (kind === 'audience-legend') {
        if (settings.audience === 'retail') continue;
        if (!anyMatch([LEGEND[settings.audience]], text)) findings.push({ ...finding(rule, -1, 0, 0, ''), missing: true });
      } else if (kind === 'legend-channel-mismatch') {
        const hasLegend = anyMatch([LEGEND.professional, LEGEND.institutional], text);
        const publicChannel = settings.channels.includes('public-social');
        const retail = settings.audience === 'retail';
        if (hasLegend && (publicChannel || retail)) {
          const hit = firstMatch([LEGEND.professional, LEGEND.institutional], lines);
          findings.push(finding(rule, hit?.line ?? -1, hit?.start ?? 0, hit?.end ?? 0, hit?.match ?? ''));
        }
      } else if (kind === 'consumer-language') {
        if (settings.audience === 'retail') continue;
        lines.forEach((lineText, i) => {
          for (const h of lineMatches([{ patterns: rule.patterns ?? [], guard: false }], lineText)) {
            findings.push(finding(rule, i, h.start, h.end, h.match));
          }
        });
      } else if (kind === 'distribution-legend') {
        for (const country of settings.excludedCountries) {
          const name = COUNTRY_NAMES[country.toUpperCase()] ?? country;
          const legend = String.raw`not\s+(for|intended\s+for)\s+(distribution|release|publication|use)[^.\n]{0,40}\b(in|into|to|within)\s+` + name;
          if (!anyMatch([legend], text)) {
            findings.push({
              ...finding(rule, -1, 0, 0, ''),
              missing: true,
              suggestion: rule.fix.replace(/\{country\}/g, countryLabel(country)),
              insert: (rule.insert ?? '').replace(/\{country\}/g, countryLabel(country)),
            });
          }
        }
      }
    }
  }

  // One fix can cover two rules (the crypto warning also says capital is at risk), so only the one to act on is shown.
  const found = new Set(findings.map((f) => f.ruleId));
  const ruleById = new Map(packs.flatMap((p) => p.rules.map((r) => [r.id, r] as const)));
  for (let i = findings.length - 1; i >= 0; i--) {
    const skip = ruleById.get(findings[i]!.ruleId)?.skipIfFound;
    if (skip?.some((id) => found.has(id))) findings.splice(i, 1);
  }
  findings.sort((a, b) => sevRank(a.severity) - sevRank(b.severity) || a.line - b.line || a.start - b.start);
  mergeSameAsk(findings);
  const counts: Record<Severity, number> = { high: 0, medium: 0, low: 0 };
  for (const f of findings) counts[f.severity]++;
  const total = findings.length;
  const notCovered = coverageGaps(packs, settings, products).map((g) => g.note);
  // The credit rules are for loans, cards and similar. Mortgages have their own rules, not checked yet.
  if (products.includes('credit') && re(String.raw`\b(?:re)?mortgages?\b|\b(?:secured\s+(?:on|against)|borrow\w*[^.\n]{0,60}\bagainst)\s+your\s+(?:home|property|house)\b|\bequity\s+release\b`).test(text))
    notCovered.push(
      packIds.includes('uk-fca-credit')
        ? 'For mortgages and other lending secured on a home, FairPromo checks only that the copy says the loan is secured on the home. The other mortgage rules were not checked.'
        : 'FairPromo has no rules for mortgages or other lending secured on a home yet, so those rules were not checked.',
    );
  const summary =
    total === 0
      ? notCovered.length
        ? 'Not fully checked. Some of this copy could not be checked against the rules for its market and product. See what was not checked.'
        : 'No issues found by FairPromo in the packs that ran.'
      : `FairPromo found ${total} possible issue${total === 1 ? '' : 's'}: ${counts.high} high, ${counts.medium} medium and ${counts.low} low.`;

  return { settings, packs: packIds, findings, counts, products, notCovered, readability: readability(text), summary, disclaimer: DISCLAIMER };
}

/**
 * Two rules that ask for the same thing on the same line, such as the SEC and FINRA testimonial
 * statements, show as one finding that cites both. Each fix and each text to add is kept.
 */
function mergeSameAsk(findings: Finding[]): void {
  for (let i = 0; i < findings.length; i++) {
    const keep = findings[i]!;
    for (let j = findings.length - 1; j > i; j--) {
      const f = findings[j]!;
      if (f.line !== keep.line || f.line < 0 || f.plain !== keep.plain || f.ruleId === keep.ruleId) continue;
      if (!!f.missing !== !!keep.missing) continue;
      keep.also = [...(keep.also ?? []), { ruleId: f.ruleId, title: f.title, source: f.source }, ...(f.also ?? [])];
      if (f.suggestion !== keep.suggestion) keep.suggestion = `${keep.suggestion} ${f.suggestion}`;
      if (f.insert && f.insert !== keep.insert) keep.insert = keep.insert ? `${keep.insert} ${f.insert}` : f.insert;
      if (f.alsoCheck && f.alsoCheck !== keep.alsoCheck) keep.alsoCheck = keep.alsoCheck ? `${keep.alsoCheck} ${f.alsoCheck}` : f.alsoCheck;
      findings.splice(j, 1);
    }
  }
}

/** The first line with words, a subject line, or a line written in capitals. */
function isHeadline(lines: string[], i: number): boolean {
  const t = lines[i] ?? '';
  if (/^\s*subject\s*:/i.test(t)) return true;
  if (/[A-Z]{2}/.test(t) && !/[a-z]/.test(t)) return true;
  return lines.findIndex((l) => /\w/.test(l)) === i;
}

function firstMatch(patterns: string[], lines: string[]): { line: number; start: number; end: number; match: string } | undefined {
  for (let i = 0; i < lines.length; i++) {
    for (const p of patterns) {
      const m = re(p).exec(lines[i] ?? '');
      if (m) return { line: i, start: m.index, end: m.index + m[0].length, match: m[0] };
    }
  }
  return undefined;
}

/**
 * Every match of a rule's patterns on one line. A set marked guard drops a match that the words just
 * before it deny. When two patterns catch overlapping text, only the longer match is kept, so one
 * problem is reported once.
 */
function lineMatches(sets: { patterns: string[]; guard: boolean }[], lineText: string): { start: number; end: number; match: string }[] {
  const all: { start: number; end: number; match: string }[] = [];
  for (const { patterns, guard } of sets) {
    for (const p of patterns) {
      const g = re(p, true);
      let m: RegExpExecArray | null;
      while ((m = g.exec(lineText))) {
        if (m[0].length === 0) {
          g.lastIndex++;
          continue;
        }
        // A denied match is dropped before overlaps are settled, so it never hides another rule pattern's match.
        if (guard && negated(lineText, m.index, m[0])) continue;
        all.push({ start: m.index, end: m.index + m[0].length, match: m[0] });
      }
    }
  }
  all.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);
  const kept: typeof all = [];
  for (const h of all) if (!kept.some((k) => h.start < k.end && k.start < h.end)) kept.push(h);
  return kept.sort((a, b) => a.start - b.start);
}

type Hit = { line: number; start: number; end: number; match: string };
const NO_HIT: Hit = { line: -1, start: 0, end: 0, match: '' };

/** Returns where to report a placement problem, or undefined when the placement is fine. */
function placementProblem(rule: Rule, lines: string[]): Hit | undefined {
  const pl = rule.placement ?? {};
  const filled = lines.flatMap((l, i) => (l.trim() ? [i] : []));
  if (pl.minLines && filled.length < pl.minLines) return undefined;
  const hit = firstMatch(rule.requires ?? [], lines);
  if (!hit) return pl.missing ? NO_HIT : undefined;
  const pos = filled.indexOf(hit.line);
  const tooLow = pl.top !== undefined && pos >= pl.top;
  const onlyAtEnd = pl.notOnlyInLast !== undefined && pos >= filled.length * (1 - pl.notOnlyInLast);
  return tooLow || onlyAtEnd ? hit : undefined;
}

function sevRank(s: Severity): number {
  return s === 'high' ? 0 : s === 'medium' ? 1 : 2;
}

const COUNTRY_LABELS: Record<string, string> = {
  US: 'the United States',
  GB: 'the United Kingdom',
  CA: 'Canada',
  AU: 'Australia',
  SG: 'Singapore',
  HK: 'Hong Kong',
  AE: 'the United Arab Emirates',
  SA: 'Saudi Arabia',
  JP: 'Japan',
  EU: 'the European Union',
};
export function countryLabel(code: string): string {
  return COUNTRY_LABELS[code.toUpperCase()] ?? code.toUpperCase();
}

/** "2026-12-02" becomes "2 December 2026". Anything else is returned as it is. */
export function longDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${Number(m[3])} ${months[Number(m[2]) - 1]} ${m[1]}`;
}
