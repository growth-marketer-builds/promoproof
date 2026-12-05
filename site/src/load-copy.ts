// Loading copy: samples, files, pasting and editing.
import { detectProducts, splitLines } from '../../src/core/index.js';
import { type CheckSettings } from '../../src/core/types.js';
import { SAMPLES } from './samples.js';
import { parseFile, ReadError } from './parse.js';
import { h, $, typePhrase, norm } from './ui.js';
import { DEFAULT_SETTINGS, state, PRODUCT_NONE } from './state.js';
import { renderCoverageWarn, renderLongNotes, runCheck, withAi, report, fixed, guessType, keyOf, rewriteEnds, rewriteStarts, setAi, setReport } from './checking.js';
import { goTo, renderStepper } from './steps.js';
import { rerun } from './results-view.js';
import { openHandoff } from './signoff.js';
import { nav } from './nav.js';

// ---------- Loading copy ----------

export function toStep2() {
  // Too little copy to check is said up front, rather than letting it through to an empty result.
  // Words, or for scripts written without spaces (Chinese, Japanese, Thai), characters.
  const spaced = state.text.trim().split(/\s+/).filter(Boolean).length;
  const words = Math.max(spaced, Math.floor((state.text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu) ?? []).length / 2));
  if (!SAMPLES.some((s) => s.id === state.docId) && words < 2) {
    const status = $('file-status');
    status.textContent = words ? 'That is very short. Paste the full copy so nothing is missed.' : 'Paste your copy first, or upload a file.';
    status.classList.add('error');
    $('editor').setAttribute('aria-invalid', 'true');
    $('editor').setAttribute('aria-describedby', 'editor-hint file-status');
    $('editor').focus();
    return;
  }
  $('file-status').classList.remove('error');
  $('editor').removeAttribute('aria-invalid');
  $('editor').setAttribute('aria-describedby', 'editor-hint');
  state.typeNeeded = false;
  if (state.text.trim() && !state.typeTouched && !SAMPLES.some((s) => s.id === state.docId)) {
    const guess = guessType(state.text);
    const hint = $('type-hint');
    hint.textContent = '';
    state.typeNeeded = !guess;
    if (guess) {
      state.settings.contentType = guess;
      nav.syncSettingsForm();
      hint.textContent = `Guessed from your copy: ${typePhrase(guess)}. Change it if that is wrong.`;
    } else {
      document.querySelectorAll<HTMLInputElement>('input[name="type"]').forEach((i) => (i.checked = false));
      hint.textContent = 'Pick the closest match. The rules change with the kind of copy.';
    }
  }
  // What the copy promotes is read from its words, so the first answer is already filled in.
  if (!state.productsTouched) {
    state.settings.products = detectProducts(state.text);
    nav.syncSettingsForm();
    $('product-hint').textContent = state.settings.products.length ? 'Picked from your words. Change it if that is wrong.' : PRODUCT_NONE;
  }
  if (!SAMPLES.some((s) => s.id === state.docId)) nav.guessCountries();
  renderCoverageWarn();
  goTo(2);
}

export function setText(text: string) {
  state.text = text;
  state.dismissed = {};
  state.rewrites = {};
  state.added = {};
  for (const k of Object.keys(rewriteEnds)) delete rewriteEnds[k];
  for (const k of Object.keys(rewriteStarts)) delete rewriteStarts[k];
  state.open = undefined;
  state.reached = Math.min(state.reached, 2);
  renderStepper();
}

export function setDocument(id: string, title: string, text: string, hasImages: boolean, settings?: CheckSettings) {
  // A file opened after an example starts from the usual settings, not the example's.
  if (!settings && SAMPLES.some((x) => x.id === state.docId)) settings = DEFAULT_SETTINGS;
  state.docId = id;
  state.title = title;
  state.hasImages = hasImages;
  state.productsTouched = false;
  state.countriesTouched = false;
  if (settings) state.settings = { ...settings, countries: [...settings.countries], excludedCountries: [...settings.excludedCountries], channels: [...settings.channels] };
  setText(text);
  $<HTMLTextAreaElement>('editor').value = text;
  $('clear-copy').hidden = !text;
  fitEditor();
  nav.syncSettingsForm();
  renderLongNotes();
}

// The paste box grows with its text, up to the cap set in the styles, then scrolls.
export function fitEditor() {
  const area = $<HTMLTextAreaElement>('editor');
  area.style.height = 'auto';
  if (area.value) area.style.height = `${area.scrollHeight + 4}px`;
}

// An example already knows who it is for, so it goes straight to the results.
export function loadSample(id: string) {
  const s = SAMPLES.find((x) => x.id === id);
  if (!s) return;
  if (state.editing) toggleEdit();
  setDocument(s.id, s.label, s.text, false, s.settings);
  state.reached = 3;
  goTo(3);
}

export async function readFile(file: File) {
  const status = $('file-status');
  status.classList.remove('error');
  status.textContent = `Reading ${file.name} on your device...`;
  try {
    if (/\.json$/i.test(file.name)) {
      if (openHandoff(await file.text())) {
        status.textContent = `Opened ${file.name}, the copy and its sign-off record.`;
        return;
      }
      throw new ReadError('That is not a FairPromo sign-off file. Ask the person who sent it to save it again from the Sign-off step.');
    }
    const parsed = await parseFile(file);
    if (!parsed.text.trim()) throw new ReadError('No text was found in that file. If it is a scanned PDF, its text is a picture FairPromo cannot read. Paste the text instead.');
    state.typeTouched = false;
    setDocument(`file:${file.name}`, file.name, parsed.text, parsed.hasImages);
    status.textContent = `Read ${file.name}. Nothing was uploaded. The text is in the box above. Select Next when it looks right.`;
  } catch (e: unknown) {
    // Only FairPromo's own words reach the page. A library's error, such as a broken PDF, gets a plain message.
    status.textContent = e instanceof ReadError ? e.message : "We couldn't read that file. Try another file or paste the text.";
    status.classList.add('error');
  }
}

// Clearing takes the copy, its fixes and its answers out of this tab. Sign-off records stay until deleted on step 4.
export function clearCopy(statusId: string) {
  if (state.editing) {
    state.editing = false;
    $('editor2').hidden = true;
    $('doc').hidden = false;
    $('doc-hint').hidden = false;
    $('edit').replaceChildren('Edit', h('span', { class: 'visually-hidden' }, ' your copy'));
  }
  setAi(null);
  state.typeTouched = false;
  state.typeNeeded = false;
  setDocument('custom', 'Your copy', '', false, SAMPLES.some((x) => x.id === state.docId) ? DEFAULT_SETTINGS : undefined);
  state.reached = 1;
  try {
    sessionStorage.removeItem('fairpromo:work');
  } catch {
    // Storage can be blocked. Nothing was kept, so there is nothing to clear.
  }
  $('file-status').textContent = '';
  $('file-status').classList.remove('error');
  $('type-hint').textContent = '';
  $('country-hint').textContent = '';
  history.replaceState({ step: 1 }, '');
  goTo(1, false, false);
  $(statusId).textContent = 'Cleared. Your copy is no longer kept in this browser tab.';
  $('editor').focus();
}

// Editing starts from the copy with your fixes in it, so nothing you did is lost.
let editStart = '';
export function toggleEdit() {
  const area = $<HTMLTextAreaElement>('editor2');
  state.editing = !state.editing;
  area.hidden = !state.editing;
  $('doc').hidden = state.editing;
  $('doc-hint').hidden = state.editing;
  // The hidden words tell a screen reader user what the button edits; sighted users see the panel heading.
  $('edit').replaceChildren(state.editing ? 'Done editing' : 'Edit', h('span', { class: 'visually-hidden' }, ' your copy'));
  if (state.editing) {
    editStart = fixed.text;
    area.value = editStart;
    area.rows = Math.min(24, Math.max(8, splitLines(editStart).length + 2));
    area.focus();
  } else {
    // Items you marked "not a problem" stay marked, with your reason, when the same rule still
    // fires on the same words after the edit. Line numbers move when you edit, words do not.
    const kept = report.findings
      .filter((f) => keyOf(f) in state.dismissed)
      .map((f) => ({ ruleId: f.ruleId, words: norm(f.match), reason: state.dismissed[keyOf(f)]! }));
    if (area.value !== editStart) {
      setText(area.value);
      $<HTMLTextAreaElement>('editor').value = area.value;
      state.reached = 3;
    }
    setReport(withAi(runCheck(state.text)));
    for (const f of report.findings) {
      const k = kept.find((d) => d.ruleId === f.ruleId && d.words === norm(f.match));
      if (k && !(keyOf(f) in state.dismissed)) state.dismissed[keyOf(f)] = k.reason;
    }
    rerun();
    $('edit').focus();
  }
}

// Lower modules call these through nav, so they never import this module back.
nav.setDocument = setDocument;
nav.fitEditor = fitEditor;
nav.loadSample = loadSample;
