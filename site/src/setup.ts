// Wiring the page: buttons, the settings form and the markets.
import { COUNTRY_PACKS, countryLabel, DISCLAIMER, guessMarkets, longDate, PACKS, packsForCountries } from '../../src/core/index.js';
import { CONTENT_TYPES, PRODUCTS, type Channel, type Product } from '../../src/core/types.js';
import { LOG_LIMITS, logToCsv } from '../../src/core/approval.js';
import { SAMPLES } from './samples.js';
import { ACCEPT, looksLikeHtml, parseHtml } from './parse.js';
import { h, $, icon, SEV, sevIcon, store, save, download, TYPE_LABEL, TYPE_ICON, AUDIENCES, CHANNELS, REGIONS, EXCLUDABLE, DECISIONS, MAIN_EXAMPLES, listAnd, readChecked } from './ui.js';
import { DEFAULT_SETTINGS, state, PRODUCT_CHOICE } from './state.js';
import { readProducts, UsFirm, PACKS_NOTE, usFirm, renderCoverageWarn, renderLongNotes, report, fixed, keyOf, effectiveReport, dismissedCount, amendsText, setUsFirm, revisions } from './checking.js';
import { goTo } from './steps.js';
import { exampleTile, fitShow, setupShow } from './showcase.js';
import { toStep2, setText, fitEditor, readFile, clearCopy, toggleEdit } from './load-copy.js';
import { rulesRun } from './results-view.js';
import { copyText } from './rewrites.js';
import { fileBase, exportDocx } from './exports.js';
import { onSignoff, exportPdf, clearLog, keepWork, exportHandoff, log } from './signoff.js';
import { nav } from './nav.js';

export function setupStatic() {
  $('disclaimer').textContent = DISCLAIMER;
  // Every rule, its severity and its official source, so anyone can see what is and is not checked.
  const total = PACKS.reduce((n, p) => n + p.rules.length, 0);
  $('all-rules').replaceChildren(
    h('summary', {}, `Every rule FairPromo checks (${total}), with its source`),
    ...PACKS.map((p) =>
      h(
        'section',
        {},
        h('h2', {}, p.name),
        h('p', { class: 'hint' }, p.description),
        h(
          'ul',
          { class: 'rule-list' },
          ...p.rules.map((r) =>
            h(
              'li',
              {},
              sevIcon(r.severity, 'icon'),
              h('span', {}, h('strong', {}, r.title), `. ${SEV[r.severity].word}. `, h('a', { href: r.source.url, target: '_blank', rel: 'noopener noreferrer' }, r.source.citation), `, checked ${longDate(r.source.checked)}.`),
            ),
          ),
        ),
      ),
    ),
  );
  $<HTMLInputElement>('file').accept = `${ACCEPT},.json`;
  $('log-limits').textContent = LOG_LIMITS;

  $('rule-total').textContent = String(total);
  $('covers-total').textContent = String(total);
  // "See all rules" opens the list it points to, rather than landing on a closed box.
  $('covers-all').addEventListener('click', () => {
    $<HTMLDetailsElement>('all-rules').open = true;
  });
  setupShow();
  $('examples').replaceChildren(...MAIN_EXAMPLES.map(exampleTile).filter((x): x is HTMLLIElement => !!x));
  $('more-examples').replaceChildren(
    ...SAMPLES.filter((s) => !MAIN_EXAMPLES.includes(s.id)).map((s) => exampleTile(s.id)).filter((x): x is HTMLLIElement => !!x),
  );

  // Picture buttons, so the kinds of copy can be seen at a glance instead of hidden in a menu.
  $('type').replaceChildren(
    ...CONTENT_TYPES.map((t) =>
      h(
        'label',
        { class: 'type-card' },
        h('input', { type: 'radio', name: 'type', value: t, onchange: () => {
          state.settings.contentType = t;
          state.typeTouched = true;
          state.typeNeeded = false;
          $('type-hint').textContent = '';
          $('type-hint').classList.remove('error');
        } }),
        icon(TYPE_ICON[t]),
        h('span', {}, TYPE_LABEL[t]),
      ),
    ),
  );

  $('products').replaceChildren(
    ...PRODUCTS.map((p) => h('label', {}, h('input', { type: 'checkbox', name: 'product', value: p, onchange: readProducts }), PRODUCT_CHOICE[p])),
  );

  $('audience').replaceChildren(
    ...AUDIENCES.map(([value, label, help]) =>
      h('label', {}, h('input', { type: 'radio', name: 'audience', value, onchange: () => (state.settings.audience = value) }), h('b', {}, label), h('span', {}, help)),
    ),
  );

  const available = PACKS.map((p) => p.id);
  const countries = $('countries');
  for (const [code, name] of REGIONS) {
    const codes = code === 'EU' ? ['FR'] : [code];
    const hasPack = packsForCountries(codes, available).some((p) => (COUNTRY_PACKS[codes[0]!] ?? []).includes(p));
    // Only places with rules are offered. The rest are named once in the note below.
    if (!hasPack) continue;
    countries.append(h('label', {}, h('input', { type: 'checkbox', name: 'country', value: code, onchange: readCountries }), name));
  }
  $('packs-note').textContent = PACKS_NOTE;
  const firm = $('us-firm');
  for (const [value, label] of [
    ['adviser', 'An investment adviser (SEC rules)'],
    ['broker', 'A broker-dealer (FINRA rules)'],
    ['both', 'Not sure, so check against both'],
  ] as [UsFirm, string][]) {
    firm.append(h('label', {}, h('input', { type: 'radio', name: 'us-firm', value, checked: value === usFirm, onchange: () => { setUsFirm(value); save('usFirm', value); renderCoverageWarn(); } }), label));
  }

  for (const code of EXCLUDABLE) {
    $('excluded').append(
      h('label', {}, h('input', { type: 'checkbox', name: 'excluded', value: code, onchange: () => (state.settings.excludedCountries = readChecked('excluded')) }), countryLabel(code).replace(/^the /, '')),
    );
  }
  for (const [value, text] of CHANNELS) {
    $('channels').append(
      h('label', {}, h('input', { type: 'checkbox', name: 'channel', value, onchange: () => (state.settings.channels = readChecked('channel') as Channel[]) }), text),
    );
  }
  for (const [value, text] of DECISIONS) {
    $('decision').append(h('label', {}, h('input', { type: 'radio', name: 'decision', value }), text));
  }

  // Step 1
  const editor = $<HTMLTextAreaElement>('editor');
  editor.addEventListener('input', () => {
    fitEditor();
    editor.removeAttribute('aria-invalid');
    if (state.docId !== 'custom') {
      // An example's settings (its channels, places it must not reach, audience) never carry over to your own copy.
      if (SAMPLES.some((x) => x.id === state.docId)) {
        state.settings = { ...DEFAULT_SETTINGS, countries: [...DEFAULT_SETTINGS.countries], excludedCountries: [], channels: [] };
        state.typeTouched = false;
        state.productsTouched = false;
        state.countriesTouched = false;
        syncSettingsForm();
      }
      state.docId = 'custom';
      state.title = 'Your copy';
    }
    setText(editor.value);
    if (!editor.value.trim()) state.countriesTouched = false;
    keepWork();
    $('file-status').textContent = '';
    $('file-status').classList.remove('error');
    renderLongNotes();
    $('clear-copy').hidden = !editor.value;
  });
  // Web page code pasted from a page source or an email builder becomes the words a reader sees:
  // tags dropped, entities such as &amp;nbsp; decoded, one line per paragraph.
  editor.addEventListener('paste', (e) => {
    const pasted = e.clipboardData?.getData('text/plain') ?? '';
    if (!looksLikeHtml(pasted)) return;
    const { text } = parseHtml(pasted);
    if (!text) return;
    e.preventDefault();
    editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, 'end');
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    $('file-status').textContent = 'You pasted web page code. FairPromo kept the words and dropped the tags.';
  });
  // Control or Command and Enter moves on, for people who live on the keyboard.
  editor.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) toStep2();
  });
  $<HTMLInputElement>('file').addEventListener('change', () => {
    const input = $<HTMLInputElement>('file');
    const file = input.files?.[0];
    input.value = '';
    if (file) void readFile(file);
  });
  // A file can also be dropped anywhere on the first step.
  const drop = document.querySelector<HTMLElement>('section[data-step="1"]')!;
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('dropping');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('dropping'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('dropping');
    const file = e.dataTransfer?.files?.[0];
    if (file) void readFile(file);
  });
  $('to-2').addEventListener('click', toStep2);
  // On phones the opening screen starts with these two, above the list of rules.
  $('start-paste').addEventListener('click', () => {
    editor.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    editor.focus({ preventScroll: true });
  });
  $('start-example').addEventListener('click', () => {
    const panel = $('show-panel');
    panel.closest('.showcase')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    panel.focus({ preventScroll: true });
  });
  $('clear-copy').addEventListener('click', () => clearCopy('file-status'));
  $('clear-copy-top').addEventListener('click', () => {
    $<HTMLDetailsElement>('privacy').open = false;
    clearCopy('file-status');
  });

  // Step 2
  $('to-3').addEventListener('click', () => {
    // A missing answer is said in red next to its question, and the page goes to it.
    const ask = (hintId: string, text: string, group: string) => {
      const hint = $(hintId);
      hint.textContent = text;
      hint.classList.add('error');
      $(group).closest('fieldset')?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      $(group).querySelector<HTMLInputElement>('input:not(:disabled)')?.focus({ preventScroll: true });
    };
    if (state.typeNeeded) return ask('type-hint', 'Choose what kind of copy this is.', 'type');
    if (!state.settings.countries.length) return ask('packs-note', 'Choose at least one place it will run.', 'countries');
    if (!SAMPLES.some((s) => s.id === state.docId)) save('settings', state.settings);
    goTo(3);
  });

  // Step 3
  $('edit').addEventListener('click', toggleEdit);
  $('copy-fixed').addEventListener('click', (e) => copyText(fixed.text, e.currentTarget as HTMLButtonElement, 'Copy fixed text'));
  $('export-docx').addEventListener('click', exportDocx);
  $('copy-amends').addEventListener('click', (e) => copyText(amendsText(), e.currentTarget as HTMLButtonElement, 'Copy the list of changes'));
  $('export-json').addEventListener('click', () =>
    download(
      `${fileBase()}.fairpromo.json`,
      JSON.stringify(
        {
          tool: 'FairPromo',
          generatedAt: new Date().toISOString(),
          ...effectiveReport(),
          rulesChecked: rulesRun(),
          rulePacks: PACKS.filter((p) => report.packs.includes(p.id)).map((p) => ({ id: p.id, name: p.name, rules: p.rules.length })),
          dismissedCount: dismissedCount(),
          dismissed: report.findings.filter((f) => keyOf(f) in state.dismissed).map((f) => ({ ruleId: f.ruleId, line: f.line + 1, match: f.match, reason: state.dismissed[keyOf(f)] })),
          fixes: { rewrites: revisions().length, added: Object.keys(state.added).length },
          disclaimer: DISCLAIMER,
        },
        null,
        2,
      ),
      'application/json',
    ),
  );
  $('to-4').addEventListener('click', () => goTo(4));

  // Step 4
  $('signoff').addEventListener('submit', onSignoff);
  for (const id of ['reviewer', 'role']) $(id).addEventListener('input', () => $(id).removeAttribute('aria-invalid'));
  $('export-pdf').addEventListener('click', exportPdf);
  $('export-handoff').addEventListener('click', exportHandoff);
  $('export-csv').addEventListener('click', () => download(`${fileBase()}.signoff-record.csv`, `\ufeff${logToCsv(log())}`, 'text/csv;charset=utf-8'));
  $('clear-log').addEventListener('click', clearLog);

  document.querySelectorAll<HTMLButtonElement>('[data-go]').forEach((b) => b.addEventListener('click', () => goTo(Number(b.dataset.go))));

  // Larger text: bigger text and more space, remembered on this device.
  const comfort = $('comfort');
  const setComfort = (on: boolean) => {
    document.documentElement.classList.toggle('easy-read', on);
    fitShow();
    comfort.setAttribute('aria-pressed', String(on));
    save('comfort', on);
  };
  setComfort(store('comfort', false));
  comfort.addEventListener('click', () => setComfort(comfort.getAttribute('aria-pressed') !== 'true'));

  // Reading settings: an easy-reading font and calm colours, each remembered on this device.
  for (const [id, cls, key] of [['dys-font', 'dys-font', 'dysFont'], ['calm', 'calm', 'calm']] as const) {
    const box = $<HTMLInputElement>(id);
    const set = (on: boolean) => {
      document.documentElement.classList.toggle(cls, on);
      box.checked = on;
      save(key, on);
      fitShow();
    };
    set(store(key, false));
    box.addEventListener('change', () => set(box.checked));
  }
  // The dark background follows the device until the visitor picks one here, and then their pick is remembered.
  // The styles follow the device on their own too, so a dark device never shows a paper page while the script loads.
  const darkDevice = matchMedia('(prefers-color-scheme: dark)');
  const themeBox = $<HTMLInputElement>('theme');
  const picked = (): 'dark' | 'light' | null => {
    const t = store<string | null>('theme', null);
    if (t === 'dark' || t === 'light') return t;
    // Before this setting followed the device, a dark page was only ever saved when someone turned it on.
    return store<boolean>('dark', false) === true ? 'dark' : null;
  };
  const applyTheme = () => {
    const choice = picked();
    const dark = choice ? choice === 'dark' : darkDevice.matches;
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.classList.toggle('light', !dark);
    themeBox.checked = dark;
    fitShow();
  };
  applyTheme();
  darkDevice.addEventListener('change', applyTheme);
  themeBox.addEventListener('change', () => {
    save('theme', themeBox.checked ? 'dark' : 'light');
    applyTheme();
  });
  // The panels close with Escape or a click elsewhere, and focus goes back to their button.
  const panels = [$<HTMLDetailsElement>('reading'), $<HTMLDetailsElement>('privacy')];
  document.addEventListener('keydown', (e) => {
    for (const panel of panels) {
      if (e.key === 'Escape' && panel.open) {
        panel.open = false;
        panel.querySelector('summary')!.focus();
      }
    }
  });
  document.addEventListener('click', (e) => {
    for (const panel of panels) if (panel.open && !panel.contains(e.target as Node)) panel.open = false;
  });
}

function readCountries() {
  state.countriesTouched = true;
  state.settings.countries = readChecked('country').flatMap((c) => (c === 'EU' ? ['FR'] : [c]));
  $('us-firm-q').hidden = !state.settings.countries.includes('US');
  $('country-hint').textContent = '';
  if (state.settings.countries.length) {
    $('packs-note').textContent = PACKS_NOTE;
    $('packs-note').classList.remove('error');
  }
  renderCoverageWarn();
}

// Where the copy will run, read from its own words: a currency, a regulator or a product sold in one market.
// It is only ever a guess, said as one, and never overrides a country the person picked for this copy.
const regionOf = (code: string) => (COUNTRY_PACKS[code]?.includes('eu-mica') ? 'EU' : code);
export function guessCountries() {
  const hint = $('country-hint');
  hint.textContent = '';
  if (state.countriesTouched) return;
  const offered = new Set(REGIONS.map(([code]) => code));
  const guess = guessMarkets(state.text).filter((c) => offered.has(c));
  if (!guess.length) return;
  const now = state.settings.countries.map(regionOf);
  if (guess.some((c) => now.includes(c))) return;
  state.settings.countries = guess.map((c) => (c === 'EU' ? 'FR' : c));
  syncSettingsForm();
  const names = listAnd(guess.map((c) => (c === 'EU' ? 'the European Union' : countryLabel(c))));
  hint.textContent = `Guessed from your copy: ${names}. Change it if that is wrong.`;
}

export function syncSettingsForm() {
  const s = state.settings;
  // When the kind of copy could not be guessed, nothing is shown as picked, so what looks chosen is chosen.
  document.querySelectorAll<HTMLInputElement>('input[name="type"]').forEach((i) => (i.checked = !state.typeNeeded && i.value === s.contentType));
  document.querySelectorAll<HTMLInputElement>('input[name="audience"]').forEach((i) => (i.checked = i.value === s.audience));
  const shown = s.countries.map((c) => (COUNTRY_PACKS[c]?.includes('eu-mica') ? 'EU' : c));
  document.querySelectorAll<HTMLInputElement>('input[name="country"]').forEach((i) => (i.checked = shown.includes(i.value)));
  document.querySelectorAll<HTMLInputElement>('input[name="excluded"]').forEach((i) => (i.checked = s.excludedCountries.includes(i.value)));
  document.querySelectorAll<HTMLInputElement>('input[name="channel"]').forEach((i) => (i.checked = s.channels.includes(i.value as Channel)));
  document.querySelectorAll<HTMLInputElement>('input[name="product"]').forEach((i) => (i.checked = (s.products ?? []).includes(i.value as Product)));
  $('us-firm-q').hidden = !s.countries.includes('US');
}

// Lower modules call these through nav, so they never import this module back.
nav.guessCountries = guessCountries;
nav.syncSettingsForm = syncSettingsForm;
