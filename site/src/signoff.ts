// Sign-off, the approval log, work kept while the tab is open, and handing the work on.
import { check } from '../../src/core/index.js';
import { type CheckSettings, type Finding } from '../../src/core/types.js';
import { addApproval, formatWhen, nextStage, normalise, sha256, STAGES, verifyLog, type ApprovalEntry, type Decision, type Stage } from '../../src/core/approval.js';
import { type TextImage } from '../../src/export/approval-pdf.js';
import { h, $, icon, ICONS, SEV, save, download, STAGE_TEXT, LOGGED } from './ui.js';
import { DEFAULT_SETTINGS, state } from './state.js';
import { UsFirm, usFirm, notFullyChecked, gapSentence, ai, report, Fixed, fixed, isFixed, raisedByFixes, keyOf, rewriteEnds, plural, openFindings, cardCounts, signoffReport, setAi, setUsFirm } from './checking.js';
import { goTo } from './steps.js';
import { readChecked } from './setup.js';
import { setDocument } from './load-copy.js';
import { approved } from './results-view.js';
import { item } from './checklist.js';
import { docTitle, fileBase } from './exports.js';
import { renderRoom } from './room-view.js';

/** The sign-off record for the copy open now. */
export const log = () => state.logs[state.docId] ?? [];

export async function renderSignoff() {
  renderRoom();
  const entries = log();
  const hash = await sha256(normalise(fixed.text));
  const next = nextStage(entries, hash);
  const cleared = next === 'done';

  const stages: HTMLElement[] = STAGES.map((s) => {
    const done = cleared || STAGES.indexOf(s) < STAGES.indexOf(next as Stage);
    const current = next === s;
    return h(
      'li',
      { class: done ? 'done' : current ? 'current' : '', 'aria-current': current ? 'step' : false },
      done ? icon(ICONS.check) : h('span', { class: 'q-num', 'aria-hidden': 'true' }, String(STAGES.indexOf(s) + 1)),
      `${STAGE_TEXT[s]}${done ? ' approved' : current ? ': up next' : ''}`,
    );
  });
  if (cleared) stages.push(h('li', { class: 'cleared' }, icon(ICONS.check), 'Signed off by all three reviewers'));
  $('stages').replaceChildren(...stages);

  // Sign-off is never blocked, but open must-fix items are said out loud before anyone approves.
  const openMust = cardCounts(openFindings()).high;
  const openNote = $('open-note');
  const items = `${openMust} must-fix ${openMust === 1 ? 'item' : 'items'}`;
  openNote.hidden = openMust === 0;
  openNote.textContent = cleared
    ? `Signed off with ${items} still open in FairPromo. The reasons each reviewer gave are in the record.`
    : `${items[0]!.toUpperCase()}${items.slice(1)} ${openMust === 1 ? 'is' : 'are'} still open in FairPromo. To approve anyway, give your reason in Comments. It goes into the record.`;

  $('coverage-note-4').hidden = !notFullyChecked();
  $('coverage-note-4').replaceChildren(...(notFullyChecked() ? [h('strong', {}, 'Not fully checked. '), `${gapSentence()} Approving here does not cover the rules FairPromo does not have.`] : []));

  document.querySelector('label[for="comments"]')!.textContent = openMust > 0 && !cleared
    ? 'Comments (needed if you approve with must-fix items open)'
    : 'Comments (optional)';

  const form = $<HTMLFormElement>('signoff');
  form.hidden = cleared;
  if (!cleared) {
    // When someone asks for changes, say plainly where it goes next and why.
    const last = entries[entries.length - 1];
    const sentBack = last && last.decision !== 'approve' && last.documentHash === hash;
    $('next-stage').textContent = sentBack
      ? `${STAGE_TEXT[last.stage]} ${last.decision === 'reject' ? 'rejected this version' : 'asked for changes'}. Make the changes, then ${STAGE_TEXT[next].toLowerCase()} signs off again.`
      : `${STAGE_TEXT[next]}: record your decision`;
  }

  const result = await verifyLog(entries, fixed.text);
  const lastApproval = [...entries].reverse().find((e) => e.decision === 'approve');
  const changed = !!lastApproval && !result.matchesLastApproval;
  const changedText = changed
    ? `This copy has changed since ${STAGE_TEXT[lastApproval.stage].toLowerCase()} approved it on ${formatWhen(lastApproval.timestamp)}. It needs sign-off again.`
    : '';
  for (const id of ['changed-note', 'changed-note-4']) {
    $(id).hidden = !changed;
    $(id).textContent = changedText;
  }

  const status = $('log-status');
  status.replaceChildren();
  if (entries.length) {
    status.append(
      result.intact
        ? h('span', { class: 'ok' }, 'Record checked: nothing has changed since each decision was saved.')
        : h('span', { class: 'bad' }, `Record problem: ${result.problems.filter((p) => p.startsWith('Entry')).join(' ')}`),
    );
  } else status.textContent = 'No decisions yet. The first one will show here.';

  $('log').replaceChildren(
    ...entries.map((e) =>
      h(
        'li',
        {},
        h('strong', {}, `${STAGE_TEXT[e.stage]}: ${LOGGED[e.decision] ?? e.decision}`),
        ` by ${e.reviewer}, ${e.role}, ${formatWhen(e.timestamp)}. Version ${e.documentVersion}. Open findings at the time: ${e.findings.high} must fix, ${e.findings.medium} should fix, ${e.findings.low} to check${e.findings.dismissed ? `, and ${e.findings.dismissed} dismissed by the writer` : ''}.`,
        e.comments ? h('div', {}, `Comments: ${e.comments}`) : null,
        h('div', { class: 'fingerprint' }, `Text fingerprint ${e.documentHash.slice(0, 16)}... Entry fingerprint ${e.entryHash.slice(0, 16)}...`),
      ),
    ),
  );
  for (const id of ['export-pdf', 'export-csv', 'clear-log']) $<HTMLButtonElement>(id).disabled = entries.length === 0;
}

export async function onSignoff(e: Event) {
  e.preventDefault();
  const err = $('signoff-error');
  err.textContent = '';
  // Errors scroll into view, so a message under the fold is never missed.
  const say = (m: string) => {
    // A new error replaces the last "decision saved" note, so the two never sit side by side.
    $('log-status').querySelector(':scope > strong')?.remove();
    err.textContent = m;
    err.scrollIntoView({ block: 'nearest' });
  };
  const val = (id: string) => $<HTMLInputElement>(id).value.trim();
  const missing = (['reviewer', 'role'] as const).find((id) => !val(id));
  for (const id of ['reviewer', 'role']) {
    $(id).removeAttribute('aria-invalid');
    $(id).removeAttribute('aria-describedby');
  }
  if (missing) {
    say(missing === 'reviewer' ? 'Add your name.' : 'Add your role.');
    // The field is marked as wrong and linked to the message, so a screen reader reads both together.
    $(missing).setAttribute('aria-invalid', 'true');
    $(missing).setAttribute('aria-describedby', 'signoff-error');
    $(missing).focus();
    return;
  }
  const hash = await sha256(normalise(fixed.text));
  const next = nextStage(log(), hash);
  if (next === 'done') return;
  const decision = readChecked('decision')[0] as Decision | undefined;
  if (!decision) {
    say('Choose your decision: approve, ask for changes or reject.');
    document.querySelector<HTMLInputElement>('input[name="decision"]')?.focus();
    return;
  }
  const last = log()[log().length - 1];
  if (decision === 'approve' && last && last.decision !== 'approve' && last.documentHash === hash) {
    say(`${STAGE_TEXT[last.stage]} sent this version back, and it has not changed since. Make the changes first, then approve the new version.`);
    return;
  }
  const sameName = log().find((x) => x.decision === 'approve' && x.documentHash === hash && x.reviewer.trim().toLowerCase() === val('reviewer').toLowerCase());
  if (decision === 'approve' && sameName) {
    say(`${sameName.reviewer} already approved this version for ${STAGE_TEXT[sameName.stage].toLowerCase()}. Each stage needs a different person.`);
    $('reviewer').focus();
    return;
  }
  const openMust = cardCounts(openFindings()).high;
  if (decision === 'approve' && openMust > 0 && val('comments').split(/\s+/).filter(Boolean).length < 5) {
    say(`${openMust} must-fix ${openMust === 1 ? 'item is' : 'items are'} still open. To approve anyway, explain why in Comments, in a full sentence of at least five words.`);
    $('comments').focus();
    return;
  }
  try {
    state.logs[state.docId] = await addApproval(log(), fixed.text, signoffReport(), {
      stage: next,
      reviewer: val('reviewer'),
      role: val('role'),
      decision,
      comments: val('comments') || undefined,
      firstUse: val('first-use') || undefined,
      lastUse: val('last-use') || undefined,
    });
    save('logs', state.logs);
    for (const id of ['reviewer', 'role', 'comments']) $<HTMLInputElement>(id).value = '';
    // The next reviewer starts with a clean choice, never the last person's decision.
    document.querySelectorAll<HTMLInputElement>('input[name="decision"]').forEach((i) => (i.checked = false));
    await renderSignoff();
    const status = $('log-status');
    status.prepend(h('strong', {}, `${STAGE_TEXT[next]} decision saved. `));
    $('log-h').focus();
  } catch (x) {
    say((x as Error).message);
  }
}

/**
 * Draws a line the PDF font cannot show (for example a reviewer named 王伟) as a picture, using the fonts on
 * this device, so the record keeps every name as it was typed. Text wraps at spaces, or between characters
 * in scripts written without them.
 */
function drawText(text: string, sizePt: number, bold: boolean, maxWidthPt: number): TextImage[] | null {
  const scale = 4;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const font = `${bold ? '700 ' : ''}${sizePt * scale}px Helvetica, Arial, "Noto Sans", "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.font = font;
  const max = maxWidthPt * scale;
  const lines: string[] = [];
  let cur = '';
  for (const token of text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]|\S+\s*|\s+/gu) ?? []) {
    if (cur && ctx.measureText(cur + token).width > max) {
      lines.push(cur.trimEnd());
      cur = token.trimStart();
    } else cur += token;
  }
  if (cur.trim()) lines.push(cur.trimEnd());
  return lines.map((line) => {
    canvas.width = Math.max(1, Math.ceil(ctx.measureText(line).width) + 2);
    canvas.height = Math.ceil(sizePt * 1.3 * scale);
    ctx.font = font;
    ctx.fillStyle = '#000000';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(line, 0, sizePt * scale);
    return { data: canvas.toDataURL('image/png'), w: canvas.width / scale, h: canvas.height / scale };
  });
}

export async function exportPdf() {
  const { approvalLogPdf } = await import('../../src/export/approval-pdf.js');
  // Every problem found in the first check, plus any an edit raised, each with what happened to it.
  const outcome = (f: Finding) =>
    keyOf(f) in state.dismissed ? `Marked not an issue. Reason: ${state.dismissed[keyOf(f)]}.` : isFixed(f) ? 'Fixed in this draft.' : 'Still open.';
  const row = (f: Finding, out: string) => ({ title: f.title, severity: SEV[f.severity].word, source: f.source.citation, outcome: out, words: f.line >= 0 && !f.missing && !f.insert ? f.match.trim() : undefined });
  const changes = [...report.findings.map((f) => row(f, outcome(f))), ...raisedByFixes().map((f) => row(f, 'Still open. Raised by an edit.'))];
  const pdf = approvalLogPdf(log(), await verifyLog(log(), fixed.text), docTitle(), fixed.text, changes, drawText);
  download(`${fileBase()}.signoff-record.pdf`, pdf.output('arraybuffer'), 'application/pdf');
}

let clearArmed = false;
export function clearLog() {
  const btn = $('clear-log');
  if (!clearArmed) {
    clearArmed = true;
    btn.textContent = 'Select again to delete it for good';
    setTimeout(() => {
      clearArmed = false;
      btn.textContent = 'Delete this record';
    }, 5000);
    return;
  }
  clearArmed = false;
  btn.textContent = 'Delete this record';
  delete state.logs[state.docId];
  save('logs', state.logs);
  void renderSignoff();
}

// ---------- Work kept while the tab is open ----------

// The copy and every decision on it are kept for this tab only, so a reload or the Back button never loses
// them, and nothing is left behind on a shared computer once the tab is closed.
interface Work {
  docId: string;
  title: string;
  text: string;
  hasImages: boolean;
  settings: CheckSettings;
  typeTouched: boolean;
  productsTouched?: boolean;
  countriesTouched?: boolean;
  dismissed: Record<string, string>;
  rewrites: Record<string, string>;
  rewriteEnds: Record<string, number>;
  added: Record<string, true>;
  step: number;
  reached: number;
}
let restoring = false;
export function work(): Work {
  const { docId, title, text, hasImages, settings, typeTouched, productsTouched, countriesTouched, dismissed, rewrites, added, step, reached } = state;
  return { docId, title, text, hasImages, settings, typeTouched, productsTouched, countriesTouched, dismissed, rewrites, rewriteEnds: { ...rewriteEnds }, added, step, reached };
}
export function keepWork() {
  if (restoring) return;
  try {
    // The AI second read's findings are kept with the copy for this tab, so a reload does not lose
    // what the user paid for. They are left out of the sign-off file, which holds only work().
    const aiNow = ai && ai.docId === state.docId ? { ai } : {};
    sessionStorage.setItem('fairpromo:work', JSON.stringify({ ...work(), ...aiNow }));
  } catch {
    // Private windows can block storage. The page still works; it just forgets on reload.
  }
}
/** Puts saved work back: the copy, the answers and every fix, skip and added warning. */
function applyWork(w: Partial<Work>): boolean {
  if (typeof w.text !== 'string' || !w.text.trim()) return false;
  restoring = true;
  setDocument(String(w.docId ?? 'custom'), String(w.title ?? 'Your copy'), w.text, !!w.hasImages, w.settings && Array.isArray(w.settings.countries) ? { ...DEFAULT_SETTINGS, ...w.settings } : undefined);
  state.typeTouched = !!w.typeTouched;
  state.productsTouched = !!w.productsTouched;
  state.countriesTouched = !!w.countriesTouched;
  state.dismissed = { ...(w.dismissed ?? {}) };
  state.rewrites = { ...(w.rewrites ?? {}) };
  state.added = { ...(w.added ?? {}) };
  Object.assign(rewriteEnds, w.rewriteEnds ?? {});
  state.reached = Math.max(1, Math.min(4, Number(w.reached) || 1));
  restoring = false;
  return true;
}
export function restoreWork(): boolean {
  try {
    const raw = sessionStorage.getItem('fairpromo:work');
    const w = raw ? (JSON.parse(raw) as Partial<Work> & { ai?: typeof ai }) : null;
    if (!w || !applyWork(w)) return false;
    if (w.ai && w.ai.docId === state.docId && Array.isArray(w.ai.findings) && w.ai.findings.length) {
      setAi({ docId: w.ai.docId, findings: w.ai.findings, provider: String(w.ai.provider ?? '') });
      const n = w.ai.findings.length;
      $('ai-status').textContent = `Kept from before the page reloaded: the AI second read found ${plural(n, 'more thing', 'more things')} to check, marked AI read. Run it again after you change the copy.`;
    }
    goTo(Math.max(1, Math.min(state.reached, Number(w.step) || 1)), false, false);
    // Rebuild the step history, so Back after a reload goes to the step before, not off the site.
    history.replaceState({ step: 1 }, '');
    for (let s = 2; s <= state.step; s++) history.pushState({ step: s }, '');
    return true;
  } catch {
    return false;
  }
}

// ---------- Passing the sign-off on ----------

// One file holds the copy, every decision on it and the sign-off record, so the next reviewer opens it
// on their own computer and carries on. The record's fingerprints show if the words changed on the way.
export function exportHandoff() {
  // Pasted copy gets a name of its own, so its record never mixes with other pasted copy on the next computer.
  if (state.docId === 'custom') {
    const id = `copy:${Date.now().toString(36)}`;
    if (state.logs.custom) state.logs[id] = state.logs.custom;
    delete state.logs.custom;
    state.docId = id;
    save('logs', state.logs);
  }
  const file = { fairpromo: 1, saved: new Date().toISOString(), usFirm, work: work(), log: log() };
  download(`${fileBase()}.signoff-record.json`, JSON.stringify(file, null, 2), 'application/json');
  const next = log().length ? 'Send it to the next reviewer. They open it in FairPromo, by uploading it or dropping it on the first page.' : 'Send it to the first reviewer. They open it in FairPromo, by uploading it or dropping it on the first page.';
  $('handoff-status').textContent = `Saved ${fileBase()}.signoff-record.json. ${next}`;
}

export function openHandoff(raw: string): boolean {
  try {
    const data = JSON.parse(raw) as { fairpromo?: number; promoproof?: number; usFirm?: UsFirm; work?: Partial<Work>; log?: ApprovalEntry[] };
    // Sign-off files saved before the rename carry the earlier name as their marker.
    if ((data.fairpromo ?? data.promoproof) !== 1 || !data.work || !applyWork(data.work)) return false;
    if (data.usFirm === 'adviser' || data.usFirm === 'broker' || data.usFirm === 'both') {
      setUsFirm(data.usFirm);
      document.querySelectorAll<HTMLInputElement>('input[name="us-firm"]').forEach((i) => (i.checked = i.value === usFirm));
    }
    const entries = Array.isArray(data.log) ? data.log : [];
    // The longer record wins, so opening an older copy never wipes decisions made since.
    if (entries.length >= log().length) {
      state.logs[state.docId] = entries;
      save('logs', state.logs);
    }
    // A reviewer sees the copy and what is still open before the sign-off form, not the form on its own.
    state.reached = 4;
    goTo(3);
    const last = entries[entries.length - 1];
    const note = $('handoff-note');
    note.textContent = last
      ? `Opened a sign-off file. ${entries.length === 1 ? 'One decision' : `${entries.length} decisions`} so far, the last by ${last.reviewer} (${last.role}). Read the copy and anything still open below, then press Next: sign-off to add yours.`
      : 'Opened a sign-off file. Nobody has signed off yet. Read the copy and anything still open below, then press Next: sign-off.';
    note.hidden = false;
    $('handoff-status').textContent = entries.length
      ? `Opened the sign-off file with ${entries.length} earlier ${entries.length === 1 ? 'decision' : 'decisions'}. Add yours above.`
      : 'Opened the sign-off file. Nobody has signed off yet.';
    return true;
  } catch {
    return false;
  }
}
