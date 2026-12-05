// The room: five readers push back before sign-off, each point checked against the page.
import { PACKS, splitLines } from '../../src/core/index.js';
import { TOOK_TOO_LONG, askModel, rulesInPlay, type SecondReadProvider } from '../../src/core/second-read.js';
import { ROOM, ROOM_SCHEMA, fixedChallenges, parseRoom, replyPrompt, roomPrompt, verifyChallenge, type Challenge, type Checked, type RoomContext } from '../../src/core/room.js';
import { h, $ } from './ui.js';
import { state } from './state.js';
import { report, isFixed, keyOf, activeFindings, plural, revisions } from './checking.js';
import { goTo } from './steps.js';
import { openItem } from './checklist.js';
import { nav } from './nav.js';

// The room: five readers push back before sign-off. Built from the findings, or written by the AI with the
// visitor's key. Either way every point is checked against the page each time it is shown.
let aiRoom: { docId: string; challenges: Challenge[] } | null = null;
const replies: Record<number, Challenge[]> = {};
function roomContext(): RoomContext {
  const lines = splitLines(state.text);
  return {
    text: state.text,
    findings: activeFindings().filter((f) => !isFixed(f)),
    rules: new Map(rulesInPlay(report, PACKS).map((r) => [r.id, r])),
    readability: report.readability,
    rewrites: revisions().map((r) => ({ line: r.line, original: (lines[r.line] ?? '').slice(r.start, r.end), replacement: r.replacement })),
  };
}
export function renderRoom() {
  const ctx = roomContext();
  const fromAi = !!aiRoom && aiRoom.docId === state.docId;
  let checked: Checked[] = (fromAi ? aiRoom!.challenges : fixedChallenges(ctx)).map((c) => verifyChallenge(c, ctx));
  // Points built from the rules restate the page, so they say so; only an AI point can earn "Quote found".
  const fromChecks = new Set<Checked>(fromAi ? [] : checked);
  if (fromAi) {
    // A reader the AI gave nothing that checks out falls back to the points built from the rules.
    const built = fixedChallenges(ctx).map((c) => verifyChallenge(c, ctx));
    for (const p of ROOM) {
      if (checked.some((c) => c.persona === p.id && c.status !== 'dropped')) continue;
      const fallback = built.filter((c) => c.persona === p.id).slice(0, 1);
      for (const c of fallback) fromChecks.add(c);
      checked.push(...fallback);
    }
  }
  const kept = checked.filter((c) => c.status !== 'dropped');
  const dropped = checked.filter((c) => c.status === 'dropped');
  const order = (c: Checked) => ROOM.findIndex((p) => p.id === c.persona);
  kept.sort((a, b) => order(a) - order(b));
  const hasKey = !!($('ai-key') as HTMLInputElement).value.trim();
  const card = (c: Checked, i: number, reply = false): HTMLElement => {
    const who = ROOM.find((p) => p.id === c.persona)!;
    const answers = reply ? [] : (replies[i] ?? []).map((r) => verifyChallenge(r, ctx));
    const actions = h('div', { class: 'item-actions' });
    if (c.finding && !reply) {
      const f = c.finding;
      actions.append(h('button', { type: 'button', class: 'button secondary small', onclick: () => {
        goTo(3);
        openItem(keyOf(f));
      } }, 'Go to the fix', h('span', { class: 'visually-hidden' }, `: ${who.name}`)));
    }
    if (hasKey && !reply) {
      actions.append(h('button', { type: 'button', class: 'button ghost small', onclick: (e: Event) => openAnswer(li, c, i, e.currentTarget as HTMLButtonElement) }, 'Answer back', h('span', { class: 'visually-hidden' }, `: ${who.name}`)));
    }
    const li = h(
      reply ? 'div' : 'li',
      { class: `room-card ${c.status}${reply ? ' reply' : ''}` },
      h('p', { class: 'room-who' }, h('span', { class: 'avatar small', 'aria-hidden': 'true' }, who.short), ' ', h('strong', {}, reply ? `${who.name} replies` : who.name), ' ',
        fromChecks.has(c) && !reply ? h('span', { class: 'badge built' }, 'From the checks') : h('span', { class: `badge ${c.status}` }, c.status === 'checked' ? 'Quote found' : c.status === 'opinion' ? 'Opinion' : 'Dropped')),
      h('p', { class: 'says' }, c.says),
      c.ask ? h('p', { class: 'ask' }, h('strong', {}, 'What would settle it: '), c.ask) : null,
      h('p', { class: 'hint why' }, c.why),
      actions.childNodes.length ? actions : null,
      ...answers.map((r) => card(r, i, true)),
    );
    return li;
  };
  const voices = new Set(kept.map((c) => c.persona)).size;
  $('room-h').textContent = voices
    ? `Before you sign: ${plural(kept.length, 'point', 'points')} from ${voices} of ${ROOM.length} readers`
    : 'Before you sign: readers push back';
  const list = $('room-list');
  list.replaceChildren(...(kept.length ? kept.map((c, i) => card(c, i)) : [h('li', { class: 'room-card' }, h('p', {}, 'Nobody in the room has anything to push on. Every finding is fixed or set aside.'))]));
  $('room-dropped').replaceChildren(
    dropped.length
      ? h('details', { class: 'room-drop' }, h('summary', {}, `Dropped (${dropped.length}): points that were not tied to anything real`),
          h('ul', {}, ...dropped.map((c) => h('li', {}, h('strong', {}, `${ROOM.find((p) => p.id === c.persona)?.name ?? 'Someone'}: `), c.says, ' ', h('span', { class: 'hint' }, c.why)))))
      : '',
  );
  $('room-reset').hidden = !fromAi;
}

function openAnswer(li: HTMLElement, c: Checked, i: number, button: HTMLButtonElement) {
  if (li.querySelector('.answer')) return;
  const id = `answer-${i}`;
  const area = h('textarea', { id, rows: '2' });
  const status = h('p', { class: 'hint', role: 'status', 'aria-live': 'polite' });
  const box = h('div', { class: 'answer' },
    h('label', { for: id }, 'Your answer'),
    area,
    h('div', { class: 'item-actions' },
      h('button', { type: 'button', class: 'button primary small', onclick: async (e: Event) => {
        const send = e.currentTarget as HTMLButtonElement;
        if (!area.value.trim()) { area.focus(); return; }
        send.disabled = true;
        status.textContent = 'Waiting for their reply.';
        try {
          const { system, user } = replyPrompt(roomContext(), c, area.value.trim());
          const raw = await askModel(($('ai-provider') as HTMLSelectElement).value as SecondReadProvider['id'], ($('ai-key') as HTMLInputElement).value, ($('ai-model') as HTMLInputElement).value, system, user, ROOM_SCHEMA, 'room');
          const got = parseRoom(raw).filter((r) => r.persona === c.persona).slice(0, 1);
          if (!got.length) throw new Error('The AI reply could not be read');
          replies[i] = [...(replies[i] ?? []), ...got];
          renderRoom();
        } catch (err) {
          status.textContent = `No reply: ${(err as Error).message}`;
          send.disabled = false;
        }
      } }, 'Send'),
      h('button', { type: 'button', class: 'button ghost small', onclick: () => { box.remove(); button.focus(); } }, 'Cancel')),
    status);
  li.append(box);
  area.focus();
}

function setupRoom() {
  const status = $('room-status');
  $('room-ai').addEventListener('click', async () => {
    const key = ($('ai-key') as HTMLInputElement).value;
    if (!key.trim()) {
      status.textContent = 'The AI readers use your own key. Add it under the AI second read in step 3, then come back.';
      return;
    }
    const btn = $('room-ai') as HTMLButtonElement;
    btn.disabled = true;
    status.textContent = 'Asking the AI readers. Each point is checked against your copy before it is shown.';
    try {
      const { system, user } = roomPrompt(roomContext());
      const raw = await askModel(($('ai-provider') as HTMLSelectElement).value as SecondReadProvider['id'], key, ($('ai-model') as HTMLInputElement).value, system, user, ROOM_SCHEMA, 'room');
      aiRoom = { docId: state.docId, challenges: parseRoom(raw) };
      for (const k of Object.keys(replies)) delete replies[Number(k)];
      renderRoom();
      const all = aiRoom.challenges.map((c) => verifyChallenge(c, roomContext()));
      const lost = all.filter((c) => c.status === 'dropped').length;
      status.textContent = `The AI readers made ${plural(all.length, 'point', 'points')}.${lost ? ` ${lost} ${lost === 1 ? 'was' : 'were'} dropped because ${lost === 1 ? 'it was' : 'they were'} not tied to anything real.` : ''}`;
    } catch (e) {
      status.textContent = (e as Error).message === TOOK_TOO_LONG ? 'The AI took too long, so it was stopped. The readers built from the rules are still here.' : `The AI readers did not answer: ${(e as Error).message}. The readers built from the rules are still here.`;
    } finally {
      btn.disabled = false;
    }
  });
  $('room-reset').addEventListener('click', () => {
    aiRoom = null;
    for (const k of Object.keys(replies)) delete replies[Number(k)];
    renderRoom();
    status.textContent = 'Showing the readers built from the rules.';
  });
}
setupRoom();

// Lower modules call these through nav, so they never import this module back.
nav.renderRoom = renderRoom;
