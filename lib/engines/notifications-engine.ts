import { env } from 'cloudflare:workers';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { getDb } from '../../db';
import { accounts, incidents } from '../../db/schema';
import { features } from '../server/config';
import { sendEmail, type Mail } from '../server/email';
import { mailLang, renderNotice } from '../server/mail-templates';
import { subscribe, type EngineEvents } from './bus';
import type { Engine } from './registry';

const base = () => (env.PUBLIC_BASE_URL || '').replace(/\/+$/, '');

/** Opt-out is `false` in the account preferences JSON: notifyLowBalance, notifyIncident. Missing = not opted out. */
function optedOut(preferences: string | null, key: 'notifyLowBalance' | 'notifyIncident'): boolean {
  if (!preferences) return false;
  try {
    return (JSON.parse(preferences) as Record<string, unknown>)[key] === false;
  } catch {
    return false;
  }
}

/** true when sent, or when no mail provider is configured (sendEmail then only logs in development, so there is nothing to retry). */
async function send(mail: Mail): Promise<boolean> {
  const r = await sendEmail(mail);
  return r.delivered || !features.email();
}

async function onLowBalance(p: EngineEvents['balance.dropped_low']): Promise<void> {
  const [a] = await getDb().select().from(accounts).where(eq(accounts.userId, p.userId)).limit(1);
  if (!a || a.status !== 'active' || !a.emailVerifiedAt || optedOut(a.preferences, 'notifyLowBalance')) return;
  const m = renderNotice('low_balance', mailLang(a.preferences), { link: `${base()}/dashboard`, availableMicroUsd: p.availableMicroUsd, thresholdMicroUsd: p.thresholdMicroUsd });
  if (!(await send({ to: a.email, ...m }))) throw new Error('mail_failed');
}

/**
 * Recipients: active admin and super_admin accounts with a verified email who did not opt out.
 * Customers are not mailed about incidents (they see the status page); that needs an opt-in first.
 * shortcut: at least once. If one recipient fails the whole event is retried and the others get the mail again.
 */
async function onIncident(p: EngineEvents['incident.opened']): Promise<void> {
  const db = getDb();
  const [inc] = await db.select().from(incidents).where(eq(incidents.id, p.incidentId)).limit(1);
  if (!inc) return;
  const staff = await db
    .select({ email: accounts.email, preferences: accounts.preferences })
    .from(accounts)
    .where(and(inArray(accounts.role, ['admin', 'super_admin']), eq(accounts.status, 'active'), isNotNull(accounts.emailVerifiedAt)))
    .limit(100);
  let failed = 0;
  for (const s of staff) {
    if (optedOut(s.preferences, 'notifyIncident')) continue;
    const m = renderNotice('incident_opened', mailLang(s.preferences), { link: `${base()}/status`, title: inc.title, body: inc.body, severity: p.severity });
    if (!(await send({ to: s.email, ...m }))) failed++;
  }
  if (failed) throw new Error('mail_failed');
}

/**
 * SE-16: security alerts go to every active admin and super admin with a verified e-mail. No opt-out (security).
 * The payload carries a rule, a count and a reference (account id, short hash or event id), never an e-mail or IP.
 */
async function onSecurityAlert(p: EngineEvents['security.alert']): Promise<void> {
  const staff = await getDb()
    .select({ email: accounts.email, preferences: accounts.preferences })
    .from(accounts)
    .where(and(inArray(accounts.role, ['admin', 'super_admin']), eq(accounts.status, 'active'), isNotNull(accounts.emailVerifiedAt)))
    .limit(100);
  let failed = 0;
  for (const s of staff) {
    const m = renderNotice('security_alert', mailLang(s.preferences), { link: `${base()}/admin/audit`, rule: p.rule, count: p.count, ref: p.ref });
    if (!(await send({ to: s.email, ...m }))) failed++;
  }
  if (failed) throw new Error('mail_failed');
}

/** API-ENG-02. Subscribes to balance.dropped_low and incident.opened. Runs from the outbox (lib/engines/outbox.ts), not from memory. */
export const notificationsEngine: Engine = {
  name: 'notifications',
  description: 'Bilingual mail for low balance, opened incidents and security alerts, delivered from the engine_outbox table. Respects opt-out.',
  version: '1.0.0',
  enabled: true,
  setup() {
    subscribe('notifications', 'balance.dropped_low', onLowBalance);
    subscribe('notifications', 'incident.opened', onIncident);
    subscribe('notifications', 'security.alert', onSecurityAlert);
  },
};
