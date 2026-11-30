import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as route from '../app/api/admin/payments/route';
import { getDb } from '../db';
import { payments } from '../db/schema';
import { sectionsFor } from '../lib/admin-nav';
import { makeUser, req, startDb } from './helpers/db';

// AD-10 / O19-11d: admin payments, read-only.
let h: Awaited<ReturnType<typeof startDb>>;
beforeAll(async () => { h = await startDb(); });
afterAll(async () => { await h.dispose(); });
const ctx = { params: Promise.resolve({}) };
const get = (cookie: string, q = '') => route.GET(req('/api/admin/payments' + q, { cookie }), ctx);
const row = (id: string, userId: string, status: string, provider = 'stub', createdAt = Date.now()) =>
  ({ id, userId, provider, providerSessionId: 'cs_SECRET_' + id, providerPaymentIntent: 'pi_SECRET_' + id, amountMinor: 1000, currency: 'usd', creditMicroUsd: 10_000_000, refundedMinor: status === 'partially_refunded' ? 250 : 0, status, createdAt, completedAt: status === 'pending' ? null : createdAt }) as never;

describe('admin payments (AD-10)', () => {
  it('admin and super_admin only: support and customers are refused', async () => {
    const support = await makeUser({ role: 'support' });
    const customer = await makeUser();
    expect((await get(support.cookie)).status).toBe(403);
    expect((await get(customer.cookie)).status).toBe(403);
    expect(sectionsFor('admin').map(s => s.id)).toContain('payments');
    expect(sectionsFor('support').map(s => s.id)).not.toContain('payments');
  });

  it('lists newest first with the customer, never the provider session or intent ids, and flags stub rows as test data', async () => {
    const a = await makeUser({ role: 'admin' });
    const u = await makeUser();
    const t = Date.now();
    await getDb().insert(payments).values([row('pay-ad10-1', u.userId, 'paid', 'stub', t - 2000), row('pay-ad10-2', u.userId, 'partially_refunded', 'stripe', t - 1000), row('pay-ad10-3', u.userId, 'pending', 'stub', t)]);
    const r = await get(a.cookie);
    expect(r.status).toBe(200);
    const b = await r.json();
    const mine = b.payments.filter((p: { userId: string }) => p.userId === u.userId);
    expect(mine.map((p: { id: string }) => p.id)).toEqual(['pay-ad10-3', 'pay-ad10-2', 'pay-ad10-1']);
    expect(mine[1]).toMatchObject({ email: u.email, status: 'partially_refunded', refundedMinor: 250, test: false, provider: 'stripe' });
    expect(mine[0].test).toBe(true);
    expect(JSON.stringify(b)).not.toContain('SECRET');
    expect(Object.keys(b.payments[0])).not.toContain('completedAt'); // unused by the tab, so not sent
    expect(b.counts).toMatchObject({ paid: expect.any(Number), pending: expect.any(Number), partially_refunded: expect.any(Number) });
    expect(b.counts.partially_refunded).toBeGreaterThanOrEqual(1);
    expect(b.testCounts.pending).toBeGreaterThanOrEqual(1);
    expect(b.period.days).toBe(30);
  });

  it('filters by status and refuses an unknown status', async () => {
    const a = await makeUser({ role: 'admin' });
    const u = await makeUser();
    await getDb().insert(payments).values(row('pay-ad10-f1', u.userId, 'pending'));
    const b = await (await get(a.cookie, '?status=pending')).json();
    expect(b.payments.length).toBeGreaterThan(0);
    expect(b.payments.every((p: { status: string }) => p.status === 'pending')).toBe(true);
    expect((await get(a.cookie, '?status=anything')).status).toBe(400);
  });

  it('is read-only: the route exports GET only and the tab has no write call', () => {
    expect(Object.keys(route).filter(k => /^(GET|POST|PUT|PATCH|DELETE)$/.test(k))).toEqual(['GET']);
    const admin = readFileSync(path.resolve(__dirname, '../components/admin.tsx'), 'utf8');
    const tab = admin.slice(admin.indexOf('function PaymentsTab'), admin.indexOf('/** AD-07 / O19-11c: read-only roles catalogue.'));
    expect(tab.length).toBeGreaterThan(100);
    expect(tab).not.toMatch(/method: '(POST|PUT|PATCH|DELETE)'/);
    expect(tab).toContain("tr('للقراءة فقط: لا تعديل ولا استرداد من هنا.', 'Read-only: no change or refund from here.')");
  });

  it('counts real and stub rows apart, and only the last 30 days', async () => {
    const a = await makeUser({ role: 'admin' });
    const before = await (await get(a.cookie)).json();
    const u = await makeUser();
    const old = Date.now() - 40 * 86_400_000;
    await getDb().insert(payments).values([row('pay-ad10-c1', u.userId, 'failed', 'stripe'), row('pay-ad10-c2', u.userId, 'failed', 'stub'), row('pay-ad10-c3', u.userId, 'failed', 'stripe', old)]);
    const after = await (await get(a.cookie)).json();
    expect(after.counts.failed - before.counts.failed).toBe(1);
    expect(after.testCounts.failed - before.testCounts.failed).toBe(1);
  });

  it('pages with limit and before: nextBefore leads to the next older rows, without repeats', async () => {
    const a = await makeUser({ role: 'admin' });
    const u = await makeUser();
    const t = Date.now() + 60_000; // newer than every other row in this file
    await getDb().insert(payments).values([0, 1, 2, 3].map(i => row('pay-ad10-p' + i, u.userId, 'paid', 'stub', t - i * 1000)));
    const p1 = await (await get(a.cookie, '?limit=2')).json();
    expect(p1.payments.map((p: { id: string }) => p.id)).toEqual(['pay-ad10-p0', 'pay-ad10-p1']);
    expect(p1.nextBefore).toBe(t - 1000);
    const p2 = await (await get(a.cookie, '?limit=2&before=' + p1.nextBefore)).json();
    expect(p2.payments.map((p: { id: string }) => p.id)).toEqual(['pay-ad10-p2', 'pay-ad10-p3']);
    expect((await get(a.cookie, '?limit=500')).status).toBe(400);
  });

  it('says No payments yet when the filter is All, credit shows in the page language, and the comment names the real billing gate', () => {
    const admin = readFileSync(path.resolve(__dirname, '../components/admin.tsx'), 'utf8');
    const tab = admin.slice(admin.indexOf('/** AD-10 / O19-11d'), admin.indexOf('/** AD-07 / O19-11c: read-only roles catalogue.'));
    expect(tab).toContain("emptyText={status ? tr('لا توجد مدفوعات بهذه الحالة.', 'No payments with this status.') : tr('لا توجد مدفوعات بعد.', 'No payments yet.')}");
    expect(tab).toContain("fmtAmount(Math.round(p.creditMicroUsd / 10_000), 'USD', lang)");
    expect(tab).not.toContain('usd(p.creditMicroUsd)');
    expect(tab).toContain('PAYMENT_PROVIDER plus the Stripe keys');
    expect(tab).not.toContain('PAYMENTS_ENABLED');
  });
});
