import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import * as overview from '../app/api/admin/overview/route';
import { funnelSteps } from '../components/admin';
import { getDb } from '../db';
import { accounts, apiKeys, payments, usageEvents } from '../db/schema';
import { makeUser, req, startDb } from './helpers/db';

let h: Awaited<ReturnType<typeof startDb>>;
beforeAll(async () => { h = await startDb(); });
afterAll(async () => { await h.dispose(); });
const ctx = { params: Promise.resolve({}) };
const get = async (cookie: string) => (await overview.GET(req('/api/admin/overview', { cookie }), ctx)).json();

describe('admin overview funnel and rates (API-ADM-03)', () => {
  it('a fresh DB gives null rates (shown as a dash), never a made-up 0', async () => {
    const a = await makeUser({ role: 'admin' });
    const o = await get(a.cookie);
    expect(o.period).toMatchObject({ days: 30 });
    expect(o.rates).toEqual({ refund: null, callFailure: null });
    expect(o.funnel.registered).toBeGreaterThanOrEqual(1);
  });

  it('counts each funnel step for the cohort and the refund and failure rates', async () => {
    const a = await makeUser({ role: 'admin' });
    const before = (await get(a.cookie)).funnel;
    const u = await makeUser();
    const db = getDb();
    const now = Date.now();
    await db.update(accounts).set({ emailVerifiedAt: now }).where(eq(accounts.userId, u.userId));
    await db.insert(apiKeys).values({ id: 'k-ov', userId: u.userId, name: 'k', prefix: 'wsl_ov', hash: 'h-ov', createdAt: now } as never);
    await db.insert(usageEvents).values([
      { id: 'ue-ov-1', userId: u.userId, model: 'm', inputTokens: 1, outputTokens: 1, costMicroUsd: 1, createdAt: now, requestId: 'rq-ov-1', status: 'ok' },
      { id: 'ue-ov-2', userId: u.userId, model: 'm', inputTokens: 1, outputTokens: 1, costMicroUsd: 1, createdAt: now, requestId: 'rq-ov-2', status: 'error' },
    ]);
    await db.insert(payments).values({ id: 'pay-ov', userId: u.userId, provider: 'stub', amountMinor: 1000, refundedMinor: 250, currency: 'usd', creditMicroUsd: 10_000_000, status: 'paid', createdAt: now, completedAt: now } as never);
    const o = await get(a.cookie);
    expect(o.funnel.registered - before.registered).toBe(1);
    expect(o.funnel.verified - before.verified).toBeGreaterThanOrEqual(1);
    expect(o.funnel.withKey - before.withKey).toBe(1);
    expect(o.funnel.firstCall - before.firstCall).toBe(1);
    expect(o.funnel.paid - before.paid).toBe(1);
    expect(o.rates.refund).toBe(0.25);
    expect(o.rates.callFailure).toBe(0.5);
  });

  it('every funnel step has a label and a definition in both languages', () => {
    const f = { registered: 5, verified: 4, withKey: 3, firstCall: 2, paid: 1 };
    const en = funnelSteps(f, (_a, e) => e);
    const ar = funnelSteps(f, a => a);
    expect(en.map(s => s.id)).toEqual(['registered', 'verified', 'withKey', 'firstCall', 'paid']);
    for (const s of [...en, ...ar]) { expect(s.label.length).toBeGreaterThan(0); expect(s.def.length).toBeGreaterThan(0); }
    expect(ar.every(s => !/[A-Za-z]/.test((s.label + s.def).replace('API', '')))).toBe(true); // the product word API stays Latin
  });
});
