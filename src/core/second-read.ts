// The optional AI second read. The rules run first, in the browser, for free. If the user turns this on
// and gives their own key, the copy and the list of rules that applied go from their browser straight to
// the AI company they picked, which reads the copy for meaning and names any rule the wording broke that
// the patterns missed. Nothing else is sent, and the key is never stored.
//
// The AI can only point at rules FairPromo already has, and only at words that are really in the copy.
// Anything else it says is dropped, so it cannot invent a rule or quote text that is not there.
import { anyMatch, finding, ruleApplies, splitLines } from './engine.js';
import type { Finding, Report, Rule, RulePack } from './types.js';

export interface SecondReadProvider {
  id: 'anthropic' | 'openai' | 'google';
  label: string;
  model: string;
  keyHint: string;
}

export const SECOND_READ_PROVIDERS: SecondReadProvider[] = [
  { id: 'anthropic', label: 'Anthropic (Claude)', model: 'claude-sonnet-5-5', keyHint: 'Starts with sk-ant-' },
  { id: 'openai', label: 'OpenAI (ChatGPT models)', model: 'gpt-5', keyHint: 'Starts with sk-' },
  { id: 'google', label: 'Google (Gemini)', model: 'gemini-2.5-pro', keyHint: 'From Google AI Studio' },
];

/** What the AI must send back: each problem names a rule from the list and quotes the copy exactly. */
export interface SecondReadItem {
  ruleId: string;
  /** Exact words from the copy. Empty when something required is missing altogether. */
  quote: string;
  why: string;
}

export const SECOND_READ_SCHEMA = {
  type: 'object',
  properties: {
    problems: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          ruleId: { type: 'string' },
          quote: { type: 'string' },
          why: { type: 'string' },
        },
        required: ['ruleId', 'quote', 'why'],
        additionalProperties: false,
      },
    },
  },
  required: ['problems'],
  additionalProperties: false,
} as const;

/** The rules that applied to this copy, the ones the AI may name. */
export function rulesInPlay(report: Report, packs: RulePack[]): Rule[] {
  return packs
    .filter((p) => report.packs.includes(p.id))
    .flatMap((p) => p.rules)
    .filter((r) => ruleApplies(r, report.settings, report.products));
}

export function secondReadPrompt(text: string, report: Report, packs: RulePack[]): { system: string; user: string } {
  const rules = rulesInPlay(report, packs);
  const numbered = splitLines(text)
    .map((l, i) => `${i + 1}: ${l}`)
    .join('\n');
  const found = report.findings.length
    ? report.findings.map((f) => `- ${f.ruleId}${f.line >= 0 ? ` (line ${f.line + 1})` : ''}`).join('\n')
    : '- none';
  const list = rules
    .map((r) => `- ${r.id}: ${r.title}. ${r.plain} [${r.source.citation}]${r.kind === 'requires' ? ' (flag when this is missing)' : ''}`)
    .join('\n');
  const s = report.settings;
  const system =
    'You are a careful financial promotions reviewer giving a second read after an automated pattern check. ' +
    'Read the copy for meaning, including paraphrase, slang, numbers written in words and claims split across sentences. ' +
    'Report only clear breaches of the listed rules that the pattern check has not already raised. ' +
    'Name a rule only by an id from the list. Quote the copy exactly, a few words from one line, copied character for character. ' +
    'For something required that is missing altogether, use an empty quote. Do not flag lines that are already fine. ' +
    'If nothing more is wrong, return an empty list.';
  const user =
    `Settings: ${s.contentType}, ${s.audience} audience, for ${s.countries.join(', ') || 'no country'}; products: ${report.products.join(', ')}.\n\n` +
    `Rules that apply:\n${list}\n\nAlready raised by the pattern check:\n${found}\n\nThe copy, with line numbers:\n${numbered}\n\n` +
    'Return JSON: {"problems":[{"ruleId":"...","quote":"...","why":"one plain sentence"}]}';
  return { system, user };
}

/** Pulls the JSON out of a reply, even if the model wrapped it in a code fence or a sentence. */
export function parseSecondRead(raw: string): SecondReadItem[] {
  // A reply with no readable list is an error, so it is never reported as "nothing more found".
  const unreadable = () => new Error('The AI reply could not be read');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) throw unreadable();
  let data: { problems?: unknown };
  try {
    data = JSON.parse(raw.slice(start, end + 1)) as { problems?: unknown };
  } catch {
    throw unreadable();
  }
  if (!Array.isArray(data.problems)) throw unreadable();
  return data.problems.flatMap((p) => {
    const o = p as Record<string, unknown>;
    return typeof o.ruleId === 'string' && typeof o.why === 'string'
      ? [{ ruleId: o.ruleId.trim(), quote: typeof o.quote === 'string' ? o.quote : '', why: o.why.trim() }]
      : [];
  });
}

const squash = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').toLowerCase();

/**
 * Turns the AI's items into findings, keeping only those that name a rule in play and quote words that
 * are really in the copy, and dropping any the rules already raised on the same line.
 */
export function secondReadFindings(items: SecondReadItem[], text: string, report: Report, packs: RulePack[], provider: string): Finding[] {
  const rules = new Map(rulesInPlay(report, packs).map((r) => [r.id, r]));
  const lines = splitLines(text);
  const out: Finding[] = [];
  for (const it of items) {
    const rule = rules.get(it.ruleId);
    if (!rule || !it.why) continue;
    const quote = it.quote.trim();
    const already = (line: number) => [...report.findings, ...out].some((f) => f.ruleId === rule.id && (f.line === line || f.line < 0 || line < 0));
    if (!quote) {
      if (rule.kind !== 'requires' || already(-1)) continue;
      // A missing disclosure the AI names without quoting anything must still be one the copy triggers: a rule for token
      // listings is not missing from an email that only mentions white papers in general.
      if (rule.when?.length && !rule.gates?.when?.some((g) => report.settings.products?.includes(g)) && !anyMatch(rule.when, text)) continue;
      out.push({ ...finding(rule, -1, 0, 0, ''), missing: true, ai: { why: it.why, provider } });
      continue;
    }
    const q = squash(quote);
    const line = lines.findIndex((l) => squash(l).includes(q));
    if (line < 0 || already(line)) continue;
    const start = squash(lines[line]!).indexOf(q);
    const match = lines[line]!.slice(start, start + quote.length);
    const f = finding(rule, line, start, start + quote.length, match);
    if (rule.kind === 'requires') f.missing = true;
    out.push({ ...f, ai: { why: it.why, provider } });
  }
  return out;
}

const DECLINED = 'The model declined to read this copy.';
const CUT_OFF = 'The AI reply was cut off before it finished. Try a shorter piece of copy.';
/** How long one second read may take before it is stopped, so a reply that never comes never leaves the button stuck. */
export const SECOND_READ_TIMEOUT_MS = 120000;
/** The error a second read ends with when the AI company takes longer than that to answer. */
export const TOOK_TOO_LONG = 'The AI took too long to answer, so the second read was stopped.';
/** Whether an error is a request that ran out of time: a fetch stopped by its signal, or the Anthropic client's own timeout. */
function isTimeout(e: unknown): boolean {
  const name = (e as { name?: string } | null)?.name ?? '';
  const message = (e as { message?: string } | null)?.message ?? '';
  return /^(?:TimeoutError|AbortError|APIConnectionTimeoutError)$/.test(name) || /\btimed?\s?out\b|\btimeout\b/i.test(message);
}

async function askAnthropic(key: string, model: string, system: string, user: string, schema: object = SECOND_READ_SCHEMA): Promise<string> {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: typeof window !== 'undefined', timeout: SECOND_READ_TIMEOUT_MS, maxRetries: 1 });
  // Newer Claude models think before they answer and that thinking counts toward max_tokens, so the
  // limit leaves room for both and the list of problems is never cut off halfway.
  const res = await client.messages.create({
    model,
    max_tokens: 16000,
    system,
    messages: [{ role: 'user', content: user }],
    output_config: { format: { type: 'json_schema', schema } },
  } as Parameters<typeof client.messages.create>[0]);
  if ('stop_reason' in res && res.stop_reason === 'refusal') throw new Error(DECLINED);
  if ('stop_reason' in res && res.stop_reason === 'max_tokens') throw new Error(CUT_OFF);
  return 'content' in res ? res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('') : '';
}

async function askOpenAI(key: string, model: string, system: string, user: string, schema: object = SECOND_READ_SCHEMA, name = 'second_read'): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      instructions: system,
      input: user,
      text: { format: { type: 'json_schema', name, schema, strict: true } },
    }),
    signal: AbortSignal.timeout(SECOND_READ_TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message ?? `OpenAI returned ${res.status}.`);
  // A stop or a refusal is named for what it is, since trying the same request again would not help.
  if (data?.status === 'incomplete') throw new Error(data?.incomplete_details?.reason === 'content_filter' ? DECLINED : CUT_OFF);
  const msg: { type?: string; content?: { type?: string }[] }[] = data?.output ?? [];
  if (msg.some((o) => (o.content ?? []).some((c) => c.type === 'refusal'))) throw new Error(DECLINED);
  if (typeof data?.output_text === 'string') return data.output_text;
  const out: { type?: string; content?: { type?: string; text?: string }[] }[] = data?.output ?? [];
  return out
    .filter((o) => o.type === 'message')
    .flatMap((o) => o.content ?? [])
    .filter((c) => c.type === 'output_text')
    .map((c) => c.text ?? '')
    .join('');
}

async function askGoogle(key: string, model: string, system: string, user: string): Promise<string> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts: [{ text: user }] }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
    signal: AbortSignal.timeout(SECOND_READ_TIMEOUT_MS),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message ?? `Google returned ${res.status}.`);
  const cand = data?.candidates?.[0];
  if (data?.promptFeedback?.blockReason) throw new Error(DECLINED);
  if (cand?.finishReason === 'MAX_TOKENS') throw new Error(CUT_OFF);
  if (/^(?:SAFETY|PROHIBITED_CONTENT|BLOCKLIST|SPII|RECITATION)$/.test(cand?.finishReason ?? '')) throw new Error(DECLINED);
  const parts: { text?: string; thought?: boolean }[] = (cand?.content?.parts ?? []).filter((p: { thought?: boolean }) => !p.thought);
  return parts.map((p) => p.text ?? '').join('');
}

/**
 * Sends one request to the company the user picked, with their own key, and returns the reply text.
 * The second read and the suggested rewrites both go through here, so both get the same time limit
 * and the same plain errors.
 */
export async function askModel(
  provider: SecondReadProvider['id'],
  key: string,
  model: string,
  system: string,
  user: string,
  schema: object = SECOND_READ_SCHEMA,
  name = 'second_read',
): Promise<string> {
  try {
    if (provider === 'anthropic') return await askAnthropic(key.trim(), model.trim(), system, user, schema);
    if (provider === 'openai') return await askOpenAI(key.trim(), model.trim(), system, user, schema, name);
    return await askGoogle(key.trim(), model.trim(), system, user);
  } catch (e) {
    throw isTimeout(e) ? new Error(TOOK_TOO_LONG) : e;
  }
}

/** Runs the second read and returns only the extra findings that passed the checks above. */
export async function secondRead(
  provider: SecondReadProvider['id'],
  key: string,
  model: string,
  text: string,
  report: Report,
  packs: RulePack[],
): Promise<Finding[]> {
  const { system, user } = secondReadPrompt(text, report, packs);
  const raw = await askModel(provider, key, model, system, user);
  const label = SECOND_READ_PROVIDERS.find((p) => p.id === provider)?.label ?? provider;
  return secondReadFindings(parseSecondRead(raw), text, report, packs, label);
}
