// FairPromo's demo page: start-up and the optional AI second read. Each step of the page lives in its own
// module in this folder (ui, state, checking, steps, showcase, setup, load-copy, results-view, checklist,
// rewrites, exports, room-view and signoff).
import { PACKS } from '../../src/core/index.js';
import { SECOND_READ_PROVIDERS, TOOK_TOO_LONG, secondRead, type SecondReadProvider } from '../../src/core/second-read.js';
import { h, $ } from './ui.js';
import { state } from './state.js';
import { runCheck, plural, setAi } from './checking.js';
import { goTo } from './steps.js';
import { setupStatic, syncSettingsForm } from './setup.js';
import { rerun } from './results-view.js';
import { restoreWork } from './signoff.js';
// The checklist and the room fill in their nav calls when they load. Nothing imports them back, so load them here.
import './checklist.js';
import './room-view.js';
// ---------- Start ----------

setupStatic();
syncSettingsForm();
window.addEventListener('popstate', (e) => {
  const step = Number((e.state as { step?: number } | null)?.step) || 1;
  goTo(Math.min(step, state.reached), true, false);
});
if (!restoreWork()) {
  history.replaceState({ step: 1 }, '');
  goTo(1, false, false);
}
// A shared link to the rule list opens it.
if (location.hash === '#all-rules') {
  $<HTMLDetailsElement>('all-rules').open = true;
  $('all-rules').scrollIntoView();
}

// The optional AI second read panel. Off unless the user runs it. The key is kept only in this page's
// memory for this visit and goes only to the company that issued it.
function setupSecondRead() {
  const sel = $('ai-provider') as HTMLSelectElement;
  const model = $('ai-model') as HTMLInputElement;
  const key = $('ai-key') as HTMLInputElement;
  const hint = $('ai-key-hint');
  const status = $('ai-status');
  const run = $('ai-run') as HTMLButtonElement;
  sel.replaceChildren(...SECOND_READ_PROVIDERS.map((p) => h('option', { value: p.id }, p.label)));
  const pick = () => {
    const p = SECOND_READ_PROVIDERS.find((x) => x.id === sel.value)!;
    model.value = p.model;
    hint.textContent = p.keyHint;
  };
  sel.addEventListener('change', pick);
  pick();
  run.addEventListener('click', async () => {
    if (!key.value.trim()) {
      status.textContent = 'Paste your key first.';
      key.focus();
      return;
    }
    run.disabled = true;
    status.textContent = 'Reading your copy. This can take a minute or two.';
    const provider = sel.value as SecondReadProvider['id'];
    try {
      const base = runCheck(state.text);
      const found = await secondRead(provider, key.value, model.value, state.text, base, PACKS);
      setAi({ docId: state.docId, findings: found, provider });
      rerun();
      status.textContent = found.length
        ? `The AI found ${plural(found.length, 'more thing', 'more things')} to check. ${found.length === 1 ? 'It is' : 'They are'} in the list, marked AI read.`
        : 'The AI found nothing more than the rules did.';
    } catch (e) {
      const msg = (e as Error).message;
      // Plain words for the usual failures, the raw detail only when it is something else.
      status.textContent = msg === TOOK_TOO_LONG
        ? 'The AI second read took too long, so it was stopped after two minutes. Your rule results are still here. Try again, or try a shorter piece of copy.'
        : /\b404\b|not[_\s-]?found|does not exist|unknown model/i.test(msg)
        ? `The AI second read did not run: ${SECOND_READ_PROVIDERS.find((p) => p.id === provider)?.label ?? 'that company'} did not recognise the model name "${model.value.trim()}". Check the Model box.`
        : /\b401\b|\b403\b|api[- _]?key|authentication|unauthori[sz]ed|permission/i.test(msg)
        ? 'The AI second read did not run: the key was not accepted. Check that you copied the whole key, and that it belongs to the company picked above.'
        : /\b429\b|rate|quota|credit|billing/i.test(msg)
          ? 'The AI second read did not run: that key has hit its usage limit or has no credit left. Try again later or use another key.'
          : /failed to fetch|network|load failed|connection|timed?\s?out/i.test(msg)
            ? 'The AI second read did not run: the connection failed. Check you are online and try again.'
            : /\b5\d\d\b|server error|overloaded|unavailable/i.test(msg)
              ? 'The AI second read did not run: the AI company\'s service had a problem. Try again in a few minutes.'
              : /could not be read/i.test(msg)
                ? 'The AI second read did not finish: its reply could not be read. Try again.'
                : `The AI second read did not run: ${msg}`;
    } finally {
      run.disabled = false;
    }
  });
}
setupSecondRead();
