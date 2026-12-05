// Checks the repository's own copy against the house style in CONTRIBUTING.md:
// no em or en dashes, no hype words in prose, and never calling a communication "compliant".
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { load as loadYaml } from 'js-yaml';

const files = execSync('git ls-files --cached --others --exclude-standard', { encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && /\.(md|ya?ml|ts|mjs|js|html|css|json|txt)$/.test(f))
  .filter((f) => f !== 'package-lock.json' && f !== 'scripts/lint-copy.mjs');

// Rule packs, tests and the bench's sample ads quote the words they look for, so hype words are only
// checked in prose and UI.
const HYPE = [
  'revolutionary', 'game-changing', 'game changer', 'cutting-edge', 'seamless', 'seamlessly', 'robust',
  'leverage', 'unlock', 'supercharge', 'effortless', 'world-class', 'best-in-class', 'delve', 'elevate',
  'empower', 'streamline', 'next-generation', 'blazing', 'magic', 'magical',
];
const hypeRe = new RegExp(`\\b(${HYPE.join('|')})\\b`, 'i');
const proseOnly = (f) => !f.startsWith('packs/') && !f.startsWith('tests/') && !f.startsWith('bench/reviewer-sets/') && !f.startsWith('bench/cases/');
// Quoting the word, as in the rule never to say "compliant", is allowed.
const saysCompliant = (line) =>
  /\bcompliant\b/i.test(line) && !/\b(not|never|non)\b|n't|non-compliant|"compliant"/i.test(line);

const problems = [];
for (const file of files) {
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    const at = `${file}:${i + 1}`;
    if (/[\u2013\u2014]/.test(line)) problems.push(`${at} has an em or en dash`);
    if (proseOnly(file)) {
      const m = line.match(hypeRe);
      if (m) problems.push(`${at} uses the hype word "${m[1]}"`);
    }
    // In rule packs the official source quotes are checked by people, not here. What FairPromo
    // itself tells users (titles, explanations, fixes and inserts) is checked below.
    if (!file.startsWith('packs/') && saysCompliant(line)) problems.push(`${at} says "compliant".`);
  });
}

for (const file of files.filter((f) => f.startsWith('packs/') && f.endsWith('.yaml'))) {
  const pack = loadYaml(readFileSync(file, 'utf8'));
  for (const rule of pack.rules ?? []) {
    for (const field of ['title', 'explanation', 'fix', 'insert']) {
      if (rule[field] && saysCompliant(rule[field])) problems.push(`${file} ${rule.id} ${field} says "compliant".`);
    }
  }
}

// Facts about the packs written in the docs must match the packs. Added after the fifth review found a
// stale rule count and a stale date.
{
  const packs = Object.fromEntries(
    files.filter((f) => f.startsWith('packs/') && f.endsWith('.yaml') && !f.includes('/families/')).map((f) => {
      const p = loadYaml(readFileSync(f, 'utf8'));
      return [p.id ?? f.replace(/^packs\/|\.yaml$/g, ''), p.rules ?? []];
    }),
  );
  const count = (id) => (packs[id] ?? []).length;
  const rows = { 'UK investments and crypto (FCA)': count('uk-fca'), 'US investments and crypto (SEC, FINRA)': count('us-sec') + count('us-finra'), 'EU crypto (MiCA)': count('eu-mica'), 'UAE (VARA, DFSA, FSRA)': count('uae'), 'Singapore (MAS)': count('sg-mas'), 'Hong Kong (SFC)': count('hk-sfc'), 'Australia (ASIC)': count('au-asic'), 'Canada (CIRO, CSA)': count('ca-ciro'), 'Saudi Arabia (CMA)': count('saudi-cma') };
  const results = readFileSync('docs/results.md', 'utf8');
  for (const [name, n] of Object.entries(rows)) {
    const m = results.match(new RegExp(`\\| ${name.replace(/[()]/g, '\\$&')} \\| (\\d+) \\|`));
    if (!m) problems.push(`docs/results.md has no row for ${name}`);
    else if (Number(m[1]) !== n) problems.push(`docs/results.md says ${name} has ${m[1]} rules; the packs have ${n}`);
  }
  const dates = Object.values(packs).flat().map((r) => r.source?.checked).filter(Boolean).sort();
  const day = (d) => Number(d.slice(8, 10));
  const readme = readFileSync('README.md', 'utf8');
  const said = readme.match(/regulator's own text between (\d+) and (\d+) December 2026/);
  if (!said) problems.push('README.md no longer says when the rules were read against the source');
  else if (Number(said[1]) !== day(dates[0]) || Number(said[2]) !== day(dates[dates.length - 1])) problems.push(`README.md says rules were read between ${said[1]} and ${said[2]} December; the packs say ${day(dates[0])} to ${day(dates[dates.length - 1])}`);
}

if (problems.length) {
  console.error(`Copy check failed:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`Copy check passed on ${files.length} files.`);
