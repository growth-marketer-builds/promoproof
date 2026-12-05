// The three steps and the stepper at the top of the page.
import { h, $, HOME_TITLE, STEPS } from './ui.js';
import { state } from './state.js';
import { renderCoverageWarn, LONG_COPY, tooLong, TOO_LONG } from './checking.js';
import { fitShow } from './showcase.js';
import { rerun } from './results-view.js';
import { keepWork } from './signoff.js';
import { nav } from './nav.js';

// ---------- Steps ----------

let checkingLong = false;
export function goTo(step: number, focus = true, push = true) {
  if (step < 3) $('handoff-note').hidden = true;
  if (step > 1 && !state.text.trim()) {
    step = 1;
    $('file-status').textContent = 'Paste some copy first, or pick an example.';
    $('editor').focus();
    focus = false;
  }
  if (step > 1 && tooLong()) {
    step = 1;
    $('file-status').textContent = TOO_LONG;
    $('file-status').classList.add('error');
    $('editor').focus();
    focus = false;
  }
  // A long piece takes a moment to check, so the page says it is working before it starts.
  if (step >= 3 && state.text.length > LONG_COPY && !checkingLong) {
    checkingLong = true;
    $('check-status').textContent = `Checking a long piece of ${state.text.length.toLocaleString('en-GB')} characters. This can take a few seconds.`;
    $('to-3').setAttribute('aria-busy', 'true');
    $<HTMLButtonElement>('to-3').disabled = true;
    setTimeout(() => {
      try {
        goTo(step, focus, push);
      } finally {
        checkingLong = false;
        $('check-status').textContent = '';
        $('to-3').removeAttribute('aria-busy');
        $<HTMLButtonElement>('to-3').disabled = false;
      }
    }, 30);
    return;
  }
  if (step >= 3) rerun();
  // The browser's own Back button moves between steps instead of leaving the page.
  if (push && history.state?.step !== step) history.pushState({ step }, '');
  state.step = step;
  state.reached = Math.max(state.reached, step);
  keepWork();
  document.querySelectorAll<HTMLElement>('section.step').forEach((s) => (s.hidden = Number(s.dataset.step) !== step));
  if (step === 1) {
    nav.fitEditor();
    fitShow();
  }
  if (step === 2) renderCoverageWarn();
  // A screen reader reads the page title on each change, so it names the step the visitor is on.
  document.title = step === 1 ? HOME_TITLE : `${STEPS[step - 1]![1]}, step ${step} of 4: FairPromo`;
  renderStepper();
  if (focus) {
    window.scrollTo({ top: 0 });
    $(`s${step}-h`).focus();
  }
}

export function renderStepper() {
  // A first-time visitor sees the pitch, not an app halfway through. The steps appear once they start.
  document.querySelector<HTMLElement>('.steps')!.hidden = state.step === 1 && state.reached <= 1;
  $('stepper').replaceChildren(
    ...STEPS.map(([short, long], i) => {
      const n = i + 1;
      const current = n === state.step;
      const reachable = n <= state.reached || (n <= 3 && state.text.trim() !== '' && n <= state.reached + 1);
      return h(
        'li',
        { class: n < state.step || (n <= state.reached && !current) ? 'done' : '' },
        h(
          'button',
          { type: 'button', 'aria-current': current ? 'step' : false, disabled: !reachable, onclick: () => goTo(n) },
          h('span', { class: 'num', 'aria-hidden': 'true' }, String(n)),
          h('span', { class: 'visually-hidden' }, `Step ${n}: `),
          h('span', { class: 'label-long' }, current ? long : short),
        ),
      );
    }),
  );
}

// Lower modules call these through nav, so they never import this module back.
nav.goTo = goTo;
