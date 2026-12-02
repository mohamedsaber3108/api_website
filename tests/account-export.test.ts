import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import * as route from '../app/api/account/export/route';
import { getDb } from '../db';
import { apiKeys, auditLogs, payments, supportTickets, ticketMessages, usageEvents } from '../db/schema';
import { makeUser, req, startDb } from './helpers/db';

// AI-14 gap: a customer downloads their own data; nothing secret, nothing of anyone else.
let h: Awaited<ReturnType<typeof startDb>>;
beforeAll(async () => { h = await startDb(); });
afterAll(async () => { await h.dispose(); });
const ctx = { params: Promise.resolve({}) };
const get = (cookie?: string) => route.GET(req('/api/account/export', { cookie }), ctx);

describe('GET /api/account/export', () => {
  it('needs a signed-in person', async () => {
    expect((await get()).status).toBe(401);
  });

  it('returns only the caller data, as a JSON download, with no secrets and no provider cost, and audits it', async () => {
    const u = await makeUser();
    const other = await makeUser();
    const now = Date.now();
    const db = getDb();
    await db.insert(apiKeys).values({ id: 'k-exp', userId: u.userId, name: 'prod', prefix: 'wsl_exp', hash: 'HASH-SECRET-VALUE', createdAt: now } as never);
    await db.insert(usageEvents).values([
      { id: 'ue-exp-1', userId: u.userId, model: 'm', inputTokens: 3, outputTokens: 4, costMicroUsd: 99, providerCostMicroUsd: 777_001, createdAt: now, requestId: 'rq-exp-1', status: 'ok' },
      { id: 'ue-exp-2', userId: other.userId, model: 'other-model', inputTokens: 1, outputTokens: 1, costMicroUsd: 1, createdAt: now, requestId: 'rq-exp-2', status: 'ok' },
    ] as never);
    await db.insert(payments).values({ id: 'pay-exp', userId: u.userId, provider: 'stub', providerSessionId: 'cs_SECRET', providerPaymentIntent: 'pi_SECRET', amountMinor: 500, currency: 'usd', creditMicroUsd: 5_000_000, status: 'paid', createdAt: now, completedAt: now } as never);
    await db.insert(supportTickets).values({ id: 't-exp', userId: u.userId, email: u.email, name: 'N', subject: 'Help', message: 'Hi', status: 'open', createdAt: now } as never);
    await db.insert(ticketMessages).values({ id: 'tm-exp', ticketId: 't-exp', authorRole: 'staff', authorName: 'Staff', body: 'Reply', createdAt: now } as never);
    const r = await get(u.cookie);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-disposition')).toContain('attachment; filename="wasl-my-data.json"');
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    const text = await r.text();
    const b = JSON.parse(text);
    expect(b.account.email).toBe(u.email);
    expect(b.apiKeys).toEqual([expect.objectContaining({ name: 'prod', prefix: 'wsl_exp' })]);
    expect(b.usage.rows).toHaveLength(1);
    expect(b.usage.rows[0]).toMatchObject({ model: 'm', costMicroUsd: 99 });
    expect(b.payments[0]).toMatchObject({ amountMinor: 500, status: 'paid' });
    expect(b.supportTickets[0]).toMatchObject({ subject: 'Help', messages: [expect.objectContaining({ body: 'Reply', authorRole: 'staff' })] });
    for (const bad of ['HASH-SECRET-VALUE', 'SECRET', 'providerCost', '777001', 'passwordHash', 'other-model', 'authorName']) expect(text, bad).not.toContain(bad);
    const rows = await db.select().from(auditLogs).where(eq(auditLogs.actorId, u.userId));
    expect(rows.some(x => x.action === 'account.exported')).toBe(true);
  });

  it('allows 3 exports an hour per account', async () => {
    const u = await makeUser();
    for (let i = 0; i < 3; i++) expect((await get(u.cookie)).status).toBe(200);
    expect((await get(u.cookie)).status).toBe(429);
  });
});
