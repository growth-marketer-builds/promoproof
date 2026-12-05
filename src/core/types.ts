export type Severity = 'high' | 'medium' | 'low';

export const CONTENT_TYPES = [
  'social-post',
  'influencer-post',
  'email',
  'app-message',
  'ad',
  'landing-page',
  'blog',
  'press-release',
  'video-script',
  'event',
  'deck',
  'faq',
] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export type Audience = 'retail' | 'professional' | 'institutional';

/** What the copy promotes. Rules only run for the products they were written for. */
export const PRODUCTS = ['investments', 'crypto', 'savings', 'payments', 'credit'] as const;
export type Product = (typeof PRODUCTS)[number];
export const PRODUCT_LABELS: Record<Product, string> = {
  investments: 'investments and funds',
  crypto: 'crypto',
  savings: 'savings and bank accounts',
  payments: 'payments, cards and e-money',
  credit: 'loans and credit',
};

export type Channel =
  | 'public-social'
  | 'website'
  | 'app'
  | 'email'
  | 'print'
  | 'broadcast'
  | 'private-meeting';

/** How each channel and audience reads to a person, in exports and on the page. */
export const CHANNEL_LABELS: Record<Channel, string> = {
  'public-social': 'Public social media',
  website: 'Website',
  app: 'App',
  email: 'Email',
  print: 'Print',
  broadcast: 'TV, radio or podcast',
  'private-meeting': 'Private meeting',
};
export const AUDIENCE_LABELS: Record<Audience, string> = {
  retail: 'The public',
  professional: 'Professional investors',
  institutional: 'Institutions',
};

/** Named checks, so results can be compared line for line with other tools. */
export const CHECKS = {
  'promissory-language': 'Promissory or exaggerated language',
  'performance-claims': 'Performance claims',
  'comparisons-rankings': 'Comparisons and rankings',
  'testimonials-endorsements': 'Testimonials and endorsements',
  'tax-guaranteed-income': 'Tax-free or guaranteed income claims',
  'missing-disclosure': 'Missing disclosures or risk warnings',
  'incentives': 'Incentives to invest',
  'audience-legend': 'Audience and distribution legends',
  'forward-looking': 'Forward-looking statements',
  'ai-claims': 'AI and technology claims',
  'prominence': 'Prominence of required information',
  'restricted-products': 'Products that cannot be offered to this audience',
} as const;
export type CheckId = keyof typeof CHECKS;

export interface Source {
  citation: string;
  url: string;
  /** ISO date the rule text was checked against the official source. */
  checked: string;
  /** Short quote or close paraphrase of the official text the rule relies on. */
  basis: string;
}

export interface Rule {
  id: string;
  pack: string;
  title: string;
  /** What to do, in everyday words, in one short sentence. */
  plain: string;
  regulator: string;
  check: CheckId;
  severity: Severity;
  explanation: string;
  source: Source;
  /** Content types this rule applies to. Omit for all. */
  contentTypes?: ContentType[];
  /** Audiences this rule applies to. Omit for all. */
  audiences?: Audience[];
  /** Products this rule applies to. Omit for all. Set on the pack to cover every rule in it. */
  products?: Product[];
  /** The rule only runs when one of these patterns appears in the document. */
  when?: string[];
  /** Patterns that flag a line. Case-insensitive regular expressions. */
  patterns?: string[];
  /**
   * Shared wording families (packs/families/families.yaml) a pattern rule reads besides its own
   * patterns. Their matches always get the negation guard, and each family's unless list only
   * quiets that family's matches.
   */
  families?: { id: string; patterns: string[]; unless: string[] }[];
  /**
   * Product gates on when and alsoWhen: the condition also holds when the person chose one of these
   * products, or when the copy's words say it.
   */
  gates?: { when?: Product[]; alsoWhen?: Product[] };
  /** Patterns that, if found on the same line, cancel a pattern match (for example a warning that is already present). */
  unless?: string[];
  /**
   * Pattern rules only: leave a match alone when the words just before it deny it, as in "we can't
   * guarantee returns" or "there is no such thing as a risk-free investment".
   */
  skipNegated?: boolean;
  /**
   * Pattern rules only: leave a match alone when one of these appears in the same paragraph (the
   * run of lines with no blank line between them), as when a required statement must sit next to
   * the claim and not only at the foot of the page.
   */
  near?: string[];
  /** Pattern rules only: check just the headline lines (the first line, a subject line, or a line in capitals). */
  headline?: boolean;
  /** A second condition: the rule runs only when one of these also appears somewhere in the copy. */
  alsoWhen?: string[];
  /** Patterns that, if found anywhere in the document, turn the rule off. */
  unlessAnywhere?: string[];
  /** If the rule fires (via `when`) the document must contain one of these. */
  requires?: string[];
  /** Leave this rule out when any of these rules also found something, because fixing that one covers this. */
  skipIfFound?: string[];
  /**
   * How the rule runs. `pattern` (default) flags matching lines. `requires` flags a missing element
   * when `when` matches. The legend kinds use the audience and distribution settings.
   */
  kind?:
    | 'pattern'
    | 'requires'
    | 'placement'
    | 'reminder'
    | 'audience-legend'
    | 'distribution-legend'
    | 'legend-channel-mismatch'
    | 'consumer-language';
  /**
   * For `placement`: where the text in `requires` must sit. `top` is how many non-empty lines from
   * the start it must appear within. `notOnlyInLast` flags it when its first appearance is in the
   * last share of the document (0.3 means the last 30%). `minLines` skips short pieces.
   * `missing` also flags when the text is not there at all.
   */
  placement?: { top?: number; notOnlyInLast?: number; minLines?: number; missing?: boolean };
  /**
   * For the general checks: the market's own rule to cite instead of the general source when copy
   * runs in that market. The first entry whose countries match (EU covers every member state) and
   * whose products, if set, include one the copy promotes is used.
   */
  localSources?: (Source & { countries: string[]; products?: Product[]; explanation?: string })[];
  /** Suggested fix. `{match}` is replaced with the flagged text. */
  fix: string;
  /** Exact wording to add when something required is missing. */
  insert?: string;
  /** Put the inserted text at the very top of the copy, not after the line that triggered it. */
  insertFirst?: boolean;
  /** What a person still has to check by hand after the inserted text goes in. */
  alsoCheck?: string;
}

export interface RulePack {
  id: string;
  name: string;
  regulator: string;
  jurisdictions: string[];
  /** Products every rule in the pack applies to, unless a rule sets its own. Omit for all. */
  products?: Product[];
  description: string;
  rules: Rule[];
}

export interface CheckSettings {
  contentType: ContentType;
  audience: Audience;
  /** ISO country codes where the content will run. */
  countries: string[];
  /** ISO country codes it must not reach. */
  excludedCountries: string[];
  channels: Channel[];
  /** What the copy promotes. Empty or missing means FairPromo works it out from the words. */
  products?: Product[];
  /** Pack ids to run. Defaults to the packs matching `countries`, plus AI and advertising claims. */
  packs?: string[];
}

export interface Finding {
  ruleId: string;
  pack: string;
  check: CheckId;
  title: string;
  /** What to do, in everyday words. */
  plain: string;
  severity: Severity;
  explanation: string;
  source: Source;
  /** Zero-based line index, or -1 for a whole-document finding. */
  line: number;
  start: number;
  end: number;
  match: string;
  suggestion: string;
  /** Text to insert for a missing element. */
  insert?: string;
  /** Put the inserted text at the very top of the copy. */
  insertFirst?: boolean;
  /** Other rules the same words break, shown on one card instead of two. */
  also?: { ruleId: string; title: string; source: Source }[];
  /** What a person still has to check by hand after the inserted text goes in. */
  alsoCheck?: string;
  /**
   * True when something required is missing from the document (a warning, a legend, an ad label)
   * rather than a problem with words that are there. line and match then only show what triggered it.
   */
  missing?: boolean;
  /** Set when the optional AI second read raised this, not the rules. Says why, in the AI's words. */
  ai?: { why: string; provider: string };
}

export interface Report {
  settings: CheckSettings;
  packs: string[];
  findings: Finding[];
  counts: Record<Severity, number>;
  /** How many findings the writer dismissed, each with a reason. Kept apart from counts, which are what is still open. */
  dismissed?: number;
  /** The products the rules ran for, chosen or worked out from the copy. */
  products: Product[];
  /** Places or products FairPromo has no rules for yet, in plain words. Never read as "no issues". */
  notCovered: string[];
  /**
   * Lines about money, a gain or safety that no rule read. They are handed to a person or the AI second read,
   * so a report with any of them never says "No issues found".
   */
  unread?: { line: number; text: string }[];
  /** Set when the copy is not all in English, which is all the rules read: none or only part of it is. */
  language?: 'none' | 'part';
  readability: Readability;
  summary: string;
  disclaimer: string;
}

export interface Readability {
  /** Flesch reading ease, 0 to 100. Higher is easier. */
  score: number;
  /** Plain-English label for the score. */
  label: string;
  averageSentenceLength: number;
  hardSentences: { line: number; text: string; words: number }[];
  /** Under about 30 words a reading-ease score means little, so none is given. */
  tooShort?: boolean;
}
