import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { getDb } from '../db';
import { engineOutbox, usageEvents } from '../db/schema';
import { setAutoDeliver } from '../lib/engines/outbox';
import { newChatContext, parseChatRequest, runChat } from '../lib/server/gateway';
import { addLedgerEntry, getBalanceMicroUsd } from '../lib/server/ledger';
import { makeUser, startDb } from './helpers/db';

// The real check runs unless a test flips this. When set, the check throws (it normally never does).
const state = vi.hoisted(() => ({ fail: false }));
vi.mock('../lib/server/low-balance', async importOriginal => {
  const real = await importOriginal<typeof import('../lib/server/low-balance')>();
  return {
    ...real,
    maybeEnqueueLowBalance: (...args: Parameters<typeof real.maybeEnqueueLowBalance>) => (state.fail ? Promise.reject(new Error('low balance boom')) : real.maybeEnqueueLowBalance(...args)),
  };
});

const MODEL = 'minimax/minimax-m3.1-flash';
let h: Awaited<ReturnType<typeof startDb>>;
const providerReply = { id: 'gen-1', provider: 'X', choices: [{ message: { role: 'assistant', content: 'hi' } }], usage: { prompt_tokens: 10, completion_tokens: 10, cost: 0.001 } };
const body = () => ({ model: MODEL, messages: [{ role: 'user', content: 'hello' }], max_tokens: 4000 });

beforeAll(async () => { h = await startDb(); });
afterAll(async () => { await h.dispose(); });
beforeEach(() => {
  state.fail = false;
  setAutoDeliver(false);
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (String(url).startsWith('https://openrouter.ai/api/v1/chat/completions')) return Response.json(providerReply);
    throw new Error('network disabled in tests: ' + url);
  }));
  env.INFERENCE_ENABLED = 'true';
  env.OPENROUTER_API_KEY = 'sk-or-not-a-real-key';
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  setAutoDeliver(true);
  for (const k of ['INFERENCE_ENABLED', 'OPENROUTER_API_KEY']) delete (env as Record<string, unknown>)[k];
});

// Provider cost 1000 micro -> charge 1200. Funding 1_000_500 leaves 999_300: under the $1 default, and 999_300 + 1200 >= $1, so this charge crossed it.
async function nearThreshold() {
  const u = await makeUser();
  await addLedgerEntry({ userId: u.userId, deltaMicroUsd: 1_000_500, type: 'topup', idempotencyKey: `fund:${u.userId}` });
  return u;
}
const lowRows = async (userId: string) => (await getDb().select().from(engineOutbox)).filter(r => r.event === 'balance.dropped_low' && r.payloadJson.includes(userId));

describe('gateway charge -> low balance hook', () => {
  it('enqueues balance.dropped_low when the charge takes the balance under the threshold', async () => {
    const u = await nearThreshold();
    const ctx = newChatContext(u.userId, null, 'api');
    const res = await runChat(ctx, parseChatRequest(body()));
    expect(res.status).toBe(200);
    expect(await getBalanceMicroUsd(u.userId)).toBe(1_000_500 - 1200);
    const out = await lowRows(u.userId);
    expect(out).toHaveLength(1);
    expect(JSON.parse(out[0]!.payloadJson)).toMatchObject({ userId: u.userId, availableMicroUsd: 999_300, thresholdMicroUsd: 1_000_000 });
  });

  it('does not enqueue when the balance stays above the threshold', async () => {
    const u = await makeUser();
    await addLedgerEntry({ userId: u.userId, deltaMicroUsd: 10_000_000, type: 'topup', idempotencyKey: `fund:${u.userId}` });
    await runChat(newChatContext(u.userId, null, 'api'), parseChatRequest(body()));
    expect(await lowRows(u.userId)).toHaveLength(0);
  });

  it('a failing low-balance check does not fail the charge: usage row and ledger entry exist', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    state.fail = true;
    const u = await nearThreshold();
    const ctx = newChatContext(u.userId, null, 'api');
    const res = await runChat(ctx, parseChatRequest(body()));
    expect(res.status).toBe(200);
    expect(Math.round(((await res.json()) as { wasl: { charged_usd: number } }).wasl.charged_usd * 1e6)).toBe(1200);
    const [ev] = await getDb().select().from(usageEvents).where(eq(usageEvents.requestId, ctx.requestId));
    expect(ev).toMatchObject({ costMicroUsd: 1200, status: 'ok' });
    expect(await getBalanceMicroUsd(u.userId)).toBe(1_000_500 - 1200);
    expect(await lowRows(u.userId)).toHaveLength(0);
  });
});
