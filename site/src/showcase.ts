// The examples and the showcase on the front page.
import { check, insertAfterLine, PACKS, packsForCountries, splitLines } from '../../src/core/index.js';
import { type Finding } from '../../src/core/types.js';
import { SAMPLES } from './samples.js';
import { runOnEnd } from '../../src/core/room.js';
import { h, $, icon, SEV, TYPE_ICON } from './ui.js';
import { ai, tidy, sevRank } from './checking.js';
import { loadSample } from './load-copy.js';

// ---------- Setup ----------

export function exampleTile(id: string) {
  const s = SAMPLES.find((x) => x.id === id);
  if (!s) return null;
  return h(
    'li',
    {},
    h(
      'button',
      { type: 'button', class: 'example', 'data-id': s.id, onclick: () => loadSample(s.id) },
      icon(TYPE_ICON[s.settings.contentType]),
      h('span', { class: 'example-text' }, h('strong', {}, s.label), h('span', {}, s.role)),
      icon(['M9 6l6 6-6 6'], 'icon chevron'),
    ),
  );
}

// The first screen cycles through the kinds of copy FairPromo checks, each one already marked up.
type Show = { tab: string; sample: string; open: string; audience?: string; head: () => HTMLElement[]; lines: number[] };
const SHOWS: Show[] = [
  {
    tab: 'Social post',
    sample: 'lena-post',
    open: 'Open this post in the checker',
    head: () => [h('span', { class: 'avatar', 'aria-hidden': 'true' }, 'K'), h('p', {}, h('b', {}, 'Kestrova'), h('span', {}, 'Crypto exchange · Post on LinkedIn'))],
    lines: [0, 1, 2, 3, 4],
  },
  {
    tab: 'Newsletter',
    sample: 'newsletter',
    open: 'Open this newsletter in the checker',
    head: () => [h('p', {}, h('span', { class: 'email-key' }, 'From'), 'Brindlemark Wealth'), h('p', {}, h('span', { class: 'email-key' }, 'Subject'), h('b', {}, 'Your December update'))],
    lines: [4, 5],
  },
  {
    tab: 'Script',
    sample: 'video-script',
    open: 'Open this script in the checker',
    head: () => [h('p', { class: 'show-kicker' }, 'Video ad script · 30 seconds'), h('p', { class: 'show-title' }, 'Moorvane Growth Pot')],
    lines: [2, 3, 4, 5, 6],
  },
  {
    tab: 'Blog',
    sample: 'institutional-blog',
    open: 'Open this blog post in the checker',
    audience: 'for professional clients',
    head: () => [h('p', { class: 'show-kicker' }, 'Halvexa blog · For funds and banks'), h('p', { class: 'show-title' }, 'Halvexa Prime: portfolio management and execution in one platform')],
    lines: [2, 4, 5],
  },
  {
    tab: 'Press release',
    sample: 'token-release',
    open: 'Open this press release in the checker',
    head: () => [h('p', { class: 'show-kicker' }, 'Press release · Berlin'), h('p', { class: 'show-title' }, 'Veltrano Labs launches the VTN token across the EU')],
    lines: [2, 3, 4],
  },
  {
    tab: 'Web page',
    sample: 'marcus-ad',
    open: 'Open this web page in the checker',
    head: () => [h('p', { class: 'show-url' }, 'hollowmerebank.co.uk/isa'), h('p', { class: 'show-title' }, 'The Hollowmere Bank Stocks and Shares ISA')],
    lines: [2, 3, 4],
  },
];
const SHOW_MS = 7000;
let showAt = 0;
let showTimer = 0;
// The examples never move on their own: moving content is hard to ignore for many people, ADHD and autistic
// readers above all. The play button starts them.
let showPaused = true;
let showHeld = false;
export let fitShow = () => {};

// Words like "lock-in" never break at their hyphen.
export function keepHyphens(text: string): (string | HTMLElement)[] {
  return text.split(/(\S+-\S+)/).map((t, i) => (i % 2 ? h('span', { class: 'nw' }, t) : t));
}
// In a script, the speaker or cue at the start of a line ("VO:", "ON SCREEN:") reads as a label, and stage directions as directions.
function scriptLine(text: string, first: boolean): (string | HTMLElement)[] {
  if (!first) return keepHyphens(text);
  if (/^\[.*\]$/.test(text.trim())) return [h('span', { class: 'cue-direction' }, ...keepHyphens(text))];
  const cue = /^([A-Z][A-Z /]{1,20}:)(\s*)/.exec(text);
  return cue ? [h('span', { class: 'cue' }, cue[1] ?? ''), cue[2] ?? '', ...keepHyphens(text.slice(cue[0].length))] : keepHyphens(text);
}

const SHORT_PACK: Record<string, string> = {
  'uk-fca': 'UK FCA',
  'uk-fca-credit': 'UK FCA credit',
  'us-credit': 'US Regulation Z',
  'us-sec': 'US SEC',
  'us-finra': 'US FINRA',
  'eu-mica': 'EU MiCA',
  'au-asic': 'Australia ASIC',
  'sg-mas': 'Singapore MAS',
  'hk-sfc': 'Hong Kong SFC',
  'ca-ciro': 'Canada CIRO and CSA',
  'saudi-cma': 'Saudi Arabia CMA',
  uae: 'UAE VARA, DFSA and FSRA',
  'ai-and-advertising-claims': 'AI and ad claims',
};

function renderShow(i: number, focusTab = false) {
  showAt = (i + SHOWS.length) % SHOWS.length;
  const show = SHOWS[showAt];
  const s = show && SAMPLES.find((x) => x.id === show.sample);
  if (!show || !s) return;
  const all = splitLines(s.text);
  const settings = { ...s.settings, packs: packsForCountries(s.settings.countries, PACKS.map((p) => p.id)) };
  // The same tidy list the checker shows, so the count here matches what opens there.
  const all_ = tidy(check(s.text, PACKS, settings)).findings;
  // A mark that stops inside a word such as "AI-driven" runs on to the end of the word, so a pin never splits it.
  const found = all_
    .filter((f) => !f.missing && show.lines.includes(f.line) && f.end > f.start)
    .map((f) => {
      const line = all[f.line] ?? '';
      const end = f.end + (/^[-\w]+/.exec(line.slice(f.end))?.[0].length ?? 0);
      // A mark that stops on "last" or "the" runs on to the end of the phrase, as the readers quote it.
      return { ...f, end: runOnEnd(line, f.start, end) };
    });
  // One mark per phrase: the longest span wins, then the most serious finding on it.
  const marks: Finding[] = [];
  for (const f of [...found].sort((a, b) => a.line - b.line || a.start - b.start || b.end - a.end || sevRank(b.severity) - sevRank(a.severity))) {
    if (marks.some((m) => m.line === f.line && f.start < m.end && f.end > m.start)) continue;
    marks.push(f);
  }
  const cls = (f: Finding) => (f.severity === 'high' ? 'must' : f.severity === 'medium' ? 'should' : 'check');
  document.querySelectorAll<HTMLButtonElement>('#show-tabs [role=tab]').forEach((t, n) => {
    const on = n === showAt;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    if (on && focusTab) t.focus();
  });
  $('show-panel').setAttribute('aria-labelledby', `show-tab-${showAt}`);
  $('show-head').className = `show-head head-${show.sample}`;
  $('show-head').replaceChildren(...show.head());
  const same = (a: Finding, b: Finding) => a.ruleId === b.ruleId && a.line === b.line && a.start === b.start;
  const rest = all_.filter((f) => !marks.some((m) => same(m, f)));
  // A problem about words that are already marked shares that mark, with its own number beside the first.
  const sharers = (m: Finding) => rest.filter((f) => !f.missing && f.line === m.line && f.start < m.end && f.end > m.start);
  const shared = new Set(marks.flatMap(sharers));
  // Anything else, such as a missing warning, gets a dashed line in the copy where it belongs, so every number can be found.
  const missingRows = rest.filter((f) => !shared.has(f));
  const rowAfter = (f: Finding) => {
    const at = insertAfterLine(f, all[0] ?? '');
    let j = -1;
    show.lines.forEach((li, k) => {
      if (li <= at) j = k;
    });
    return at < 0 ? -1 : j;
  };
  // Problems are numbered in reading order, top to bottom, so 1, 2, 3 run down the copy and the list alike.
  const markOf = (f: Finding) => marks.find((m) => same(m, f) || sharers(m).includes(f));
  const posOf = (f: Finding) => {
    const m = markOf(f);
    if (m) return 2 * show.lines.indexOf(m.line) + 1 + m.start / 1e5 + (same(m, f) ? 0 : 1e-6);
    return 2 * rowAfter(f) + 2;
  };
  const notes = [...all_].sort((a, b) => posOf(a) - posOf(b));
  const num = (f: Finding) => notes.findIndex((g) => same(g, f)) + 1;
  const missingRow = (f: Finding) =>
    h(
      'li',
      { class: `missing-line ${cls(f)}` },
      h('span', { class: `pin ${cls(f)} add`, 'aria-hidden': 'true' }, String(num(f))),
      h('span', { class: 'visually-hidden' }, `Problem ${num(f)}, ${SEV[f.severity].word.toLowerCase()}. `),
      h('span', { class: 'missing-label' }, f.missing ? 'Missing here' : 'About this copy'),
      h('span', { class: 'missing-text' }, ...keepHyphens(f.plain)),
    );
  const rowsAt = (k: number) => missingRows.filter((f) => rowAfter(f) === k).map(missingRow);
  const script = s.settings.contentType === 'video-script';
  $('show-doc').replaceChildren(
    ...rowsAt(-1),
    ...show.lines.flatMap((li, k) => [renderShowLine(li), ...rowsAt(k)]),
  );
  function renderShowLine(li: number) {
    {
      const line = all[li] ?? '';
      const parts: (string | HTMLElement)[] = [];
      const plain = (from: number, to?: number) => (script ? scriptLine(line.slice(from, to), from === 0) : keepHyphens(line.slice(from, to)));
      let at = 0;
      for (const f of marks.filter((m) => m.line === li)) {
        // Punctuation right after a mark stays on the same line as its pin.
        const tail = /^[.,;:!?)"']+/.exec(line.slice(f.end))?.[0] ?? '';
        // Long phrases may wrap, but the last word, its pin and any punctuation never part.
        const text = line.slice(f.start, f.end);
        const cut = text.search(/\S+$/);
        const lead = cut > 0 ? text.slice(0, cut) : '';
        parts.push(...plain(at, f.start));
        if (lead) parts.push(h('mark', { class: `${cls(f)} lead` }, lead));
        const pins = [f, ...sharers(f)].flatMap((g) => [
          h('span', { class: `pin ${cls(g)}`, 'aria-hidden': 'true' }, String(num(g))),
          h('span', { class: 'visually-hidden' }, ` (problem ${num(g)}, ${SEV[g.severity].word.toLowerCase()})`),
        ]);
        parts.push(h('span', { class: 'nw' }, h('mark', { class: lead ? `${cls(f)} end` : cls(f) }, text.slice(lead.length), ...pins), tail));
        at = f.end + tail.length;
      }
      parts.push(...plain(at));
      return h('li', {}, ...parts);
    }
  }
  // Marked words carry a filled pin. A missing warning gets an outlined pin, in the list and in the copy, so 1, 2, 3 always mean the same thing.
  const toCheck = notes.filter((f) => f.severity === 'low').length;
  const n = notes.length - toCheck;
  $('show-sum').textContent = `${n} ${n === 1 ? 'problem' : 'problems'} found${toCheck ? `, and ${toCheck} ${toCheck === 1 ? 'thing' : 'things'} to check` : ''}`;
  $('show-notes').replaceChildren(
    ...notes.map((f, i) => [f, !missingRows.includes(f)] as const).map(([f, marked], i) =>
      h(
        'li',
        {},
        h('span', { class: `pin ${cls(f)}${marked ? '' : ' add'}`, 'aria-hidden': 'true' }, String(i + 1)),
        h('p', {}, h('span', { class: 'visually-hidden' }, `${i + 1}. ${f.missing ? 'Missing: ' : ''}`), ...keepHyphens(f.plain)),
        h('span', { class: `tag ${cls(f)}` }, SEV[f.severity].word),
      ),
    ),
  );
  // The rules behind this example are named under it and light up in the list beside it, so the two always agree.
  const used = new Set(all_.map((f) => f.pack));
  const names = PACKS.filter((p) => used.has(p.id)).map((p) => SHORT_PACK[p.id] ?? p.name);
  $('show-rules').textContent = `Rules applied: ${names.join(', ')}${show.audience ? `, ${show.audience}` : ''}`;
  for (const li of document.querySelectorAll<HTMLElement>('#covers-list [data-pack]')) li.classList.toggle('on', used.has(li.dataset.pack ?? ''));
  $('show-open').replaceChildren(show.open, icon(['M9 6l6 6-6 6'], 'icon chevron'));
  const panel = $('show-panel');
  panel.classList.remove('swap');
  void panel.offsetWidth;
  panel.classList.add('swap');
  armShow();
}

function armShow() {
  clearTimeout(showTimer);
  const bar = $('show-tabs');
  bar.classList.toggle('running', !showPaused && !showHeld);
  bar.style.setProperty('--show-ms', `${SHOW_MS}ms`);
  bar.querySelectorAll('.tab-fill').forEach((f) => {
    const el = f as HTMLElement;
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
  });
  if (!showPaused && !showHeld) showTimer = window.setTimeout(() => renderShow(showAt + 1), SHOW_MS);
}

// When the tabs do not fit on one row they sit in even columns, three and three or two by three,
// so no tab is ever left alone on a row of its own.
function balanceTabs() {
  const tabs = $('show-tabs');
  tabs.classList.remove('cols-3', 'cols-2');
  const rows = new Set([...tabs.children].map((t) => (t as HTMLElement).offsetTop)).size;
  if (rows <= 1) return;
  tabs.classList.add('cols-3');
  if (tabs.scrollWidth > tabs.clientWidth + 1) tabs.classList.replace('cols-3', 'cols-2');
}

export function setupShow() {
  const tabs = $('show-tabs');
  tabs.replaceChildren(
    ...SHOWS.map((show, i) =>
      h(
        'button',
        { type: 'button', role: 'tab', id: `show-tab-${i}`, 'aria-controls': 'show-panel', class: 'show-tab', onclick: () => renderShow(i) },
        show.tab,
        h('span', { class: 'tab-fill', 'aria-hidden': 'true' }),
      ),
    ),
  );
  tabs.addEventListener('keydown', (e) => {
    const k = (e as KeyboardEvent).key;
    const step = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0;
    if (k === 'Home' || k === 'End') {
      e.preventDefault();
      renderShow(k === 'Home' ? 0 : SHOWS.length - 1, true);
    } else if (step) {
      e.preventDefault();
      renderShow(showAt + step, true);
    }
  });
  const pause = $('show-pause');
  const setPaused = (on: boolean) => {
    showPaused = on;
    // The name says what the button will do next, matching the icon it shows.
    pause.removeAttribute('aria-pressed');
    pause.title = on ? 'Play the examples' : 'Pause the examples';
    const label = pause.querySelector('.visually-hidden');
    if (label) label.textContent = pause.title;
    armShow();
  };
  pause.addEventListener('click', () => setPaused(!showPaused));
  // Hovering or tabbing into the examples holds them still, so nothing moves while someone reads.
  const area = pause.closest('.showcase') as HTMLElement;
  const hold = (on: boolean) => {
    showHeld = on;
    armShow();
  };
  area.addEventListener('mouseenter', () => hold(true));
  area.addEventListener('mouseleave', () => hold(false));
  area.addEventListener('focusin', () => hold(true));
  area.addEventListener('focusout', (e) => {
    if (!area.contains((e as FocusEvent).relatedTarget as Node)) hold(false);
  });
  document.addEventListener('visibilitychange', () => hold(document.hidden));
  $('show-open').addEventListener('click', () => loadSample(SHOWS[showAt]?.sample ?? 'lena-post'));
  // The sheet keeps the height of its tallest example, so the page never jumps as they change.
  const sheet = $('show-panel');
  const fit = (fitShow = () => {
    if (!sheet.offsetParent) return;
    balanceTabs();
    const keep = showAt;
    sheet.style.minHeight = '';
    let tallest = 0;
    for (let i = 0; i < SHOWS.length; i++) {
      renderShow(i);
      tallest = Math.max(tallest, sheet.offsetHeight);
    }
    sheet.style.minHeight = `${tallest}px`;
    renderShow(keep);
  });
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(fit, 150);
  });
  setPaused(showPaused);
  renderShow(0);
  void document.fonts.ready.then(fit);
}
