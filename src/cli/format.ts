import { detectProducts, longDate, NO_PRODUCT_NOTE, splitLines } from '../core/engine.js';
import { PRODUCT_LABELS } from '../core/types.js';
import type { Report } from '../core/types.js';

const SEV_LABEL = { high: 'HIGH', medium: 'MEDIUM', low: 'LOW' } as const;

export function formatText(report: Report, text: string, color: boolean): string {
  const c = (code: number, s: string) => (color ? `\x1b[${code}m${s}\x1b[0m` : s);
  const sevColor = { high: 31, medium: 33, low: 36 } as const;
  const lines = splitLines(text);
  const out: string[] = [];

  out.push(c(1, report.summary));
  out.push(`Packs: ${report.packs.join(', ') || 'none'}`);
  out.push(`Checked as: ${report.products.map((p) => PRODUCT_LABELS[p]).join('; ')}`);
  if (!report.settings.products?.length && !detectProducts(text).length) out.push(NO_PRODUCT_NOTE);
  for (const n of report.notCovered) out.push(c(33, `Not checked: ${n}`));
  for (const u of report.unread ?? []) out.push(c(33, `Not fully read, line ${u.line + 1}: no rule matched this line about money. Have a person or the AI second read look: ${u.text}`));
  out.push('');

  for (const f of report.findings) {
    const where = f.line >= 0 ? `line ${f.line + 1}` : 'whole document';
    out.push(`${c(sevColor[f.severity], SEV_LABEL[f.severity])}  ${f.title}  (${where}, ${f.ruleId})`);
    if (f.line >= 0) {
      const src = lines[f.line] ?? '';
      out.push(`    ${src.slice(0, f.start)}${c(4, src.slice(f.start, f.end))}${src.slice(f.end)}`.trimEnd());
    }
    if (f.ai) out.push(`    Found by the AI second read (${f.ai.provider}): ${f.ai.why} An AI can be wrong, so check it.`);
    out.push(`    Why: ${f.explanation}`);
    out.push(`    Fix: ${f.suggestion}`);
    if (f.insert) out.push(`    Add: ${f.insert}`);
    out.push(`    Source: ${f.source.citation}, ${f.source.url} (checked ${longDate(f.source.checked)})`);
    out.push('');
  }

  const r = report.readability;
  out.push(r.tooShort ? `Readability: ${r.label}.` : `Readability: ${r.score} out of 100, ${r.label}. Average sentence length ${r.averageSentenceLength} words.`);
  for (const h of r.hardSentences) out.push(`    Line ${h.line + 1}: ${h.words} words. Consider splitting it.`);
  out.push('');
  out.push(c(2, report.disclaimer));
  return out.join('\n') + '\n';
}
