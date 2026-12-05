// Downloading the fixed copy as a Word file.
import { splitLines } from '../../src/core/index.js';
import { $, download } from './ui.js';
import { state } from './state.js';
import { isFixed, raisedOnOriginal, keyOf, activeFindings, isInline, rwEnd, rwStart, draftLead, effectiveReport } from './checking.js';

// ---------- Exports ----------

export function revisions() {
  return activeFindings()
    .filter((f) => isInline(f) && state.rewrites[keyOf(f)] !== undefined)
    .map((f) => ({ line: f.line, start: rwStart(f), end: rwEnd(f), replacement: state.rewrites[keyOf(f)] ?? '' }));
}

// Pasted copy has no file name, so files and records are named from its opening words instead of "Your copy".
export function docTitle() {
  if (state.title && state.title !== 'Your copy') return state.title;
  const first = splitLines(state.text).find((l) => l.trim()) ?? '';
  const words = first.replace(/[^\p{L}\p{N}'’%£$€ -]+/gu, ' ').trim().split(/\s+/).filter(Boolean);
  return words.length ? words.slice(0, 6).join(' ') + (words.length > 6 ? '...' : '') : 'Your copy';
}

export function fileBase() {
  return (docTitle() || 'copy').replace(/\.[a-z]+$/i, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'copy';
}

export async function exportDocx() {
  const btn = $<HTMLButtonElement>('export-docx');
  btn.disabled = true;
  try {
    const { docxBlob } = await import('../../src/export/docx.js');
    download(`${fileBase()}.fairpromo.docx`, await docxBlob(state.text, effectiveReport(draftLead()), { revisions: revisions(), added: (f) => !!state.added[keyOf(f)], resolved: isFixed, raised: raisedOnOriginal() }), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  } finally {
    btn.disabled = false;
  }
}
