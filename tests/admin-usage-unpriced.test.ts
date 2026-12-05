import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as admin from '../app/api/admin/usage/route';
import { getDb } from '../db';
import { usageEvents } from '../db/schema';
import { makeUser, req, startDb } from './helpers/db';

// PR 60 judges: rows with NULL provider cost lift the margin; the Usage tab must say so.
let h: Awaited<ReturnType<typeof startDb>>;
beforeAll(async () => { h = await startDb(); });
afterAll(async () => { await h.dispose(); });
const ctx = { params: Promise.resolve({}) };
const ev = (id: string, userId: string, cost: number, provider: number | null) =>
  ({ id, userId, model: 'm', inputTokens: 1, outputTokens: 1, costMicroUsd: cost, providerCostMicroUsd: provider, createdAt: Date.now(), requestId: 'rq-' + id, status: 'ok' }) as never;

describe('admin usage: calls with no provider cost', () => {
  it('counts calls with NULL provider cost and their billing; priced rows do not count', async () => {
    const a = await makeUser({ role: 'admin' });
    const u = await makeUser();
    const old = { ...(ev('up-5', u.userId, 300, null) as object), createdAt: Date.now() - 40 * 86_400_000 } as never;
    await getDb().insert(usageEvents).values([ev('up-1', u.userId, 500, null), ev('up-2', u.userId, 700, null), ev('up-3', u.userId, 900, 800), ev('up-4', u.userId, 100, 0), old]);
    const b = await (await admin.GET(req('/api/admin/usage', { cookie: a.cookie }), ctx)).json();
    expect(b.unpriced).toEqual({ requests: 2, costMicroUsd: 1200 });
    expect(Number(b.totals.requests)).toBe(4); // the 40-day-old row is outside the 30-day period; a real cost of 0 is priced
  });

  it('the tab says the margin is higher than the real one when such calls exist', () => {
    const src = readFileSync(path.resolve(__dirname, '../components/admin.tsx'), 'utf8');
    expect(src).toContain("'. The margin is higher than the real one by their cost.'");
    expect(src).toContain('<bdi dir="ltr">{n(ur.data.unpriced.requests)}</bdi>');
    expect(src).toContain('ur.data.unpriced.requests > 0');
  });
});
