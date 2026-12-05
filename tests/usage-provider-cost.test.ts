import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as account from '../app/api/account/usage/route';
import * as admin from '../app/api/admin/usage/route';
import { getDb } from '../db';
import { usageEvents } from '../db/schema';
import { usageSummary } from '../lib/server/usage';
import { makeUser, req, startDb } from './helpers/db';

// A customer must never see our provider cost (it gives away the platform margin). Admins still do.
let h: Awaited<ReturnType<typeof startDb>>;
beforeAll(async () => { h = await startDb(); });
afterAll(async () => { await h.dispose(); });
const ctx = { params: Promise.resolve({}) };

describe('usage summary: provider cost is staff-only', () => {
  it('GET /api/account/usage has no provider cost anywhere; GET /api/admin/usage keeps it', async () => {
    const u = await makeUser();
    const a = await makeUser({ role: 'admin' });
    await getDb().insert(usageEvents).values({ id: 'ue-pc-1', userId: u.userId, model: 'm', inputTokens: 10, outputTokens: 5, costMicroUsd: 1200, providerCostMicroUsd: 987_654, createdAt: Date.now(), requestId: 'rq-pc-1', status: 'ok' } as never);
    const mine = await (await account.GET(req('/api/account/usage', { cookie: u.cookie }), ctx)).json();
    expect(mine.totals).toMatchObject({ requests: 1, costMicroUsd: 1200 });
    expect(JSON.stringify(mine)).not.toMatch(/providerCost|987654/);
    const staff = await (await admin.GET(req('/api/admin/usage', { cookie: a.cookie }), ctx)).json();
    expect(Number(staff.totals.providerCostMicroUsd)).toBeGreaterThanOrEqual(987_654);
  });

  it('usageSummary itself drops provider cost for any per-user call and keeps it for the platform view', async () => {
    const u = await makeUser();
    await getDb().insert(usageEvents).values({ id: 'ue-pc-2', userId: u.userId, model: 'm', inputTokens: 1, outputTokens: 1, costMicroUsd: 10, providerCostMicroUsd: 7, createdAt: Date.now(), requestId: 'rq-pc-2', status: 'ok' } as never);
    const mine = await usageSummary(u.userId, 30);
    expect(mine.totals).not.toHaveProperty('providerCostMicroUsd');
    expect(JSON.stringify(mine)).not.toMatch(/providerCost/);
    const all = await usageSummary(null, 30);
    expect(all.totals).toHaveProperty('providerCostMicroUsd');
  });
});
