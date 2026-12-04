import { jsPDF } from 'jspdf';
import { DISCLAIMER, countryLabel } from '../core/engine.js';
import { formatWhen, LOG_LIMITS } from '../core/approval.js';
import type { ApprovalEntry, LogCheck } from '../core/approval.js';
import { AUDIENCE_LABELS, CHANNEL_LABELS } from '../core/types.js';

export { LOG_LIMITS };

const DECISION = { approve: 'Approved', reject: 'Rejected', 'request-changes': 'Asked for changes' } as const;
const STAGE = { marketing: 'Marketing', compliance: 'Compliance', legal: 'Legal' } as const;

/** One problem FairPromo flagged, and what the team did about it. */
export interface ChangeRow {
  title: string;
  severity: string;
  source: string;
  outcome: string;
  /** The words that were flagged, so two cards with the same rule can be told apart. */
  words?: string;
}

/** One line of text drawn as a picture: a PNG data URL and its size in points. */
export interface TextImage {
  data: string;
  w: number;
  h: number;
}

/**
 * Draws text the built-in PDF font cannot show (Chinese, Arabic, Greek, emoji) as pictures, one per line
 * that fits the given width. The page supplies it, using the fonts on the reader's own device.
 */
export type DrawText = (text: string, sizePt: number, bold: boolean, maxWidthPt: number) => TextImage[] | null;

/** A readable PDF of the approval log, for sharing with an auditor or regulator on request. */
export function approvalLogPdf(
  log: ApprovalEntry[],
  check: LogCheck,
  title = 'Untitled document',
  text?: string,
  changes?: ChangeRow[],
  draw?: DrawText,
): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 48;
  const width = doc.internal.pageSize.getWidth() - margin * 2;
  const bottom = doc.internal.pageSize.getHeight() - margin;
  let y = margin;

  // The built-in PDF font only has Western European letters, so an emoji or other symbol would print
  // as junk. Those show as [symbol] instead, and the record says so. The fingerprint is of the real text.
  let swapped = false;
  // Latin letters the font lacks (Polish, Czech, Turkish and so on) print as the plain letter, so a name like
  // Łukasz Wójcik stays readable. Only what is left after that becomes [symbol].
  const FOLD: Record<string, string> = { ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ħ: 'h', Ħ: 'H', ı: 'i', ŀ: 'l', Ŀ: 'L', œ: 'oe', Œ: 'OE' };
  const fold = (t: string) =>
    t.replace(/[^\x00-\xff\u2018\u2019\u201c\u201d\u2013\u2014\u2022\u2026\u20ac\u2122]/gu, (ch) => {
      if (FOLD[ch]) return FOLD[ch];
      const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return base !== ch && /^[\x20-\x7e\xa0-\xff]+$/.test(base) ? base : ch;
    });
  const UNPRINTABLE = /[^\x09\x0a\x0d\x20-\x7e\xa0-\xff\u2018\u2019\u201c\u201d\u2013\u2014\u2022\u2026\u20ac\u2122]/u;
  let pictured = false;
  const printable = (t: string) =>
    fold(t).replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff\u2018\u2019\u201c\u201d\u2013\u2014\u2022\u2026\u20ac\u2122]+/gu, () => {
      swapped = true;
      return '[symbol]';
    });
  const write = (raw: string, size = 10, style: 'normal' | 'bold' = 'normal', gap = 4) => {
    // A name like 王伟 or a comment in Arabic is kept as the reviewer wrote it, drawn as a picture of the text.
    const images = draw && UNPRINTABLE.test(fold(raw)) ? draw(raw, size, style === 'bold', width) : null;
    if (images?.length) {
      pictured = true;
      for (const im of images) {
        if (y + size > bottom) {
          doc.addPage();
          y = margin;
        }
        doc.addImage(im.data, 'PNG', margin, y + size * 0.15, im.w, im.h);
        y += size * 1.35;
      }
      y += gap;
      return;
    }
    const text = printable(raw);
    doc.setFont('helvetica', style).setFontSize(size);
    for (const line of doc.splitTextToSize(text, width) as string[]) {
      if (y + size > bottom) {
        doc.addPage();
        y = margin;
      }
      doc.text(line, margin, y + size);
      y += size * 1.35;
    }
    y += gap;
  };

  write('FairPromo sign-off record', 18, 'bold', 6);
  write(`Document: ${title}`, 11);
  write(`Exported: ${formatWhen(new Date().toISOString())}`, 9);
  write(
    check.intact
      ? 'Record check: every entry is intact and linked to the one before it.'
      : `Record check: problems found. ${check.problems.join(' ')}`,
    10,
    'bold',
  );
  const lastEntry = log[log.length - 1];
  if (log.some((e) => e.decision === 'approve')) {
    write(
      !check.matchesLastApproval
        ? 'The current text does not match the version last approved, or was not supplied.'
        : lastEntry && lastEntry.decision !== 'approve'
          ? `The current text matches the version last approved, but ${STAGE[lastEntry.stage]} then ${DECISION[lastEntry.decision].toLowerCase()}.`
          : 'The current text matches the version last approved.',
      10,
    );
  }
  y += 6;

  for (const e of log) {
    write(`${e.index + 1}. ${STAGE[e.stage]}: ${DECISION[e.decision]}`, 12, 'bold', 2);
    write(`${e.reviewer}, ${e.role}. ${formatWhen(e.timestamp)}`, 10, 'normal', 2);
    write(
      `Version ${e.documentVersion}. Audience: ${AUDIENCE_LABELS[e.settings.audience] ?? e.settings.audience}. Runs in: ${
        e.settings.countries.map(countryLabel).join(', ') || 'not set'
      }. Must not reach: ${e.settings.excludedCountries.map(countryLabel).join(', ') || 'none set'}. Channels: ${
        e.settings.channels.map((c) => CHANNEL_LABELS[c] ?? c).join(', ') || 'not set'
      }. Type: ${e.settings.contentType.replace(/-/g, ' ')}.`,
      9,
      'normal',
      2,
    );
    write(`Open in FairPromo at review: ${e.findings.high} must fix, ${e.findings.medium} should fix, ${e.findings.low} to check${e.findings.dismissed ? `. Dismissed by the writer, with reasons: ${e.findings.dismissed}` : ''}.`, 9, 'normal', 2);
    if (e.firstUse || e.lastUse) write(`First use: ${e.firstUse ?? 'not set'}. Last use: ${e.lastUse ?? 'not set'}.`, 9, 'normal', 2);
    if (e.comments) write(`Comments: ${e.comments}`, 10, 'normal', 2);
    write(`Document fingerprint: ${e.documentHash}`, 7, 'normal', 1);
    write(`Entry fingerprint: ${e.entryHash}`, 7, 'normal', 1);
    write(`Previous entry: ${e.previousHash}`, 7, 'normal', 10);
  }

  // What was flagged, the rule behind it and what happened, so a reviewer can see how the draft got here.
  if (changes?.length) {
    write('What FairPromo flagged and what happened', 12, 'bold', 4);
    changes.forEach((c, i) => {
      write(`${i + 1}. ${c.title} (${c.severity})`, 10, 'bold', 1);
      if (c.words) write(`Words: "${c.words}"`, 9, 'normal', 1);
      write(`Rule: ${c.source}`, 9, 'normal', 1);
      write(`Outcome: ${c.outcome}`, 9, 'normal', 6);
    });
    y += 4;
  }

  // Keep the words themselves with the record, not only their fingerprint.
  if (text !== undefined) {
    // A later "asked for changes" or "rejected" on the same text means it is not approved any more,
    // so the heading never calls it approved when the latest decision says otherwise.
    const lastApproval = [...log].reverse().find((e) => e.decision === 'approve');
    const last = log[log.length - 1];
    const heading = !(check.matchesLastApproval && lastApproval && last)
      ? 'Current text (not the version last approved)'
      : last.decision === 'approve'
        ? 'Approved text (matches the last approval fingerprint)'
        : `Text under review (approved at ${STAGE[lastApproval.stage]}, then ${DECISION[last.decision].toLowerCase()} at ${STAGE[last.stage]})`;
    write(heading, 12, 'bold', 4);
    for (const line of text.split(/\r?\n/)) write(line || ' ', 10, 'normal', 1);
    y += 10;
  }

  write(LOG_LIMITS, 8, 'normal', 6);
  if (pictured) write('Lines in scripts the PDF font cannot show, such as Chinese or Arabic, are printed as pictures of the text, so they cannot be searched or copied here. The sign-off CSV and sign-off file hold them as text, and the fingerprints are of the real text.', 8);
  if (swapped) write('Emoji and other symbols the PDF font cannot show are printed as [symbol]. The fingerprints are of the real text.', 8);
  write(DISCLAIMER, 8);
  return doc;
}
