import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as deliverRoute from '../app/api/admin/engines/deliver/route';
import * as enginesRoute from '../app/api/admin/engines/route';
import * as incidentsRoute from '../app/api/admin/incidents/route';
import { getDb } from '../db';
import { accounts, auditLogs, engineOutbox, incidents } from '../db/schema';
import { subscribe } from '../lib/engines/bus';
import { initEngines, resetEnginesForTests } from '../lib/engines/init';
import { deliverPending, enqueue, MAX_ATTEMPTS, setAutoDeliver } from '../lib/engines/outbox';
import { markError, markOk, register, status } from '../lib/engines/registry';
import { addLedgerEntry } from '../lib/server/ledger';
import { maybeEnqueueLowBalance } from '../lib/server/low-balance';
import { makeUser, req, startDb } from './helpers/db';

const ctx = { params: Promise.resolve({}) } as never;
const mk = (name: string) => ({ name, description: `${name} engine`, version: '1.0.0', enabled: true, setup() {} });

type Sent = { to: string[]; subject: string; text: string; html: string };
let h: Awaited<ReturnType<typeof startDb>>;
let sent: Sent[] = [];
const to = () => sent.flatMap(m => m.to);
const rows = () => getDb().select().from(engineOutbox);
const setPrefs = (userId: string, prefs: Record<string, unknown>) => getDb().update(accounts).set({ preferences: JSON.stringify(prefs) }).where(eq(accounts.userId, userId));

async function openIncident(cookie: string, severity = 'major') {
  const res = await incidentsRoute.POST(req('/api/admin/incidents', { method: 'POST', cookie, body: { title: 'Database slow', body: 'We are looking into it.', severity } }), ctx);
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
}

async function lowBalanceUser() {
  const u = await makeUser();
  await addLedgerEntry({ userId: u.userId, deltaMicroUsd: 1_500_000, type: 'topup', idempotencyKey: `t:${u.userId}` });
  await addLedgerEntry({ userId: u.userId, deltaMicroUsd: -600_000, type: 'usage', idempotencyKey: `u1:${u.userId}` });
  return u; // available 900_000, under the $1 default; a 600_000 charge took it there
}

beforeAll(async () => { h = await startDb(); });
afterAll(async () => { await h.dispose(); });
beforeEach(async () => {
  resetEnginesForTests();
  vi.spyOn(console, 'info').mockImplementation(() => {});
  initEngines();
  setAutoDeliver(false);
  await getDb().delete(engineOutbox);
  env.RESEND_API_KEY = 're_test_not_real';
  env.EMAIL_FROM = 'noreply@example.test';
  env.PUBLIC_BASE_URL = 'https://wasl.example';
  sent = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { body: string }) => {
    sent.push(JSON.parse(init.body) as Sent);
    return new Response('{}', { status: 200 });
  }));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  setAutoDeliver(true);
  for (const k of ['RESEND_API_KEY', 'EMAIL_FROM', 'PUBLIC_BASE_URL']) delete (env as Record<string, unknown>)[k];
});

describe('outbox', () => {
  it('writes the event row with its cause, ids only', async () => {
    const admin = await makeUser({ role: 'admin' });
    const id = await openIncident(admin.cookie);
    const [inc] = await getDb().select().from(incidents).where(eq(incidents.id, id));
    expect(inc).toBeDefined();
    const out = await rows();
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ event: 'incident.opened', processedAt: null, processedBy: null, attempts: 0, lastErrorCode: null });
    expect(JSON.parse(out[0]!.payloadJson)).toEqual({ incidentId: id, severity: 'major' });
    expect(out[0]!.payloadJson).not.toContain('Database slow');
    expect(sent).toHaveLength(0); // nothing is sent until delivery runs
  });

  it('deliver marks processed with the consumer name; a second run is a no-op', async () => {
    const admin = await makeUser({ role: 'admin' });
    await openIncident(admin.cookie);
    expect(await deliverPending()).toMatchObject({ processed: 1, failed: 0 });
    const [row] = await rows();
    expect(row).toMatchObject({ processedBy: 'notifications', attempts: 1, lastErrorCode: null });
    expect(row!.processedAt).not.toBeNull();
    const n = sent.length;
    expect(n).toBeGreaterThan(0);
    expect(await deliverPending()).toMatchObject({ claimed: 0, processed: 0 });
    expect(sent).toHaveLength(n);
  });

  it('a failing consumer does not block others and is tried at most MAX_ATTEMPTS times', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    register(mk('bad'));
    register(mk('good'));
    const bad = vi.fn(() => { throw new Error('boom secret-123'); });
    const good = vi.fn();
    subscribe('bad', 'incident.opened', bad);
    subscribe('good', 'incident.opened', good);
    await enqueue('incident.opened', { incidentId: 'none', severity: 'minor' });
    for (let i = 0; i < MAX_ATTEMPTS + 2; i++) await deliverPending();
    const [row] = await rows();
    expect(row).toMatchObject({ attempts: MAX_ATTEMPTS, processedAt: null, lastErrorCode: 'handler_failed' });
    expect(row!.processedBy?.split(',').sort()).toEqual(['good', 'notifications']);
    expect(bad).toHaveBeenCalledTimes(MAX_ATTEMPTS);
    expect(good).toHaveBeenCalledTimes(1); // finished once, not run again on retries
    expect(JSON.stringify(row)).not.toContain('secret-123');
  });

  it('a retry that succeeds processes the row and clears the engine last_error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    register(mk('flaky'));
    let fail = true;
    subscribe('flaky', 'incident.opened', () => { if (fail) throw new Error('x'); });
    await enqueue('incident.opened', { incidentId: 'none', severity: 'minor' });
    expect(await deliverPending()).toMatchObject({ failed: 1 });
    expect(status().engines.find(e => e.name === 'flaky')!.health.last_error).toBe('handler_failed:incident.opened');
    fail = false;
    expect(await deliverPending()).toMatchObject({ processed: 1 });
    expect(status().engines.find(e => e.name === 'flaky')!.health.last_error).toBeNull();
    const [row] = await rows();
    expect(row!.processedAt).not.toBeNull();
    expect(row!.lastErrorCode).toBeNull();
  });

  it('markOk clears last_error after a later success', () => {
    register(mk('e'));
    markError('e', 'handler_failed:x');
    expect(status().engines.find(e => e.name === 'e')!.health.last_error).toBe('handler_failed:x');
    markOk('e');
    expect(status().engines.find(e => e.name === 'e')!.health).toMatchObject({ last_error: null });
  });
});

describe('balance.dropped_low', () => {
  it('fires once per period and mails the user in their language', async () => {
    const u = await lowBalanceUser();
    await setPrefs(u.userId, { lang: 'en' });
    expect(await maybeEnqueueLowBalance(u.userId, 600_000)).toBe(true);
    // Another charge crosses again in the same month: the dedupe id means no second row.
    await addLedgerEntry({ userId: u.userId, deltaMicroUsd: -50_000, type: 'usage', idempotencyKey: `u2:${u.userId}` });
    expect(await maybeEnqueueLowBalance(u.userId, 600_000)).toBe(false);
    const out = (await rows()).filter(r => r.event === 'balance.dropped_low');
    expect(out).toHaveLength(1);
    expect(JSON.parse(out[0]!.payloadJson)).toMatchObject({ userId: u.userId, availableMicroUsd: 900_000, thresholdMicroUsd: 1_000_000 });
    await deliverPending();
    const mine = sent.filter(m => m.to.includes(u.email));
    expect(mine).toHaveLength(1);
    expect(mine[0]!.subject).toBe('Your Wasl AI balance is low');
    expect(mine[0]!.text).toContain('$0.9000');
    expect(mine[0]!.html).toContain('<html lang="en" dir="ltr">');
  });

  it('mails in Arabic when the user language is ar', async () => {
    const u = await lowBalanceUser();
    await setPrefs(u.userId, { lang: 'ar' });
    expect(await maybeEnqueueLowBalance(u.userId, 600_000)).toBe(true);
    await deliverPending();
    const mine = sent.filter(m => m.to.includes(u.email));
    expect(mine).toHaveLength(1);
    expect(mine[0]!.subject).toBe('رصيدك في وصل منخفض');
    expect(mine[0]!.html).toContain('<html lang="ar" dir="rtl">');
    expect(mine[0]!.html).toContain('<body dir="rtl"');
    expect(mine[0]!.text).toContain('$0.9000');
  });

  it('does not fire for a user who stays above the threshold', async () => {
    const u = await makeUser();
    await addLedgerEntry({ userId: u.userId, deltaMicroUsd: 5_000_000, type: 'topup', idempotencyKey: `t:${u.userId}` });
    await addLedgerEntry({ userId: u.userId, deltaMicroUsd: -100_000, type: 'usage', idempotencyKey: `u1:${u.userId}` });
    expect(await maybeEnqueueLowBalance(u.userId, 100_000)).toBe(false);
    expect(await rows()).toHaveLength(0);
  });
});

describe('incident.opened recipients and opt-out', () => {
  it('mails verified, active admins and super_admins only', async () => {
    const a = await makeUser({ role: 'admin' });
    const b = await makeUser({ role: 'super_admin' });
    const support = await makeUser({ role: 'support' });
    const customer = await makeUser({ role: 'customer' });
    const suspended = await makeUser({ role: 'admin', status: 'suspended' });
    const unverified = await makeUser({ role: 'admin', verified: false });
    await openIncident(a.cookie);
    await deliverPending();
    const got = to();
    expect(got).toEqual(expect.arrayContaining([a.email, b.email]));
    for (const x of [support, customer, suspended, unverified]) expect(got).not.toContain(x.email);
    const mail = sent.find(m => m.to.includes(a.email))!;
    expect(mail.subject).toContain('Database slow');
    expect(mail.html).toContain('lang="ar" dir="rtl"'); // no saved language: Arabic
    expect(mail.html).toContain('href="https://wasl.example/status"');
  });

  it('escapes the incident title and body in the mail HTML', async () => {
    const a = await makeUser({ role: 'admin' });
    const res = await incidentsRoute.POST(req('/api/admin/incidents', { method: 'POST', cookie: a.cookie, body: { title: '<script>x</script>', body: '<img src=x onerror=1>', severity: 'major' } }), ctx);
    expect(res.status).toBe(201);
    await deliverPending();
    const mail = sent.find(m => m.to.includes(a.email))!;
    expect(mail).toBeDefined();
    expect(mail.html).toContain('&lt;script&gt;x&lt;/script&gt;');
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&lt;img src=x onerror=1&gt;');
    expect(mail.html).not.toContain('<img src=x');
  });

  it('sends nothing to someone who opted out, and the row is still processed', async () => {
    const admin = await makeUser({ role: 'admin' });
    const quiet = await makeUser({ role: 'admin' });
    await setPrefs(quiet.userId, { notifyIncident: false });
    await openIncident(admin.cookie);
    const lowUser = await lowBalanceUser();
    await setPrefs(lowUser.userId, { notifyLowBalance: false });
    await maybeEnqueueLowBalance(lowUser.userId, 600_000);
    const r = await deliverPending();
    expect(r.failed).toBe(0);
    expect(to()).toContain(admin.email);
    expect(to()).not.toContain(quiet.email);
    expect(to()).not.toContain(lowUser.email);
    expect((await rows()).every(x => x.processedAt !== null)).toBe(true);
  });
});

describe('staff routes', () => {
  const post = (cookie?: string, origin?: boolean) => deliverRoute.POST(req('/api/admin/engines/deliver', { method: 'POST', cookie, body: {}, origin }), ctx);

  it('POST /api/admin/engines/deliver: 401, 403 customer, 403 support, 403 mfa_required, 403 origin, 200 admin with audit', async () => {
    expect((await post()).status).toBe(401);
    const customer = await makeUser({ role: 'customer' });
    expect((await post(customer.cookie)).status).toBe(403);
    const support = await makeUser({ role: 'support' });
    const rs = await post(support.cookie);
    expect(rs.status).toBe(403);
    expect(((await rs.json()) as { code: string }).code).toBe('forbidden');
    const noMfa = await makeUser({ role: 'admin', mfaVerifiedAt: null });
    const rm = await post(noMfa.cookie);
    expect(rm.status).toBe(403);
    expect(((await rm.json()) as { code: string }).code).toBe('mfa_required');
    const admin = await makeUser({ role: 'admin' });
    const ro = await post(admin.cookie, false);
    expect(ro.status).toBe(403);
    expect(((await ro.json()) as { code: string }).code).toBe('invalid_origin');
    const ok = await post(admin.cookie);
    expect(ok.status).toBe(200);
    expect(Object.keys(await ok.json()).sort()).toEqual(['claimed', 'failed', 'processed']);
    const [a] = await getDb().select().from(auditLogs).where(eq(auditLogs.action, 'admin.engines_delivered'));
    expect(a).toBeDefined();
  });

  it('GET /api/admin/engines: staff without MFA get 403 mfa_required', async () => {
    for (const role of ['support', 'admin']) {
      const u = await makeUser({ role, mfaVerifiedAt: null });
      const res = await enginesRoute.GET(req('/api/admin/engines', { cookie: u.cookie }), ctx);
      expect(res.status).toBe(403);
      expect(((await res.json()) as { code: string }).code).toBe('mfa_required');
    }
  });
});
