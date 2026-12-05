// The AI second read never hangs: every call to an AI company stops after two minutes, and a call that
// runs out of time ends with a plain "took too long" message, so the page can say so and free the button.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { check, PACKS } from '../src/core/index.js';
import { SECOND_READ_TIMEOUT_MS, TOOK_TOO_LONG, secondRead } from '../src/core/second-read.js';
import type { CheckSettings } from '../src/core/types.js';

const anthropic = vi.hoisted(() => ({ options: [] as unknown[], create: vi.fn() }));
vi.mock('@anthropic-ai/sdk', () => ({
  default: class {
    messages = { create: anthropic.create };
    constructor(options: unknown) {
      anthropic.options.push(options);
    }
  },
}));

const s: CheckSettings = { contentType: 'social-post', audience: 'retail', countries: ['US'], excludedCountries: [], channels: ['website'] };
const text = 'Park your savings in the Brackwell Growth Fund.\nThere is honestly no way this goes down, mate.';
const report = check(text, PACKS, s);
const timeoutError = () => Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('AI second read time limit', () => {
  it('is two minutes', () => {
    expect(SECOND_READ_TIMEOUT_MS).toBe(120000);
  });

  for (const provider of ['openai', 'google'] as const) {
    it(`gives every ${provider} request a two-minute signal`, async () => {
      const timeout = vi.spyOn(AbortSignal, 'timeout');
      const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ output_text: '{"problems":[]}', candidates: [{ content: { parts: [{ text: '{"problems":[]}' }] } }] }), { status: 200 }));
      vi.stubGlobal('fetch', fetch);
      await expect(secondRead(provider, 'k-test', 'model-x', text, report, PACKS)).resolves.toEqual([]);
      expect(timeout).toHaveBeenCalledWith(120000);
      expect(fetch.mock.calls[0]![1]!.signal).toBeInstanceOf(AbortSignal);
    });

    it(`says ${provider} took too long when the signal fires`, async () => {
      vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(timeoutError())));
      await expect(secondRead(provider, 'k-test', 'model-x', text, report, PACKS)).rejects.toThrow(TOOK_TOO_LONG);
    });
  }

  it('sets the Anthropic client to two minutes and one retry', async () => {
    anthropic.create.mockResolvedValueOnce({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"problems":[]}' }] });
    await expect(secondRead('anthropic', 'k-test', 'model-x', text, report, PACKS)).resolves.toEqual([]);
    expect(anthropic.options.at(-1)).toMatchObject({ timeout: 120000, maxRetries: 1 });
  });

  it('says Anthropic took too long when the client times out', async () => {
    anthropic.create.mockRejectedValueOnce(Object.assign(new Error('Request timed out.'), { name: 'APIConnectionTimeoutError' }));
    await expect(secondRead('anthropic', 'k-test', 'model-x', text, report, PACKS)).rejects.toThrow(TOOK_TOO_LONG);
  });

  it('passes other failures through unchanged', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { message: 'Incorrect API key provided' } }), { status: 401 })));
    await expect(secondRead('openai', 'bad', 'model-x', text, report, PACKS)).rejects.toThrow('Incorrect API key provided');
  });
});
