import { describe, expect, it } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import { addApproval, logToCsv, nextStage, sha256, verifyLog } from '../src/core/approval.js';
import type { ApprovalEntry } from '../src/core/approval.js';
import { approvalLogPdf } from '../src/export/approval-pdf.js';
import type { CheckSettings } from '../src/core/types.js';

const settings: CheckSettings = {
  contentType: 'press-release',
  audience: 'retail',
  countries: ['GB'],
  excludedCountries: ['US'],
  channels: ['website'],
  packs: ['uk-fca'],
};
const TEXT = 'Not for distribution in the United States.\nOur new savings account launches today.';
const report = check(TEXT, PACKS, settings);
const at = (min: number) => new Date(Date.UTC(2026, 11, 2, 9, min));

async function fullLog(): Promise<ApprovalEntry[]> {
  let log: ApprovalEntry[] = [];
  log = await addApproval(log, TEXT, report, { stage: 'marketing', reviewer: 'Sam Writer', role: 'Content lead', decision: 'approve' }, at(0));
  log = await addApproval(log, TEXT, report, { stage: 'compliance', reviewer: 'Alex Check', role: 'Compliance officer', decision: 'approve' }, at(5));
  log = await addApproval(log, TEXT, report, { stage: 'legal', reviewer: 'Jo Counsel', role: 'Legal counsel', decision: 'approve', comments: 'Fine to publish.' }, at(9));
  return log;
}

describe('approval log', () => {
  it('chains each entry to the one before it', async () => {
    const log = await fullLog();
    expect(log[0]?.previousHash).toBe('0'.repeat(64));
    expect(log[1]?.previousHash).toBe(log[0]?.entryHash);
    expect(log[2]?.documentHash).toBe(await sha256(TEXT));
    const result = await verifyLog(log, TEXT);
    expect(result).toEqual({ intact: true, matchesLastApproval: true, problems: [] });
  });

  it('moves through marketing, compliance and legal in order', async () => {
    const hash = await sha256(TEXT);
    const log = await fullLog();
    expect(nextStage([], hash)).toBe('marketing');
    expect(nextStage(log.slice(0, 1), hash)).toBe('compliance');
    expect(nextStage(log.slice(0, 2), hash)).toBe('legal');
    expect(nextStage(log, hash)).toBe('done');
  });

  it('sends a rejected document back to marketing', async () => {
    let log = (await fullLog()).slice(0, 1);
    log = await addApproval(log, TEXT, report, { stage: 'compliance', reviewer: 'Alex Check', role: 'Compliance officer', decision: 'request-changes' }, at(3));
    expect(nextStage(log, await sha256(TEXT))).toBe('marketing');
  });

  it('starts a new version and a fresh sign-off when the text changes', async () => {
    const log = await fullLog();
    const edited = TEXT + '\nNew line.';
    const next = await addApproval(log, edited, report, { stage: 'marketing', reviewer: 'Sam Writer', role: 'Content lead', decision: 'approve' }, at(20));
    expect(next[3]?.documentVersion).toBe(2);
    expect(nextStage(next, await sha256(edited))).toBe('compliance');
  });

  it('shows a change to the document after approval', async () => {
    const result = await verifyLog(await fullLog(), TEXT.replace('today', 'tomorrow'));
    expect(result.intact).toBe(true);
    expect(result.matchesLastApproval).toBe(false);
    expect(result.problems).toContain('The document changed after its last approval.');
  });

  it('shows an edited or deleted log entry', async () => {
    const log = await fullLog();
    const edited = log.map((e, i) => (i === 1 ? { ...e, reviewer: 'Someone Else' } : e));
    expect((await verifyLog(edited)).problems).toContain('Entry 2 was changed after it was recorded.');
    const removed = [log[0]!, { ...log[2]!, index: 1 }];
    expect((await verifyLog(removed)).intact).toBe(false);
  });

  it('survives a round trip through JSON storage', async () => {
    const log = JSON.parse(JSON.stringify(await fullLog())) as ApprovalEntry[];
    expect((await verifyLog(log, TEXT)).intact).toBe(true);
  });

  it('treats Windows and Unix line endings as the same text', async () => {
    expect((await verifyLog(await fullLog(), TEXT.replace(/\n/g, '\r\n'))).matchesLastApproval).toBe(true);
  });

  it('requires a reviewer name and role', async () => {
    await expect(addApproval([], TEXT, report, { stage: 'marketing', reviewer: ' ', role: 'x', decision: 'approve' })).rejects.toThrow();
  });

  it('exports CSV that a spreadsheet cannot run as a formula', async () => {
    let log = await fullLog();
    log = await addApproval(log, TEXT, report, { stage: 'marketing', reviewer: '=HYPERLINK("x")', role: 'Writer, "senior"', decision: 'approve' }, at(30));
    const csv = logToCsv(log);
    expect(csv.split('\r\n')[0]).toMatch(/^Entry,Time \(UTC\),Stage,Reviewer/);
    expect(csv).toMatch(/\r\n1,\d{4}-\d\d-\d\d \d\d:\d\d:\d\d,Marketing,/);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('"Writer, ""senior"""');
  });

  it('exports a PDF', async () => {
    const log = await fullLog();
    const pdf = approvalLogPdf(log, await verifyLog(log, TEXT), 'Savings launch');
    const bytes = new Uint8Array(pdf.output('arraybuffer'));
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
  });

  it('never calls the text approved when a later reviewer asked for changes', async () => {
    let log = await addApproval([], TEXT, report, { stage: 'marketing', reviewer: 'Łukasz Wójcik', role: 'Head of Marketing', decision: 'approve' }, at(1));
    log = await addApproval(log, TEXT, report, { stage: 'compliance', reviewer: 'Ana Pérez', role: 'Compliance', decision: 'request-changes', comments: 'Needs the risk line.' }, at(2));
    const out = approvalLogPdf(log, await verifyLog(log, TEXT), 'Savings launch', TEXT, [{ title: 'Risk claim', severity: 'Must fix', source: 'COBS 4.2.1R', outcome: 'Still open.', words: 'Risk-free' }]).output();
    expect(out).toContain('Text under review');
    expect(out).toContain('then asked for changes at Compliance');
    expect(out).not.toContain('Approved text');
    // A Polish name prints as plain letters, not as [symbol].
    expect(out).toContain('Lukasz W');
    expect(out).not.toContain('[symbol]');
    expect(out).toContain('Words: "Risk-free"');
    expect(out).toContain('but Compliance then asked for changes');
  });

  it('keeps a Chinese name by drawing it, when the page can draw', async () => {
    const log = await addApproval([], TEXT, report, { stage: 'marketing', reviewer: '王伟 (Wang Wei)', role: '合规', decision: 'approve' }, at(1));
    // A 1x1 PNG stands in for the browser's drawing of the line.
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    const drawn: string[] = [];
    const out = approvalLogPdf(log, await verifyLog(log, TEXT), 'Launch', TEXT, [], (t) => (drawn.push(t), [{ data: png, w: 40, h: 12 }])).output();
    expect(drawn.some((t) => t.startsWith('王伟 (Wang Wei)'))).toBe(true);
    expect(out).not.toContain('[symbol]');
    expect(out).toContain('printed as pictures of the text');
    expect(out).toContain('/Subtype /Image');
  });
});
