import { readFileSync, writeFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { check, PACKS, packIds } from '../core/index.js';
import { CONTENT_TYPES, PRODUCTS } from '../core/types.js';
import type { Audience, Channel, CheckSettings, ContentType, Product, Report, Severity } from '../core/types.js';
import { formatText } from './format.js';
import { docxBuffer } from '../export/docx.js';
import { SECOND_READ_PROVIDERS, secondRead } from '../core/second-read.js';

const HELP = `FairPromo: a pre-check for financial and AI marketing copy. Not legal advice.

Usage
  fairpromo check <file> [options]
  fairpromo packs

Options
  --country <codes>    Where the piece will run, comma separated ISO codes (default GB)
  --exclude <codes>    Countries it must not reach, for "not for distribution" legends
  --audience <a>       retail, professional or institutional (default retail)
  --type <t>           ${CONTENT_TYPES.join(', ')} (default landing-page)
  --channel <c>        public-social, website, app, email, print, broadcast, private-meeting
  --product <p>        What the copy promotes: ${PRODUCTS.join(', ')}, comma separated.
                       Leave it out and FairPromo works it out from the words
  --packs <ids>        Run only these packs, comma separated (see "fairpromo packs")
  --format <f>         text, json, docx or github (default text). github prints each finding as a
                       GitHub Actions annotation, so it shows on the line in a pull request
  --out <file>         Where to write the Word file for --format docx (default <name>.fairpromo.docx)
  --ai <company>       Optional AI second read after the rules: anthropic, openai or google. Uses
                       your own key from ANTHROPIC_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY, and
                       sends the copy to that company only. Its findings are marked as from the AI
  --ai-model <id>      The model for --ai (defaults: ${SECOND_READ_PROVIDERS.map((p) => p.model).join(', ')})
  --fail-on <level>    Exit with code 1 if anything at this level or above is found: high, medium,
                       low or none (default high). A country with no rules for this copy
                       also exits with code 1, and so does copy that is not in English, so
                       a gap never passes as a clean result. A line about money that no
                       rule read ("Not fully read") fails at medium or low
  -h, --help           Show this help

Files can be .txt, .md or .docx. Everything runs on your machine. Nothing is uploaded.
`;

function arg(args: string[], name: string): string | undefined {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
}

function list(value: string | undefined): string[] {
  return (value ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

async function readInput(file: string): Promise<string> {
  if (extname(file).toLowerCase() === '.docx') {
    // mammoth is CommonJS, so its functions live on the default export.
    const mammoth = (await import('mammoth')).default;
    const { value } = await mammoth.extractRawText({ path: file });
    return value;
  }
  return readFileSync(file, 'utf8');
}

// GitHub Actions workflow commands: one annotation per finding, on the line it is about.
const LEVEL: Record<Severity, string> = { high: 'error', medium: 'warning', low: 'notice' };
const escData = (s: string) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const escProp = (s: string) => escData(s).replace(/:/g, '%3A').replace(/,/g, '%2C');
export function formatGithub(report: Report, file: string): string {
  const lines = report.findings.map((f) => {
    const where = f.line >= 0 ? `,line=${f.line + 1},col=${f.start + 1}` : ',line=1';
    const body = `${f.explanation} Fix: ${f.suggestion} Source: ${f.source.citation} ${f.source.url}`;
    return `::${LEVEL[f.severity]} file=${escProp(file)}${where},title=${escProp(`FairPromo: ${f.title}`)}::${escData(body)}`;
  });
  const gaps = report.notCovered.map((n) => `::warning file=${escProp(file)},line=1,title=FairPromo: not checked::${escData(n)}`);
  const unread = (report.unread ?? []).map(
    (u) => `::warning file=${escProp(file)},line=${u.line + 1},title=FairPromo: not fully read::${escData('No rule matched this line about money. Have a person or the AI second read look before it goes out.')}`,
  );
  return [...lines, ...gaps, ...unread, `::notice file=${escProp(file)},title=FairPromo::${escData(`${report.summary} ${report.disclaimer}`)}`, ''].join('\n');
}

function shouldFail(report: Report, level: string): boolean {
  const order: Severity[] = ['high', 'medium', 'low'];
  if (level === 'none') return false;
  const cutoff = order.indexOf(level as Severity);
  if (cutoff < 0) throw new Error(`--fail-on must be high, medium, low or none, not "${level}"`);
  // "Has no ... rules" means nothing at all was checked for a place, which must never read as a pass.
  // "Only a few general checks ran" is shown but does not fail the run.
  if (report.notCovered.some((n) => /^FairPromo has no /.test(n))) return true;
  // Copy that is not in English was not read by the rules at all, so it never passes either.
  if (report.language === 'none') return true;
  // A line about money that no rule read counts as a should-fix: it fails a run set to medium or low.
  if (cutoff >= 1 && report.unread?.length) return true;
  return order.slice(0, cutoff + 1).some((s) => report.counts[s] > 0);
}

export async function main(args: string[]): Promise<number> {
  const [command, file] = args;
  // Help anywhere, as in "fairpromo check --help", prints the help rather than an error.
  if (!command || command === 'help' || args.includes('--help') || args.includes('-h')) {
    process.stdout.write(HELP);
    return 0;
  }
  if (command === 'packs') {
    for (const p of PACKS) process.stdout.write(`${p.id.padEnd(28)}${p.name} (${p.rules.length} rules)\n`);
    return 0;
  }
  if (command !== 'check' || !file) {
    process.stderr.write(HELP);
    return 2;
  }

  const type = (arg(args, 'type') ?? 'landing-page') as ContentType;
  if (!CONTENT_TYPES.includes(type)) throw new Error(`Unknown --type "${type}"`);
  const audience = (arg(args, 'audience') ?? 'retail') as Audience;
  if (!['retail', 'professional', 'institutional'].includes(audience)) throw new Error(`Unknown --audience "${audience}"`);
  const packs = list(arg(args, 'packs'));
  const unknown = packs.filter((p) => !packIds().includes(p));
  if (unknown.length) throw new Error(`Unknown pack: ${unknown.join(', ')}. Run "fairpromo packs" to see them.`);
  const products = list(arg(args, 'product')).map((p) => p.toLowerCase()) as Product[];
  const badProduct = products.filter((p) => !PRODUCTS.includes(p));
  if (badProduct.length) throw new Error(`Unknown --product "${badProduct.join(', ')}". Use ${PRODUCTS.join(', ')}.`);

  const settings: CheckSettings = {
    contentType: type,
    audience,
    countries: list(arg(args, 'country') ?? 'GB').map((c) => c.toUpperCase()),
    excludedCountries: list(arg(args, 'exclude')).map((c) => c.toUpperCase()),
    channels: (list(arg(args, 'channel')) as Channel[]).length ? (list(arg(args, 'channel')) as Channel[]) : ['website'],
    packs: packs.length ? packs : undefined,
    products: products.length ? products : undefined,
  };

  const text = await readInput(file);
  let report = check(text, PACKS, settings);
  const aiId = arg(args, 'ai');
  if (aiId) {
    const p = SECOND_READ_PROVIDERS.find((x) => x.id === aiId);
    if (!p) throw new Error(`--ai must be ${SECOND_READ_PROVIDERS.map((x) => x.id).join(', ')}, not "${aiId}"`);
    const envName = { anthropic: 'ANTHROPIC_API_KEY', openai: 'OPENAI_API_KEY', google: 'GEMINI_API_KEY' }[p.id];
    const key = process.env[envName];
    if (!key) throw new Error(`--ai ${p.id} needs your key in ${envName}`);
    const extra = await secondRead(p.id, key, arg(args, 'ai-model') ?? p.model, text, report, PACKS);
    const findings = [...report.findings, ...extra];
    const counts = { high: 0, medium: 0, low: 0 };
    for (const f of findings) counts[f.severity]++;
    report = { ...report, findings, counts };
  }
  const format = arg(args, 'format') ?? 'text';
  if (format === 'json') process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  else if (format === 'text') process.stdout.write(formatText(report, text, process.stdout.isTTY ?? false));
  else if (format === 'docx') {
    const out = arg(args, 'out') ?? `${basename(file, extname(file))}.fairpromo.docx`;
    writeFileSync(out, await docxBuffer(text, report));
    const gaps = report.notCovered.map((n) => `Not checked: ${n}\n`).join('');
    process.stdout.write(`${report.summary}\n${gaps}Wrote ${out} with comments and tracked changes.\n\n${report.disclaimer}\n`);
  } else if (format === 'github') process.stdout.write(formatGithub(report, file));
  else throw new Error(`--format must be text, json, docx or github, not "${format}"`);
  return shouldFail(report, arg(args, 'fail-on') ?? 'high') ? 1 : 0;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err: Error) => {
    process.stderr.write(`fairpromo: ${err.message}\n`);
    process.exit(2);
  },
);
