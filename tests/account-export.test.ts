import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import * as route from '../app/api/account/export/route';
import { getDb } from '../db';
import { accounts, apiKeys, auditLogs, payments, supportTickets, ticketMessages, usageEvents } from '../db/schema';
import { makeUser, req, startDb } from './helpers/db';

// AI-14 gap: a customer downloads their own data; nothing secret, nothing of anyone else.
let h: Awaited<ReturnType<typeof startDb>>;
beforeAll(async () => { h = await startDb(); });
afterAll(async () => { await h.dispose(); });
const ctx = { params: Promise.resolve({}) };
const get = (cookie?: string, headers?: Record<string, string>) => route.GET(req('/api/account/export', { cookie, headers }), ctx);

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

  it('refuses a deleted account', async () => {
    const u = await makeUser({ status: 'deleted' });
    expect((await get(u.cookie)).status).toBe(401);
  });

  it('leaves out tickets with the same e-mail but another or no account', async () => {
    const u = await makeUser();
    const other = await makeUser();
    const now = Date.now();
    await getDb().insert(supportTickets).values([
      { id: 't-exp-mine', userId: u.userId, email: u.email, name: 'N', subject: 'Mine', message: 'a', status: 'open', createdAt: now },
      { id: 't-exp-other', userId: other.userId, email: u.email, name: 'N', subject: 'OtherAccount', message: 'b', status: 'open', createdAt: now },
      { id: 't-exp-anon', userId: null, email: u.email, name: 'N', subject: 'NoAccount', message: 'c', status: 'open', createdAt: now },
    ] as never);
    const text = await (await get(u.cookie)).text();
    const b = JSON.parse(text);
    expect(b.supportTickets.map((t: { subject: string }) => t.subject)).toEqual(['Mine']);
    expect(text).not.toMatch(/"ip"/i);
    expect(text).not.toContain('"id"');
  });

  it('marks usage as truncated only at the row limit', async () => {
    const u = await makeUser();
    const db = getDb();
    const now = Date.now();
    expect(JSON.parse(await (await get(u.cookie)).text()).usage.truncated).toBe(false);
    // D1 caps bound parameters per statement, so build the rows in SQL.
    await db.run(sql`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${route.EXPORT_USAGE_LIMIT})
      INSERT INTO usage_events (id, user_id, model, input_tokens, output_tokens, cost_micro_usd, created_at, request_id, status)
      SELECT 'ue-tr-' || i, ${u.userId}, 'm', 1, 1, 1, ${now}, 'rq-tr-' || i, 'ok' FROM n`);
    const b = JSON.parse(await (await get(u.cookie)).text());
    expect(b.usage.rows).toHaveLength(route.EXPORT_USAGE_LIMIT);
    expect(b.usage.truncated).toBe(true);
  }, 120_000);

  it('survives unreadable stored preferences', async () => {
    const u = await makeUser();
    await getDb().update(accounts).set({ preferences: '{not json' }).where(eq(accounts.userId, u.userId));
    const r = await get(u.cookie);
    expect(r.status).toBe(200);
    expect(JSON.parse(await r.text()).account.preferences).toEqual({ unreadable: '{not json' });
  });

  it('refuses a cross-site request before spending the quota, and sends nosniff', async () => {
    const u = await makeUser();
    for (let i = 0; i < 4; i++) expect((await get(u.cookie, { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    const r = await get(u.cookie, { 'sec-fetch-site': 'same-origin' });
    expect(r.status).toBe(200);
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
  });
});
