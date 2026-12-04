import type { CheckSettings, Report } from './types.js';

export const STAGES = ['marketing', 'compliance', 'legal'] as const;
export type Stage = (typeof STAGES)[number];
export type Decision = 'approve' | 'reject' | 'request-changes';

export interface ApprovalInput {
  stage: Stage;
  /** Typed in by the reviewer. Not a verified login. */
  reviewer: string;
  role: string;
  decision: Decision;
  comments?: string;
  /** Optional dates the communication was first and last used, as YYYY-MM-DD. */
  firstUse?: string;
  lastUse?: string;
}

export interface ApprovalEntry extends ApprovalInput {
  index: number;
  timestamp: string;
  /** 1 for the first version reviewed, rising each time the document changes. */
  documentVersion: number;
  /** SHA-256 of the exact text that was reviewed. */
  documentHash: string;
  settings: CheckSettings;
  /** Open findings at review. dismissed is how many the writer dismissed with a reason; older entries leave it out. */
  findings: { high: number; medium: number; low: number; dismissed?: number };
  /** entryHash of the entry before this one, or 64 zeros for the first. */
  previousHash: string;
  /** SHA-256 of every field above. */
  entryHash: string;
}

export const GENESIS = '0'.repeat(64);

export const LOG_LIMITS =
  'Reviewer names and roles are typed in, not verified logins. Each entry stores a SHA-256 fingerprint of the exact text reviewed and of the entry before it, so a later change to the document shows up. The record is kept in the browser it was made in, and travels in a sign-off file when it is passed to the next reviewer. It is a working record of who approved what, not a secure audit trail.';

export function normalise(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}

export async function sha256(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** JSON with keys sorted at every level, so the same entry always hashes the same way. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    return `{${Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

async function hashEntry(entry: Omit<ApprovalEntry, 'entryHash'>): Promise<string> {
  return sha256(canonical(entry));
}

/** Adds a decision to the log for the given text and report. Returns a new log; the old one is untouched. */
export async function addApproval(
  log: ApprovalEntry[],
  text: string,
  report: Report,
  input: ApprovalInput,
  now: Date = new Date(),
): Promise<ApprovalEntry[]> {
  if (!input.reviewer.trim()) throw new Error('Enter the reviewer name.');
  if (!input.role.trim()) throw new Error('Enter the reviewer role.');
  if (!STAGES.includes(input.stage)) throw new Error(`Unknown stage "${input.stage}".`);
  const documentHash = await sha256(normalise(text));
  const last = log[log.length - 1];
  const documentVersion = !last ? 1 : last.documentHash === documentHash ? last.documentVersion : last.documentVersion + 1;
  const base: Omit<ApprovalEntry, 'entryHash'> = {
    ...input,
    reviewer: input.reviewer.trim(),
    role: input.role.trim(),
    comments: input.comments?.trim() || undefined,
    index: log.length,
    timestamp: now.toISOString(),
    documentVersion,
    documentHash,
    settings: report.settings,
    findings: { ...report.counts, ...(report.dismissed ? { dismissed: report.dismissed } : {}) },
    previousHash: last?.entryHash ?? GENESIS,
  };
  return [...log, { ...base, entryHash: await hashEntry(base) }];
}

export interface LogCheck {
  /** True when every entry is intact and linked to the one before it. */
  intact: boolean;
  /** True when the current text is the version the last approval covered. */
  matchesLastApproval: boolean;
  problems: string[];
}

/** Checks the hash chain and whether the text has changed since it was last approved. */
export async function verifyLog(log: ApprovalEntry[], currentText?: string): Promise<LogCheck> {
  const problems: string[] = [];
  let previous = GENESIS;
  for (const [i, entry] of log.entries()) {
    const { entryHash, ...rest } = entry;
    if (entry.index !== i) problems.push(`Entry ${i + 1} is out of order.`);
    if (entry.previousHash !== previous) problems.push(`Entry ${i + 1} does not link to the entry before it.`);
    if ((await hashEntry(rest)) !== entryHash) problems.push(`Entry ${i + 1} was changed after it was recorded.`);
    previous = entryHash;
  }
  const lastApproval = [...log].reverse().find((e) => e.decision === 'approve');
  let matchesLastApproval = false;
  if (currentText !== undefined && lastApproval) {
    matchesLastApproval = (await sha256(normalise(currentText))) === lastApproval.documentHash;
    if (!matchesLastApproval) problems.push('The document changed after its last approval.');
  }
  return { intact: !problems.some((p) => p.startsWith('Entry')), matchesLastApproval, problems };
}

/**
 * The stage that should review next. Each stage approves in order. A rejection or request for
 * changes sends the document back to marketing, and a new version starts again from marketing.
 */
export function nextStage(log: ApprovalEntry[], documentHash: string): Stage | 'done' {
  const current = log.filter((e) => e.documentHash === documentHash);
  let stage = 0;
  for (const e of current) {
    if (e.decision !== 'approve') stage = 0;
    else if (STAGES.indexOf(e.stage) === stage) stage++;
  }
  return STAGES[stage] ?? 'done';
}

// Plain headings and words, so the record reads the same in Excel or Google Sheets as it does in the PDF.
const CSV_COLUMNS = [
  'Entry', 'Time (UTC)', 'Stage', 'Reviewer', 'Role', 'Decision', 'Comments', 'Document version',
  'Document fingerprint', 'Audience', 'Countries', 'Must not reach', 'Channels', 'Content type', 'Must fix',
  'Should fix', 'To check', 'Dismissed', 'First use', 'Last use', 'Previous entry fingerprint', 'Entry fingerprint',
] as const;
const CSV_STAGE = { marketing: 'Marketing', compliance: 'Compliance', legal: 'Legal' } as const;
const CSV_DECISION = { approve: 'Approved', reject: 'Rejected', 'request-changes': 'Asked for changes' } as const;

function csvCell(value: unknown): string {
  let s = value === undefined || value === null ? '' : String(value);
  // Stop spreadsheet apps from running a cell as a formula.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function logToCsv(log: ApprovalEntry[]): string {
  const rows = log.map((e) =>
    [
      e.index + 1,
      e.timestamp.replace('T', ' ').replace(/\.\d+Z$|Z$/, ''),
      CSV_STAGE[e.stage] ?? e.stage,
      e.reviewer,
      e.role,
      CSV_DECISION[e.decision] ?? e.decision,
      e.comments,
      e.documentVersion,
      e.documentHash,
      e.settings.audience,
      e.settings.countries.join(' '),
      e.settings.excludedCountries.join(' '),
      e.settings.channels.join(' '),
      e.settings.contentType.replace(/-/g, ' '),
      e.findings.high,
      e.findings.medium,
      e.findings.low,
      e.findings.dismissed ?? 0,
      e.firstUse,
      e.lastUse,
      e.previousHash,
      e.entryHash,
    ]
      .map(csvCell)
      .join(','),
  );
  return [CSV_COLUMNS.join(','), ...rows].join('\r\n') + '\r\n';
}

/** One readable date format for the screen and the PDF, always in UTC so every reviewer sees the same time. */
export function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' });
  return `${date}, ${time} UTC`;
}
