import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as overview from '../app/api/admin/overview/route';
import { getDb } from '../db';
import { payments } from '../db/schema';
import { makeUser, req, startDb } from './helpers/db';

// Own DB, so the only payments are the ones below. The refund webhook moves a paid payment to refunded or partially_refunded.
let h: Awaited<ReturnType<typeof startDb>>;
beforeAll(async () => { h = await startDb(); });
afterAll(async () => { await h.dispose(); });
const ctx = { params: Promise.resolve({}) };
const get = async (cookie: string) => (await overview.GET(req('/api/admin/overview', { cookie }), ctx)).json();

describe('admin overview counts refunded payments (API-ADM-03 tester fix)', () => {
  it('refund rate, revenue and the paid step include refunded and partially_refunded payments; pending ones are left out', async () => {
    const a = await makeUser({ role: 'admin' });
    const u = await makeUser();
    const now = Date.now();
    const row = (id: string, status: string, amountMinor: number, refundedMinor: number) =>
      ({ id, userId: u.userId, provider: 'stub', amountMinor, refundedMinor, currency: 'usd', creditMicroUsd: amountMinor * 10_000, status, createdAt: now, completedAt: now }) as never;
    await getDb().insert(payments).values([
      row('pay-rf-full', 'refunded', 1000, 1000),
      row('pay-rf-part', 'partially_refunded', 2000, 500),
      row('pay-rf-none', 'paid', 1000, 0),
      row('pay-rf-pend', 'pending', 9000, 0),
    ]);
    const o = await get(a.cookie);
    expect(o.rates.refund).toBe(0.375); // (1000 + 500) / (1000 + 2000 + 1000)
    expect(o.revenueLast30DaysMinor).toBe(2500); // net of refunds: 0 + 1500 + 1000
    expect(o.funnel.paid).toBe(1);
  });

  it('a customer whose only payment was fully refunded still counts as paid in the funnel', async () => {
    const a = await makeUser({ role: 'admin' });
    const before = (await get(a.cookie)).funnel.paid;
    const v = await makeUser();
    const now = Date.now();
    await getDb().insert(payments).values({ id: 'pay-rf-only', userId: v.userId, provider: 'stub', amountMinor: 500, refundedMinor: 500, currency: 'usd', creditMicroUsd: 5_000_000, status: 'refunded', createdAt: now, completedAt: now } as never);
    expect((await get(a.cookie)).funnel.paid - before).toBe(1);
  });
});
