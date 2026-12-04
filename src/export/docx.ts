import {
  CommentRangeEnd,
  CommentRangeStart,
  CommentReference,
  DeletedTextRun,
  Document,
  InsertedTextRun,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import type { ICommentOptions, ParagraphChild } from 'docx';
import { insertAfterLine, longDate, splitLines } from '../core/engine.js';
import { keepRevisions } from '../core/fixes.js';
import type { Revision } from '../core/fixes.js';
import type { Finding, Report } from '../core/types.js';

export type { Revision } from '../core/fixes.js';

export interface DocxOptions {
  /** Accepted rewrites, shown as tracked deletions and insertions. */
  revisions?: Revision[];
  /** Add each missing required element (risk warnings, legends) as a tracked insertion. Default true. */
  insertMissing?: boolean;
  /**
   * The wording the writer chose to add. When set, only these are inserted, so accepting every tracked
   * change in Word gives exactly the text that was fixed and signed off. The rest stay as comments.
   */
  added?: (f: Finding) => boolean;
  /** Name shown on the tracked changes and comments. Default "FairPromo". */
  author?: string;
  date?: Date;
  /** Findings the writer has already fixed in this draft. Their comments say so instead of asking for a fix. */
  resolved?: (f: Finding) => boolean;
  /**
   * New problems that the writer's own rewrites brought in, with the line of this text they sit on.
   * Each gets a comment on that line, so the Word file lists every open issue the summary counts.
   */
  raised?: { line: number; finding: Finding }[];
}

const SEV = { high: 'Must fix', medium: 'Should fix', low: 'Check' } as const;

function commentText(f: Finding, resolved: boolean, inserted: boolean): string[] {
  const source = `Rule ${f.ruleId}. Source: ${f.source.citation}, ${f.source.url} (checked ${longDate(f.source.checked)}).`;
  if (resolved) return [`Fixed in this draft: ${f.title}`, `Why it was flagged: ${f.explanation}`, source];
  return [
    `${SEV[f.severity]}: ${f.title}`,
    ...(f.ai ? [`Found by the AI second read (${f.ai.provider}): ${f.ai.why} An AI can be wrong, so check it.`] : []),
    `Why: ${f.explanation}`,
    `Suggested fix: ${f.suggestion}`,
    ...(f.insert && !f.missing ? [`Use this wording: ${f.insert}`] : []),
    ...(inserted ? ['FairPromo added the wording here as a tracked change. Accept it, or reject it and fix this another way.'] : []),
    ...(f.also ?? []).map((a) => `Also breaks ${a.source.citation}: ${a.title}. ${a.source.url}`),
    source,
  ];
}


/**
 * Builds the Word document. Every finding becomes a comment on the flagged words. Accepted rewrites
 * become tracked deletions and insertions, and missing required text is added as a tracked insertion
 * so legal can accept or reject each change in Word.
 */
export function buildDocx(text: string, report: Report, options: DocxOptions = {}): Document {
  const author = options.author ?? 'FairPromo';
  const date = (options.date ?? new Date()).toISOString();
  const lines = splitLines(text);
  let nextId = 1;
  const comments: ICommentOptions[] = [];

  function addComment(paragraphs: string[]): number {
    const id = nextId++;
    comments.push({ id, author, initials: 'PP', date: new Date(date), children: paragraphs.map((p) => new Paragraph(p)) });
    return id;
  }

  // The first comment carries the summary and the disclaimer, so every export has it.
  const summaryId = addComment([report.summary, ...report.notCovered.map((n) => `Not checked: ${n}`), report.disclaimer]);

  const revisions = keepRevisions(options.revisions ?? []);
  // Findings with text to add (a risk warning, a legend) get their own inserted paragraph, placed
  // where the page puts it. Everything else is a comment on the words flagged or on its line.
  const isInline = (f: Finding) => !f.missing && f.line >= 0 && f.end > f.start;
  const inline = report.findings.filter(isInline);
  const insertMissing = options.insertMissing ?? true;
  const resolved = options.resolved ?? (() => false);
  const inserts = (f: Finding) => !!f.insert && (options.added ? options.added(f) : insertMissing && !isInline(f));

  const insertsAfter = new Map<number, Finding[]>();
  const onLine = new Map<number, Finding[]>();
  for (const f of report.findings) {
    if (inserts(f)) {
      const key = insertAfterLine(f, lines[0]);
      insertsAfter.set(key, [...(insertsAfter.get(key) ?? []), f]);
    } else if (!isInline(f)) {
      // No new paragraph for a comment alone, so the Word text stays the same as the signed text.
      const key = Math.max(f.line, 0);
      onLine.set(key, [...(onLine.get(key) ?? []), f]);
    }
  }
  const raised = new Set<Finding>();
  for (const { line, finding } of options.raised ?? []) {
    const key = Math.min(Math.max(line, 0), lines.length - 1);
    raised.add(finding);
    onLine.set(key, [...(onLine.get(key) ?? []), finding]);
  }
  const lineComment = (f: Finding) => {
    if (!raised.has(f)) return commentText(f, resolved(f), false);
    const [head, ...rest] = commentText(f, false, false);
    return [`Raised by an edit. ${head}`, ...rest];
  };

  const paragraphs: Paragraph[] = [];
  const insertParagraphs = (key: number) => {
    for (const f of insertsAfter.get(key) ?? []) {
      const done = resolved(f);
      const id = addComment(commentText(f, done, !done));
      paragraphs.push(
        new Paragraph({
          children: [new CommentRangeStart(id), new InsertedTextRun({ text: f.insert, id: nextId++, author, date }), new CommentRangeEnd(id), new TextRun({ children: [new CommentReference(id)] })],
        }),
      );
    }
  };

  insertParagraphs(-1);
  lines.forEach((lineText, i) => {
    const children = lineChildren(
      lineText,
      inline.filter((f) => f.line === i).map((f) => ({ f, id: addComment(commentText(f, resolved(f), false)) })),
      revisions.filter((r) => r.line === i),
      () => nextId++,
      author,
      date,
    );
    const anchors = [...(i === 0 ? [summaryId] : []), ...(onLine.get(i) ?? []).map((f) => addComment(lineComment(f)))];
    for (const id of anchors) {
      children.unshift(new CommentRangeStart(id));
      children.push(new CommentRangeEnd(id), new TextRun({ children: [new CommentReference(id)] }));
    }
    paragraphs.push(new Paragraph({ children }));
    insertParagraphs(i);
  });

  return new Document({
    creator: 'FairPromo',
    lastModifiedBy: 'FairPromo',
    title: 'FairPromo pre-check',
    description: `${report.summary} ${report.disclaimer}`,
    comments: { children: comments },
    // Without a set font, Word falls back to Times New Roman. Calibri 11 is what Word users expect to see.
    styles: { default: { document: { run: { font: 'Calibri', size: 22 } } } },
    sections: [{ children: paragraphs }],
  });
}

function lineChildren(
  lineText: string,
  flagged: { f: Finding; id: number }[],
  revisions: Revision[],
  newId: () => number,
  author: string,
  date: string,
): ParagraphChild[] {
  const cuts = new Set<number>([0, lineText.length]);
  for (const { f } of flagged) cuts.add(f.start).add(Math.min(f.end, lineText.length));
  for (const r of revisions) cuts.add(r.start).add(Math.min(r.end, lineText.length));
  const points = [...cuts].sort((a, b) => a - b);
  const out: ParagraphChild[] = [];

  const insertionsAt = (pos: number) => {
    for (const r of revisions) {
      if (Math.min(r.end, lineText.length) === pos && r.replacement) {
        out.push(new InsertedTextRun({ text: r.replacement, id: newId(), author, date }));
      }
    }
  };

  for (let k = 0; k < points.length; k++) {
    const pos = points[k] ?? 0;
    // Close comments that end here, then add any rewrite that ends here, then open new comments.
    for (const { f, id } of flagged) {
      if (Math.min(f.end, lineText.length) === pos && f.start < pos) {
        out.push(new CommentRangeEnd(id), new TextRun({ children: [new CommentReference(id)] }));
      }
    }
    insertionsAt(pos);
    for (const { f, id } of flagged) if (f.start === pos) out.push(new CommentRangeStart(id));
    const next = points[k + 1];
    if (next === undefined) break;
    const segment = lineText.slice(pos, next);
    if (!segment) continue;
    const deleted = revisions.some((r) => r.start <= pos && next <= r.end);
    out.push(deleted ? new DeletedTextRun({ text: segment, id: newId(), author, date }) : new TextRun(segment));
  }
  return out;
}

/** Word file as bytes, for the command line. */
export async function docxBuffer(text: string, report: Report, options?: DocxOptions): Promise<Uint8Array> {
  return new Uint8Array(await Packer.toArrayBuffer(buildDocx(text, report, options)));
}

/** Word file as a Blob, for the browser. */
export function docxBlob(text: string, report: Report, options?: DocxOptions): Promise<Blob> {
  return Packer.toBlob(buildDocx(text, report, options));
}
