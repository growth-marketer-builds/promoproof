// Keeps the reviewer sets for each market from getting worse. Each set was written by a reviewer who never
// saw the rules. The first run was blind; the rules were then fixed for every miss, so this test is not
// blind. It only stops a later change from losing what the rules catch today.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { check, PACKS, packsForCountries } from '../src/core/index.js';
import type { Audience, CheckSettings, ContentType } from '../src/core/types.js';

type Doc = { id: string; country: string; audience?: string; contentType: string; text: string; clean: boolean; planted: { quote: string; caughtBy?: string }[] };
const load = (file: string) => (JSON.parse(readFileSync(new URL(`../bench/reviewer-sets/${file}`, import.meta.url), 'utf8')) as { docs: Doc[] }).docs;
export const MARKET_SETS = [
  { file: 'uk-fca-2026-12-04.json', docs: 20, planted: 35 },
  { file: 'us-investments-2026-12-04.json', docs: 20, planted: 37 },
  { file: 'sg-mas-2026-12-04.json', docs: 20, planted: 35 },
  { file: 'hk-sfc-2026-12-04.json', docs: 20, planted: 36 },
  { file: 'au-asic-2026-12-04.json', docs: 20, planted: 36 },
  { file: 'eu-mica-2026-12-04.json', docs: 20, planted: 37 },
  { file: 'uae-2026-12-04.json', docs: 20, planted: 36 },
  { file: 'ca-ciro-2026-12-04.json', docs: 20, planted: 35 },
  { file: 'saudi-cma-2026-12-04.json', docs: 20, planted: 35 },
];

const triggers = new Map(
  PACKS.flatMap((p) => p.rules.filter((r) => r.kind === 'requires').map((r) => [r.id, (r.when ?? []).map((w) => new RegExp(w, 'i'))] as const)),
);
const settings = (d: Doc): CheckSettings => ({
  contentType: d.contentType as ContentType,
  audience: (d.audience ?? 'retail') as Audience,
  countries: [d.country],
  excludedCountries: [],
  channels: ['website'],
  packs: packsForCountries([d.country], PACKS.map((p) => p.id)),
});
function linesOf(text: string, quote: string): number[] {
  const start = text.toLowerCase().indexOf(quote.toLowerCase());
  if (start < 0) return [];
  const first = text.slice(0, start).split('\n').length - 1;
  return Array.from({ length: quote.split('\n').length }, (_, k) => first + k);
}

for (const set of MARKET_SETS) describe(`reviewer set ${set.file}`, () => {
  const docs = load(set.file);
  it(`has ${set.docs} documents and ${set.planted} planted problems`, () => {
    expect(docs).toHaveLength(set.docs);
    expect(docs.reduce((n, d) => n + d.planted.length, 0)).toBe(set.planted);
  });
  for (const d of docs) {
    it(`${d.id}: ${d.clean ? 'no must-fix or should-fix flags on clean copy' : `catches all ${d.planted.length} planted problems`}`, () => {
      const r = check(d.text, PACKS, settings(d));
      if (d.clean) {
        expect(r.findings.filter((f) => f.severity !== 'low').map((f) => `${f.ruleId} "${f.match}"`)).toEqual([]);
        return;
      }
      const lines = d.text.split('\n');
      for (const p of d.planted) {
        const at = linesOf(d.text, p.quote);
        expect(at.length, `quote not found: ${p.quote}`).toBeGreaterThan(0);
        const hit = r.findings.some(
          (f) => at.includes(f.line) || f.line < 0 || f.ruleId === p.caughtBy || at.some((i) => triggers.get(f.ruleId)?.some((re) => re.test(lines[i]!))),
        );
        expect(hit, `missed: ${p.quote}`).toBe(true);
      }
    });
  }
});
