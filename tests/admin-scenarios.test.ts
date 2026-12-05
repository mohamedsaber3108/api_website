import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from 'cloudflare:workers';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { and, eq } from 'drizzle-orm';
import { getDb } from '../db';
import { accounts, apiKeys, auditLogs, invoices, supportTickets } from '../db/schema';
import { makeUser, req, startDb } from './helpers/db';
import * as ticketRoute from '../app/api/support/tickets/[id]/route';
import * as invoiceRoute from '../app/api/billing/invoices/[id]/route';
import * as keysRoute from '../app/api/account/keys/route';
import * as userRoute from '../app/api/admin/users/[id]/route';

/**
 * TE-10: admin acceptance scenarios (SPEC 18.2, S-01..S-14) that apply to api, in one file.
 * S-01 no login: every admin route method answers 401.
 * S-02 a customer who knows the admin URLs gets 403 from every admin route method; a suspended admin gets 401.
 * S-04 object id tampering: another account's ticket, invoice or key is not readable or changeable.
 * S-06 self-escalation and admin changes: own role refused, admin cannot promote or touch admins (each audited); support cannot change users.
 * Not in this file:
 *   S-03 product admin isolation: api is one product, no product admins.
 *   S-05 custom role grant and revoke: no custom roles; fixed roles match the server in admin-roles.test.ts.
 *   S-07 export by read-only user: audit export rules in audit-export.test.ts.
 *   S-08 landing edit, S-09 slug change, S-13 plugins: no such feature in api.
 *   S-10 temporary feature grant: no such feature yet.
 *   S-11 AR/EN, themes, mobile, keyboard: browser checks, not unit tests.
 *   S-12 failing query shows an error, not zero: admin-state.test.ts.
 *   S-14 user deletion with invoices: account delete keeps invoices; no contracts in api.
 */
let h: Awaited<ReturnType<typeof startDb>>;
// The admin AI kill switch answers 503 before any login check, so turn it on to test the login check behind it.
beforeAll(async () => { h = await startDb(); env.ADMIN_AI_ENABLED = 'true'; });
afterAll(async () => { delete (env as Record<string, unknown>).ADMIN_AI_ENABLED; await h.dispose(); });

const root = join(__dirname, '..');
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
type Handler = (r: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(n => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? routeFiles(p) : n === 'route.ts' ? [p] : [];
  });
}

async function adminHandlers() {
  const out: { name: string; method: string; path: string; fn: Handler }[] = [];
  for (const file of routeFiles(join(root, 'app/api/admin'))) {
    const mod = (await import(file)) as Record<string, unknown>;
    const rel = relative(join(root, 'app'), file).replace(/\/route\.ts$/, '');
    const path = '/' + rel.replace(/\[([^\]]+)\]/g, 'x');
    for (const m of METHODS) if (typeof mod[m] === 'function') out.push({ name: `${m} /${rel}`, method: m, path, fn: mod[m] as Handler });
  }
  return out;
}
const ctx = { params: Promise.resolve({ id: 'x', name: 'x' }) };
const call = (hd: { method: string; path: string; fn: Handler }, cookie?: string) =>
  hd.fn(req(hd.path, { method: hd.method, cookie, body: hd.method === 'GET' ? undefined : {} }), ctx);

describe('S-01 and S-02: admin API is closed to everyone but staff', () => {
  it('finds exactly the admin routes and methods we expect (a new or removed one must update this list)', async () => {
    expect((await adminHandlers()).map(h => h.name).sort()).toEqual([
      'POST /api/admin/ai/tools/[name]', 'GET /api/admin/ai/tools', 'GET /api/admin/audit', 'POST /api/admin/engines/deliver', 'GET /api/admin/engines',
      'GET /api/admin/incidents', 'POST /api/admin/incidents', 'PATCH /api/admin/incidents', 'GET /api/admin/models', 'PUT /api/admin/models',
      'GET /api/admin/overview', 'GET /api/admin/payments', 'GET /api/admin/prices', 'PUT /api/admin/prices', 'POST /api/admin/requests/[id]',
      'GET /api/admin/requests', 'GET /api/admin/settings', 'POST /api/admin/settings', 'GET /api/admin/tickets/[id]', 'POST /api/admin/tickets/[id]',
      'PATCH /api/admin/tickets/[id]', 'GET /api/admin/tickets', 'GET /api/admin/usage', 'POST /api/admin/users/[id]/credits', 'PATCH /api/admin/users/[id]',
      'GET /api/admin/users',
    ].sort());
  });
  it('S-01: every admin route method answers 401 without a session', async () => {
    for (const hd of await adminHandlers()) expect((await call(hd)).status, hd.name).toBe(401);
  });
  it('S-02: every admin route method answers 403 to a signed-in customer', async () => {
    const u = await makeUser();
    for (const hd of await adminHandlers()) expect((await call(hd, u.cookie)).status, hd.name).toBe(403);
  });
  it('S-02: a suspended admin is treated as signed out', async () => {
    const a = await makeUser({ role: 'admin', status: 'suspended' });
    for (const hd of await adminHandlers()) expect((await call(hd, a.cookie)).status, hd.name).toBe(401);
  });
});

describe('S-04: object id tampering', () => {
  it('a customer cannot read or reply to another account ticket', async () => {
    const [a, b] = [await makeUser(), await makeUser()];
    await getDb().insert(supportTickets).values({ id: 't-s04', userId: b.userId, email: b.email, name: 'B', subject: 'B only', message: 'secret', status: 'open', createdAt: Date.now() } as never);
    const p = { params: Promise.resolve({ id: 't-s04' }) };
    const read = await ticketRoute.GET(req('/api/support/tickets/t-s04', { cookie: a.cookie }), p);
    expect(read.status).toBe(404);
    expect(await read.text()).not.toContain('B only');
    expect((await ticketRoute.POST(req('/api/support/tickets/t-s04', { method: 'POST', cookie: a.cookie, body: { body: 'hello there' } }), p)).status).toBe(404);
    expect((await ticketRoute.GET(req('/api/support/tickets/t-s04', { cookie: b.cookie }), p)).status).toBe(200); // the owner can
  });
  it('a customer cannot open another account invoice', async () => {
    const [a, b] = [await makeUser(), await makeUser()];
    await getDb().insert(invoices).values({ id: 'inv-s04', number: 'W-S04', userId: b.userId, amountMinor: 500, currency: 'usd', description: 'B credits', issuedAt: Date.now() });
    const r = await invoiceRoute.GET(req('/api/billing/invoices/inv-s04', { cookie: a.cookie }), { params: Promise.resolve({ id: 'inv-s04' }) });
    expect(r.status).toBe(404);
    expect(await r.text()).not.toContain('W-S04');
    const own = await invoiceRoute.GET(req('/api/billing/invoices/inv-s04', { cookie: b.cookie }), { params: Promise.resolve({ id: 'inv-s04' }) });
    expect(own.status).toBe(200); // the owner can
    expect(await own.text()).toContain('W-S04');
  });
  it('a customer cannot revoke another account key', async () => {
    const [a, b] = [await makeUser(), await makeUser()];
    await getDb().insert(apiKeys).values({ id: 'k-s04', userId: b.userId, name: 'b', prefix: 'wsl_s04', hash: 'h-s04', createdAt: Date.now() } as never);
    const r = await keysRoute.DELETE(req('/api/account/keys', { method: 'DELETE', cookie: a.cookie, body: { id: 'k-s04' } }), { params: Promise.resolve({}) });
    expect(await r.json()).toEqual({ revoked: false });
    const [k] = await getDb().select({ revokedAt: apiKeys.revokedAt }).from(apiKeys).where(eq(apiKeys.id, 'k-s04'));
    expect(k.revokedAt).toBeNull();
    const own = await keysRoute.DELETE(req('/api/account/keys', { method: 'DELETE', cookie: b.cookie, body: { id: 'k-s04' } }), { params: Promise.resolve({}) });
    expect(await own.json()).toEqual({ revoked: true }); // the owner can
  });
});

describe('S-06: self-escalation and admin changes are blocked and audited', () => {
  const patch = (cookie: string, id: string, body: unknown) => userRoute.PATCH(req(`/api/admin/users/${id}`, { method: 'PATCH', cookie, body }), { params: Promise.resolve({ id }) });
  const denied = async (actor: string, target: string) =>
    (await getDb().select().from(auditLogs).where(and(eq(auditLogs.actorId, actor), eq(auditLogs.action, 'admin.user_update_denied'), eq(auditLogs.targetId, target)))).length;
  const roleOf = async (id: string) => (await getDb().select({ role: accounts.role }).from(accounts).where(eq(accounts.userId, id)))[0].role;

  it('an admin cannot change their own role', async () => {
    const a = await makeUser({ role: 'admin' });
    const r = await patch(a.cookie, a.userId, { role: 'super_admin', reason: 'self' });
    expect(r.status).toBe(400);
    expect(await roleOf(a.userId)).toBe('admin');
    expect(await denied(a.userId, a.userId)).toBe(1);
  });
  it('a super admin cannot change their own role either (so the last one cannot remove themselves)', async () => {
    const s = await makeUser({ role: 'super_admin' });
    expect((await patch(s.cookie, s.userId, { role: 'customer' })).status).toBe(400);
    expect(await roleOf(s.userId)).toBe('super_admin');
    expect(await denied(s.userId, s.userId)).toBe(1);
  });
  it('an admin cannot promote anyone to admin, or demote a super admin', async () => {
    const a = await makeUser({ role: 'admin' });
    const c = await makeUser();
    const s = await makeUser({ role: 'super_admin' });
    expect((await patch(a.cookie, c.userId, { role: 'admin', reason: 'try it' })).status).toBe(403);
    expect((await patch(a.cookie, s.userId, { role: 'customer' })).status).toBe(403);
    expect(await roleOf(c.userId)).toBe('customer');
    expect(await roleOf(s.userId)).toBe('super_admin');
    expect(await denied(a.userId, c.userId)).toBe(1);
    expect(await denied(a.userId, s.userId)).toBe(1);
  });
  it('support cannot change any user', async () => {
    const sp = await makeUser({ role: 'support' });
    const c = await makeUser();
    expect((await patch(sp.cookie, c.userId, { status: 'suspended', reason: 'nope' })).status).toBe(403);
    const [row] = await getDb().select({ status: accounts.status }).from(accounts).where(eq(accounts.userId, c.userId));
    expect(row.status).toBe('active');
  });
});
