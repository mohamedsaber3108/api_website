import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { like } from 'drizzle-orm';
import { getDb } from '../db';
import { engineOutbox } from '../db/schema';
import { audit } from '../lib/server/audit';
import { LOGIN_FAILURE_LIMIT, webhookReplay } from '../lib/server/security-alerts';
import { setAutoDeliver } from '../lib/engines/outbox';
import { renderNotice } from '../lib/server/mail-templates';
import * as login from '../app/api/auth/login/route';
import { makeUser, req, startDb } from './helpers/db';

// SE-16 alert rules: audit patterns become security.alert outbox rows, once per bucket, never with an e-mail.
let h: Awaited<ReturnType<typeof startDb>>;
beforeAll(async () => { h = await startDb(); setAutoDeliver(false); });
afterAll(async () => { setAutoDeliver(true); await h.dispose(); });
const alerts = async () => (await getDb().select().from(engineOutbox).where(like(engineOutbox.event, 'security.alert'))).map(r => ({ id: r.id, p: JSON.parse(r.payloadJson) }));

describe('security alert rules (SE-16)', () => {
  it('repeated failed sign-ins for one e-mail raise one alert per hour, with a hash, not the e-mail', async () => {
    const email = 'victim@secret-example.test';
    for (let i = 0; i < LOGIN_FAILURE_LIMIT - 1; i++) await audit(null, null, 'auth.login_failed', { type: 'email', id: email });
    expect((await alerts()).filter(a => a.p.rule === 'login_failures')).toHaveLength(0);
    for (let i = 0; i < 5; i++) await audit(null, null, 'auth.login_failed', { type: 'email', id: email });
    const got = (await alerts()).filter(a => a.p.rule === 'login_failures');
    expect(got).toHaveLength(1);
    expect(got[0].p.count).toBe(LOGIN_FAILURE_LIMIT);
    expect(JSON.stringify(got)).not.toContain('secret-example');
    expect(got[0].p.ref).toMatch(/^[0-9a-f]{16}$/);
  });

  it('a role change raises an alert; a status-only change and a failed row do not', async () => {
    const a = await makeUser({ role: 'super_admin' });
    const u = await makeUser();
    await audit(null, a.userId, 'admin.user_updated', { type: 'account', id: u.userId }, { status: 'suspended' });
    await audit(null, a.userId, 'admin.user_updated', { type: 'account', id: u.userId }, { role: 'admin' }, { result: 'failed' });
    expect((await alerts()).filter(x => x.p.rule === 'privilege_change' && x.p.ref === u.userId)).toHaveLength(0);
    await audit(null, a.userId, 'admin.user_updated', { type: 'account', id: u.userId }, { role: 'support' });
    expect((await alerts()).filter(x => x.p.rule === 'privilege_change' && x.p.ref === u.userId)).toHaveLength(1);
  });

  it('an MFA lockout raises one alert per hour for that account', async () => {
    const u = await makeUser();
    await audit(null, u.userId, 'auth.mfa_locked', { type: 'account', id: u.userId });
    await audit(null, u.userId, 'auth.mfa_locked', { type: 'account', id: u.userId });
    expect((await alerts()).filter(x => x.p.rule === 'mfa_locked' && x.p.ref === u.userId)).toHaveLength(1);
  });

  it('a replayed webhook event raises one alert per event per hour', async () => {
    await webhookReplay('evt_replay_1');
    await webhookReplay('evt_replay_1');
    await webhookReplay('evt_replay_2');
    expect((await alerts()).filter(x => x.p.rule === 'webhook_replay').map(x => x.p.ref).sort()).toEqual(['evt_replay_1', 'evt_replay_2']);
  });

  it('the alert mail is bilingual, escaped, links to the audit log and carries no e-mail', () => {
    for (const lang of ['en', 'ar'] as const) {
      const m = renderNotice('security_alert', lang, { link: 'https://wasl.example/admin/audit', rule: 'login_failures', count: 12, ref: 'abcd1234abcd1234' });
      expect(m.subject.length).toBeLessThanOrEqual(120);
      expect(m.html).toContain('https://wasl.example/admin/audit');
      expect(m.text).toContain('12');
      expect(m.html).toContain(lang === 'ar' ? 'dir="rtl"' : 'dir="ltr"');
    }
    expect(renderNotice('security_alert', 'en', { link: 'x', rule: 'privilege_change', ref: '<script>' }).html).not.toContain('<script>');
  });
});

describe('through the real login route', () => {
  it('six wrong passwords for one account raise the alert before the 8-try cap answers 429', async () => {
    const u = await makeUser({ email: 'target-login@example.test' });
    const statuses: number[] = [];
    for (let i = 0; i < LOGIN_FAILURE_LIMIT; i++) {
      const r = await login.POST(req('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: u.email, password: 'wrong-password-' + i }) }), { params: Promise.resolve({}) });
      statuses.push(r.status);
    }
    expect(statuses.every(s => s === 401 || s === 400)).toBe(true);
    expect(LOGIN_FAILURE_LIMIT).toBeLessThan(8);
    expect((await alerts()).filter(a => a.p.rule === 'login_failures' && a.p.count === LOGIN_FAILURE_LIMIT).length).toBeGreaterThanOrEqual(1);
  });
});
