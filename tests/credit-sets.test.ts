// Keeps the reviewer credit sets from getting worse. Each set was written by a reviewer who never saw the
// rules, and the sets are listed in docs/results.md. This test is not blind: it only stops a later
// change from losing what the rules catch today.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { check, PACKS, packsForCountries } from '../src/core/index.js';
import type { CheckSettings, ContentType } from '../src/core/types.js';

type Doc = { id: string; country: string; contentType: string; text: string; clean: boolean; planted: { quote: string; caughtBy?: string }[] };
const load = (file: string) => (JSON.parse(readFileSync(new URL(`../bench/reviewer-sets/${file}`, import.meta.url), 'utf8')) as { docs: Doc[] }).docs;
const SETS = [
  { file: 'credit-2026-12-04.json', docs: 16, planted: 28 },
  { file: 'credit-2026-12-04-b.json', docs: 20, planted: 35 },
  { file: 'credit-2026-12-04-c.json', docs: 20, planted: 36 },
  { file: 'credit-2026-12-04-d.json', docs: 20, planted: 41 },
];

// For a "requires" rule: the patterns that make it ask for the missing wording.
const triggers = new Map(
  PACKS.flatMap((p) => p.rules.filter((r) => r.kind === 'requires').map((r) => [r.id, (r.when ?? []).map((w) => new RegExp(w, 'i'))] as const)),
);

const settings = (d: Doc): CheckSettings => ({
  contentType: d.contentType as ContentType,
  audience: 'retail',
  countries: [d.country],
  excludedCountries: [],
  channels: ['website'],
  packs: packsForCountries([d.country], PACKS.map((p) => p.id)),
});

/** Line numbers (0-based) a quote sits on, read the same way the engine splits lines. */
function linesOf(text: string, quote: string): number[] {
  const lines = text.split('\n');
  const start = text.toLowerCase().indexOf(quote.toLowerCase());
  if (start < 0) return [];
  const first = text.slice(0, start).split('\n').length - 1;
  const last = first + quote.split('\n').length - 1;
  return lines.map((_, i) => i).filter((i) => i >= first && i <= last);
}

for (const set of SETS) describe(`reviewer credit set ${set.file}`, () => {
  const docs = load(set.file);
  it(`has ${set.docs} documents and ${set.planted} planted problems`, () => {
    expect(docs).toHaveLength(set.docs);
    expect(docs.reduce((n, d) => n + d.planted.length, 0)).toBe(set.planted);
  });

  for (const d of docs) {
    it(`${d.id}: ${d.clean ? 'no must-fix or should-fix flags on clean copy' : `catches all ${d.planted.length} planted problems`}`, () => {
      const r = check(d.text, PACKS, settings(d));
      const credit = r.findings.filter((f) => f.pack === 'uk-fca-credit' || f.pack === 'us-credit');
      if (d.clean) {
        expect(r.findings.filter((f) => f.severity !== 'low').map((f) => `${f.ruleId} "${f.match}"`)).toEqual([]);
        return;
      }
      for (const p of d.planted) {
        const at = linesOf(d.text, p.quote);
        expect(at.length, `quote not found: ${p.quote}`).toBeGreaterThan(0);
        // A finding on the quote's line counts as caught. So does a "requires" finding raised elsewhere,
        // when the quote's own line would also have set it off: the rule is raised once, at the first
        // line that needs the missing wording, and one fix covers every line that needs it.
        const lines = d.text.split('\n');
        const hit = credit.some(
          (f) =>
            at.includes(f.line) ||
            f.line < 0 ||
            f.ruleId === p.caughtBy ||
            at.some((i) => triggers.get(f.ruleId)?.some((re) => re.test(lines[i]!))),
        );
        expect(hit, `missed: ${p.quote}`).toBe(true);
      }
    });
  }
});
