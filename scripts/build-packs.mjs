// Compiles packs/*.yaml into src/generated/packs.json so the browser and CLI need no file system.
// It also refuses to build a pack with a rule that has no official source, a bad pattern or a
// duplicate id. A rule that cannot be traced to its source does not ship.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load as loadYaml } from 'js-yaml';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const packDir = join(root, 'packs');
const outFile = join(root, 'src', 'generated', 'packs.json');

const CHECKS = [
  'promissory-language', 'performance-claims', 'comparisons-rankings', 'testimonials-endorsements',
  'tax-guaranteed-income', 'missing-disclosure', 'incentives', 'audience-legend', 'forward-looking',
  'ai-claims', 'prominence', 'restricted-products',
];
const KINDS = [
  'pattern', 'requires', 'placement', 'reminder', 'audience-legend', 'distribution-legend',
  'legend-channel-mismatch', 'consumer-language',
];
const SEVERITIES = ['high', 'medium', 'low'];
const CONTENT_TYPES = [
  'social-post', 'influencer-post', 'email', 'app-message', 'ad', 'landing-page', 'blog',
  'press-release', 'video-script', 'event', 'deck', 'faq',
];
const AUDIENCES = ['retail', 'professional', 'institutional'];
const PRODUCTS = ['investments', 'crypto', 'savings', 'payments', 'credit'];

const errors = [];
const ids = new Set();

// Shared wording families (packs/families/families.yaml). A rule names one with '@family:<id>' in a
// pattern list, and '@product:<id>' in when or alsoWhen marks the product gate. See that file.
const familyFile = loadYaml(readFileSync(join(packDir, 'families', 'families.yaml'), 'utf8'));
const parts = familyFile.parts ?? {};
function fillParts(pattern, where, depth = 0) {
  return pattern.replace(/<<([\w-]+)>>/g, (_, name) => {
    if (!(name in parts)) {
      fail(where, `unknown part <<${name}>>`);
      return '';
    }
    return depth > 5 ? parts[name] : fillParts(parts[name], where, depth + 1);
  });
}
const families = {};
for (const [id, fam] of Object.entries(familyFile.families ?? {})) {
  const where = `packs/families/families.yaml ${id}`;
  if (!fam.patterns?.length) fail(where, 'a family needs patterns');
  families[id] = { patterns: (fam.patterns ?? []).map((p) => fillParts(p, where)), unless: (fam.unless ?? []).map((p) => fillParts(p, where)) };
  checkPatterns(where, 'patterns', families[id].patterns);
  checkPatterns(where, 'unless', families[id].unless);
}

/**
 * Expands the references in one pattern list. In a pattern rule's own patterns a family is kept
 * apart (rule.families), so the engine can read it with the negation guard and its own unless list.
 * Anywhere else its patterns go into the list. '@product:<id>' is taken out of the list and kept as
 * the rule's gate for that field.
 */
function expand(rule, field, at) {
  const list = rule[field];
  if (!Array.isArray(list)) return;
  const out = [];
  for (const p of list) {
    const fam = /^@family:([\w-]+)$/.exec(p);
    const prod = /^@product:([\w-]+)$/.exec(p);
    if (fam) {
      const f = families[fam[1]];
      if (!f) {
        fail(at, `${field} names unknown family ${fam[1]}`);
        continue;
      }
      if (field === 'patterns') (rule.families ??= []).push({ id: fam[1], patterns: f.patterns, unless: f.unless });
      else out.push(...f.patterns);
    } else if (prod) {
      if (!PRODUCTS.includes(prod[1])) fail(at, `${field} names unknown product ${prod[1]}`);
      if (field !== 'when' && field !== 'alsoWhen') fail(at, `@product only works in when or alsoWhen, not ${field}`);
      (rule.gates ??= {})[field] = [...(rule.gates?.[field] ?? []), prod[1]];
    } else out.push(p);
  }
  rule[field] = out;
}

function fail(where, msg) {
  errors.push(`${where}: ${msg}`);
}

function checkPatterns(where, field, list) {
  if (list === undefined) return;
  if (!Array.isArray(list)) return fail(where, `${field} must be a list`);
  for (const p of list) {
    try {
      new RegExp(p, 'gi');
    } catch (e) {
      fail(where, `${field} has a bad pattern ${JSON.stringify(p)}: ${e.message}`);
    }
    // \b before a currency sign never matches after a space, so "a £50 voucher" would be missed.
    if (/\\b(?:\(\?:(?:[^()]*\|)?)?(?:£|€|\\\$)/.test(p)) fail(where, `${field} has \\b before a currency sign, which never matches after a space: ${JSON.stringify(p)}`);
  }
}

const packs = [];
for (const file of readdirSync(packDir).filter((f) => f.endsWith('.yaml')).sort()) {
  const pack = loadYaml(readFileSync(join(packDir, file), 'utf8'));
  const where = `packs/${file}`;
  for (const key of ['id', 'name', 'regulator', 'jurisdictions', 'description', 'rules']) {
    if (!pack[key]) fail(where, `missing ${key}`);
  }
  if (`${pack.id}.yaml` !== file) fail(where, `pack id ${pack.id} must match the file name`);
  for (const p of pack.products ?? []) if (!PRODUCTS.includes(p)) fail(where, `unknown product ${p}`);

  for (const rule of pack.rules ?? []) {
    const at = `${where} ${rule.id ?? '(rule with no id)'}`;
    if (!rule.id?.startsWith(`${pack.id}/`)) fail(at, `id must start with ${pack.id}/`);
    if (ids.has(rule.id)) fail(at, 'duplicate id');
    ids.add(rule.id);
    for (const key of ['title', 'plain', 'check', 'severity', 'explanation', 'source', 'fix']) {
      if (!rule[key]) fail(at, `missing ${key}`);
    }
    if (rule.plain && (rule.plain.length > 70 || !/[.]$/.test(rule.plain))) fail(at, 'plain must be one short sentence of 70 characters or fewer');
    if (!CHECKS.includes(rule.check)) fail(at, `unknown check ${rule.check}`);
    if (!SEVERITIES.includes(rule.severity)) fail(at, `unknown severity ${rule.severity}`);
    const kind = rule.kind ?? (rule.requires ? 'requires' : 'pattern');
    if (!KINDS.includes(kind)) fail(at, `unknown kind ${kind}`);

    const s = rule.source ?? {};
    for (const key of ['citation', 'url', 'checked', 'basis']) if (!s[key]) fail(at, `source is missing ${key}`);
    if (s.url && !/^https:\/\//.test(s.url)) fail(at, 'source url must use https');
    if (s.checked && !/^\d{4}-\d{2}-\d{2}$/.test(s.checked)) fail(at, 'source checked must be YYYY-MM-DD');

    for (const [n, ls] of (rule.localSources ?? []).entries()) {
      for (const key of ['countries', 'citation', 'url', 'checked', 'basis']) if (!ls[key]) fail(at, `localSources ${n + 1} is missing ${key}`);
      if (ls.url && !/^https:\/\//.test(ls.url)) fail(at, `localSources ${n + 1} url must use https`);
      if (ls.checked && !/^\d{4}-\d{2}-\d{2}$/.test(ls.checked)) fail(at, `localSources ${n + 1} checked must be YYYY-MM-DD`);
      for (const p of ls.products ?? []) if (!PRODUCTS.includes(p)) fail(at, `localSources ${n + 1} names unknown product ${p}`);
    }
    for (const t of rule.contentTypes ?? []) if (!CONTENT_TYPES.includes(t)) fail(at, `unknown content type ${t}`);
    for (const a of rule.audiences ?? []) if (!AUDIENCES.includes(a)) fail(at, `unknown audience ${a}`);
    // A rule with products: [] runs for every product, even in a pack scoped to some.
    for (const p of rule.products ?? []) if (!PRODUCTS.includes(p)) fail(at, `unknown product ${p}`);
    if (rule.products === undefined && pack.products) rule.products = pack.products;
    if (Array.isArray(rule.products) && rule.products.length === 0) delete rule.products;
    for (const field of ['when', 'alsoWhen', 'patterns', 'unless', 'unlessAnywhere', 'requires', 'near']) expand(rule, field, at);
    if (rule.families && kind !== 'pattern') fail(at, 'only a pattern rule can name a family in its patterns');
    for (const field of ['when', 'alsoWhen', 'patterns', 'unless', 'unlessAnywhere', 'requires', 'near']) checkPatterns(at, field, rule[field]);

    if (kind === 'pattern' && !rule.patterns?.length && !rule.families?.length) fail(at, 'a pattern rule needs patterns');
    if (kind === 'consumer-language' && !rule.patterns?.length) fail(at, 'needs patterns');
    if ((kind === 'requires' || kind === 'placement') && !rule.requires?.length) fail(at, `a ${kind} rule needs requires`);
    if (kind === 'placement' && !rule.placement) fail(at, 'a placement rule needs placement');

    // Every pattern rule reads the negation guard: a promise, incentive, comparison, approval or
    // "free" claim that the copy denies ("we do not offer a welcome bonus") is not made. A rule opts
    // out with skipNegated: false only when a denial cannot reverse its match: the match is itself a
    // denial or a warning ("not an ad", "no fees ever", "don't invest unless..."), or the rule checks
    // how a figure is written or where its terms sit. Each opt-out says why next to it.
    if (kind === 'pattern' && rule.skipNegated === undefined) rule.skipNegated = true;
    if (rule.skipNegated === false) delete rule.skipNegated;
    rule.pack = pack.id;
    rule.regulator = pack.regulator;
  }
  // Text people read gets curly quotes, so every screen quotes words the same way. Inserted text stays as written.
  for (const rule of pack.rules ?? []) {
    for (const key of ['title', 'plain', 'explanation', 'fix', 'alsoCheck']) {
      if (typeof rule[key] === 'string') rule[key] = rule[key].replace(/"([^"\n]*)"/g, '\u201C$1\u201D');
    }
    for (const ls of rule.localSources ?? []) if (typeof ls.explanation === 'string') ls.explanation = ls.explanation.replace(/"([^"\n]*)"/g, '\u201C$1\u201D');
  }
  packs.push(pack);
}

for (const pack of packs) {
  for (const rule of pack.rules ?? []) {
    for (const id of rule.skipIfFound ?? []) if (!ids.has(id)) fail(`packs/${pack.id}.yaml ${rule.id}`, `skipIfFound names unknown rule ${id}`);
  }
}

if (errors.length) {
  console.error(`Rule packs failed validation:\n  ${errors.join('\n  ')}`);
  process.exit(1);
}

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, JSON.stringify(packs, null, 2) + '\n');
const count = packs.reduce((n, p) => n + p.rules.length, 0);
console.log(`Built ${packs.length} pack${packs.length === 1 ? '' : 's'} with ${count} rules.`);
