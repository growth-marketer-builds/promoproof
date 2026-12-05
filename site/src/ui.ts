// Small DOM helpers, icons, storage, downloads and the labels the page shows.
import { CHANNEL_LABELS, type Audience, type Channel, type ContentType, type Severity } from '../../src/core/types.js';
import { type Decision, type Stage } from '../../src/core/approval.js';

// ---------- Small DOM helpers. User text is only ever set with textContent, never as HTML. ----------

type Child = Node | string | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, string | boolean | ((e: Event) => void)> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (typeof v === 'function') el.addEventListener(k.replace(/^on/, ''), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false) el.setAttribute(k, v);
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c);
  // A screen reader user is told before a link opens a new tab.
  if (tag === 'a' && props.target === '_blank') el.append(h('span', { class: 'visually-hidden' }, ' (opens in a new tab)'));
  return el;
}
export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// Icons are drawn from fixed path data in this file, never from user text.
const SVG = 'http://www.w3.org/2000/svg';
export function icon(paths: string[], cls = 'icon', filled = false): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) {
    const p = document.createElementNS(SVG, 'path');
    p.setAttribute('d', d);
    if (filled) p.setAttribute('fill', 'currentColor');
    svg.append(p);
  }
  return svg;
}
export const ICONS = {
  check: ['M5 12.5l4.5 4.5L19 7.5'],
  copy: ['M9 9h10v11H9z', 'M5 15V4h10'],
  email: ['M3 6h18v12H3z', 'M3 7l9 6 9-6'],
  release: ['M5 3h10l4 4v14H5z', 'M8 11h8M8 15h8M8 7h4'],
  social: ['M4 5h16v11H9l-5 4z'],
  page: ['M3 5h18v14H3z', 'M3 9h18', 'M6 7h.01M8.5 7h.01'],
  faq: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7', 'M12 17h.01'],
  person: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21a8 8 0 0 1 16 0'],
  ad: ['M4 10v4h3l6 4V6L7 10z', 'M17 9a4 4 0 0 1 0 6'],
  pen: ['M4 20h4L19 9l-4-4L4 16z', 'M13 7l4 4'],
  deck: ['M3 4h18v12H3z', 'M12 16v4M8 20h8'],
  video: ['M3 6h13v12H3z', 'M16 10l5-3v10l-5-3'],
  phone: ['M7 2h10v20H7z', 'M11 18h2'],
  event: ['M4 5h16v15H4z', 'M4 10h16', 'M8 3v4M16 3v4'],
};
// Severity has a word, a colour and a shape, so it never relies on colour alone.
export const SEV: Record<Severity, { word: string; cls: string; shape: string[] }> = {
  high: { word: 'Must fix', cls: 'must', shape: ['M12 3.5 21.5 20h-19z'] },
  medium: { word: 'Should fix', cls: 'should', shape: ['M12 2.5 21.5 12 12 21.5 2.5 12z'] },
  low: { word: 'Check', cls: 'check', shape: ['M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z'] },
};
export const sevIcon = (s: Severity, cls = 'sev-icon') => icon(SEV[s].shape, `${cls} sev-${SEV[s].cls}`, true);

export function store<T>(key: string, fallback: T): T {
  try {
    // Saved under the tool's earlier name before the rename, so nobody loses their sign-off record.
    const raw = localStorage.getItem(`fairpromo:${key}`) ?? localStorage.getItem(`promoproof:${key}`);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(`fairpromo:${key}`, JSON.stringify(value));
  } catch {
    // Private windows can block storage. The page still works; the record just will not survive a reload.
  }
}

export function download(name: string, data: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Labels ----------

export const TYPE_LABEL: Record<ContentType, string> = {
  'press-release': 'Press release',
  blog: 'Blog post',
  'social-post': 'Social post',
  'influencer-post': 'Influencer post',
  email: 'Email or newsletter',
  'app-message': 'Text or app message',
  ad: 'Ad',
  'landing-page': 'Web page',
  deck: 'Deck or factsheet',
  'video-script': 'Video or podcast script',
  event: 'Webinar or event',
  faq: 'FAQ',
};
/** "a press release", "an FAQ": lower case except acronyms, with the article that sounds right. */
export function typePhrase(t: ContentType): string {
  const label = TYPE_LABEL[t];
  const acronym = /^[A-Z]{2,}\b/.test(label);
  const words = acronym ? label : label.toLowerCase();
  const an = acronym ? /^[AEFHILMNORSX]/.test(label) : /^[aeiou]/i.test(label);
  return `${an ? 'an' : 'a'} ${words}`;
}
export const TYPE_ICON: Record<ContentType, string[]> = {
  email: ICONS.email,
  'app-message': ICONS.phone,
  event: ICONS.event,
  blog: ICONS.pen,
  deck: ICONS.deck,
  'video-script': ICONS.video,
  'press-release': ICONS.release,
  'social-post': ICONS.social,
  'influencer-post': ICONS.person,
  'landing-page': ICONS.page,
  ad: ICONS.ad,
  faq: ICONS.faq,
};
export const AUDIENCES: [Audience, string, string][] = [
  ['retail', 'The public', 'Anyone could see it. The strictest rules apply.'],
  ['professional', 'Professional investors', 'People who invest for a living or meet the tests to opt in.'],
  ['institutional', 'Institutions', 'Funds, banks and other firms, not individuals.'],
];
export const CHANNELS = Object.entries(CHANNEL_LABELS) as [Channel, string][];
export const REGIONS: [string, string][] = [
  ['GB', 'United Kingdom'],
  ['US', 'United States'],
  ['EU', 'European Union'],
  ['CA', 'Canada'],
  ['SG', 'Singapore'],
  ['HK', 'Hong Kong'],
  ['AU', 'Australia'],
  ['AE', 'United Arab Emirates'],
  ['SA', 'Saudi Arabia'],
];
export const EXCLUDABLE = ['US', 'GB', 'EU', 'CA', 'AU', 'SG', 'HK', 'AE', 'SA', 'JP'];
export const STAGE_TEXT: Record<Stage, string> = { marketing: 'Marketing', compliance: 'Compliance', legal: 'Legal' };
export const DECISIONS: [Decision, string][] = [
  ['approve', 'Approve'],
  ['request-changes', 'Ask for changes'],
  ['reject', 'Reject'],
];
export const LOGGED: Record<Decision, string> = { approve: 'Approved', 'request-changes': 'Asked for changes', reject: 'Rejected' };
export const DISMISS_REASONS = [
  'Not relevant to this piece',
  'Covered elsewhere in the communication',
  'Compliance has approved this wording',
  'False flag: the wording is accurate',
];
// The same names on every screen, so the steps never change shape as you move through them.
export const HOME_TITLE = document.title;
export const STEPS: [string, string][] = [
  ['Your copy', 'Your copy'],
  ['Questions', 'Questions'],
  ['Fix', 'Fix'],
  ['Sign-off', 'Sign-off'],
];
// The four examples most people will recognise go first; the rest sit behind "More examples".
export const MAIN_EXAMPLES = ['priya-email', 'lena-post', 'marcus-ad', 'newsletter', 'institutional-blog', 'token-release'];

/** Ticked boxes in a group, by name. */
export function readChecked(name: string): string[] {
  return [...document.querySelectorAll<HTMLInputElement>(`input[name="${name}"]:checked`)].map((i) => i.value);
}

/** Words compared without case or spacing. */
export const norm = (t: string) => t.toLowerCase().replace(/\s+/g, ' ').trim();

/** "a, b and c". */
export function listAnd(items: string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : (items[0] ?? '');
}
