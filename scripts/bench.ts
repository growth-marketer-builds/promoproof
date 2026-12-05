// Runs the rules engine over the tuning documents in bench/cases and reports, per rule pack, how many
// planted problems it caught and how many flags were not in the answer key. Results are also written to bench/results.json with the date run.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from 'js-yaml';
import { check, PACKS } from '../src/core/index.js';
import type { CheckSettings, Finding } from '../src/core/types.js';

interface Expect {
  rule: string;
  /** 1-based line, or 0 for a whole-document problem. */
  line: number;
}
interface Case {
  id: string;
  clean?: boolean;
  settings: CheckSettings;
  text: string;
  expect: Expect[];
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'bench', 'cases');
const kinds = new Map(PACKS.flatMap((p) => p.rules.map((r) => [r.id, r.kind ?? (r.requires ? 'requires' : 'pattern')] as const)));
// For these, where the engine anchors the finding is a hint, so only the rule has to match.
const documentLevel = new Set(['requires', 'placement', 'reminder', 'audience-legend', 'distribution-legend', 'legend-channel-mismatch']);

interface Tally {
  planted: number;
  caught: number;
  findings: number;
  falseAlarms: number;
  cleanDocs: number;
  cleanWithHigh: number;
}
const blank = (): Tally => ({ planted: 0, caught: 0, findings: 0, falseAlarms: 0, cleanDocs: 0, cleanWithHigh: 0 });
const byPack = new Map<string, Tally>();
const tally = (pack: string) => byPack.get(pack) ?? byPack.set(pack, blank()).get(pack)!;
const misses: string[] = [];
const alarms: string[] = [];
let docs = 0;

for (const file of readdirSync(dir).filter((f) => f.endsWith('.yaml')).sort()) {
  const { cases } = load(readFileSync(join(dir, file), 'utf8')) as { cases: Case[] };
  for (const c of cases) {
    docs++;
    const report = check(c.text.replace(/\n$/, ''), PACKS, c.settings);
    const unmatched: Finding[] = [...report.findings];
    for (const e of c.expect) {
      const pack = e.rule.split('/')[0]!;
      const t = tally(pack);
      t.planted++;
      const loose = documentLevel.has(kinds.get(e.rule) ?? '') || e.line === 0;
      // A finding that cites two rules (the same ask from two packs) counts for both.
      const i = unmatched.findIndex((f) => (f.ruleId === e.rule || f.also?.some((a) => a.ruleId === e.rule)) && (loose || f.line + 1 === e.line));
      if (i >= 0) {
        t.caught++;
        const f = unmatched[i]!;
        // Keep a two-rule finding until each rule it cites has been matched.
        if (f.also?.length && f.ruleId !== e.rule) unmatched[i] = { ...f, also: f.also.filter((a) => a.ruleId !== e.rule) };
        else if (f.also?.length) unmatched[i] = { ...f, ruleId: f.also[0]!.ruleId, pack: f.also[0]!.ruleId.split('/')[0]!, also: f.also.slice(1) };
        else unmatched.splice(i, 1);
      } else misses.push(`${c.id}: missed ${e.rule}${e.line ? ` on line ${e.line}` : ''}`);
    }
    for (const f of report.findings) for (const id of [f.ruleId, ...(f.also ?? []).map((a) => a.ruleId)]) tally(id.split('/')[0]!).findings++;
    for (const f of unmatched) {
      tally(f.pack).falseAlarms++;
      alarms.push(`${c.id}: unexpected ${f.ruleId}${f.line >= 0 ? ` on line ${f.line + 1} ("${f.match}")` : ''}`);
    }
    if (c.clean) {
      for (const pack of report.packs) {
        const t = tally(pack);
        t.cleanDocs++;
        if (report.findings.some((f) => f.pack === pack && f.severity === 'high')) t.cleanWithHigh++;
      }
    }
  }
}

const rows = [...byPack.entries()].sort();
const date = new Date().toISOString().slice(0, 10);
console.log(`FairPromo tuning set, rules engine only, run ${date} on ${docs} documents the rules were tuned on (not a blind test)\n`);
// Counts only, no percentages: these documents are the set the rules were tuned on, so a rate
// would read as blind accuracy, which it is not.
console.log('| Pack | Planted in the tuning set | Caught on the tuning set | Findings on the tuning set | Flags not in the answer key | Clean tuning docs with a must-fix flag |');
console.log('| --- | --- | --- | --- | --- | --- |');
for (const [pack, t] of rows) {
  console.log(`| ${pack} | ${t.planted} | ${t.caught} | ${t.findings} | ${t.falseAlarms} | ${t.cleanWithHigh} of ${t.cleanDocs} |`);
}
if (misses.length) console.log(`\nMissed:\n  ${misses.join('\n  ')}`);
if (alarms.length) console.log(`\nFalse alarms:\n  ${alarms.join('\n  ')}`);

writeFileSync(
  join(root, 'bench', 'results.json'),
  JSON.stringify({ date, engine: 'rules only', documents: docs, packs: Object.fromEntries(rows), misses, falseAlarms: alarms }, null, 2) + '\n',
);
