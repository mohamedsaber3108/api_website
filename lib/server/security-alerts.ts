import { and, eq, gte, sql } from 'drizzle-orm';
import { getDb } from '../../db';
import { auditLogs } from '../../db/schema';
import { enqueue, kickDelivery } from '../engines/outbox';
import type { EngineEvents } from '../engines/bus';

/**
 * SE-16 alert rules. Each rule turns a pattern in the audit log into one `security.alert` event in the engine outbox;
 * the notifications engine mails active, verified admins and super admins (in-app inbox: AD-15 later). In-app only:
 * external channels and an independent watchdog are owner decisions (SE-21). Alerts never break the action that caused them.
 * Dedupe keys hold a rule, a ref and a time bucket, so a burst sends one alert per bucket.
 */
/** Below the login route's 8-per-e-mail cap (rateLimit login:email, 15 min), so the rule can fire before the 429s start.
 * Per e-mail only: an attacker spreading tries over many e-mails is not caught here (the per-IP cap of 30 is). */
export const LOGIN_FAILURE_LIMIT = 6;
export const LOGIN_FAILURE_WINDOW_MS = 15 * 60_000;
const HOUR = 3_600_000;

type Rule = EngineEvents['security.alert']['rule'];

async function shortHash(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text.toLowerCase()));
  return [...new Uint8Array(d)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function raise(rule: Rule, ref: string, bucketMs: number | null, count?: number, dedupe?: string): Promise<boolean> {
  const now = Date.now();
  const key = bucketMs ? `${rule}:${ref}:${Math.floor(now / bucketMs)}` : dedupe;
  const added = await enqueue('security.alert', { rule, at: now, ref, ...(count ? { count } : {}) }, key);
  // Send now (best effort, never blocks); a missed send stays in the outbox for the deliver route.
  if (added) kickDelivery();
  return added;
}

/** Called by audit() after a successful row. Never throws. */
export async function afterAudit(action: string, actorId: string | null, target: { type?: string; id?: string } | undefined, meta: Record<string, unknown> | undefined): Promise<void> {
  try {
    if (action === 'auth.login_failed' && target?.id) {
      const [row] = await getDb().select({ n: sql<number>`COUNT(*)` }).from(auditLogs)
        .where(and(eq(auditLogs.action, 'auth.login_failed'), eq(auditLogs.targetId, target.id), gte(auditLogs.createdAt, Date.now() - LOGIN_FAILURE_WINDOW_MS)));
      const n = Number(row?.n ?? 0);
      if (n >= LOGIN_FAILURE_LIMIT) await raise('login_failures', await shortHash(target.id), HOUR, n);
    } else if (action === 'admin.user_updated' && meta && typeof meta.role === 'string' && target?.id) {
      // The users PATCH and the approvals path write this row just before the change (write-ahead), so the alert means
      // "a role change was made or started"; a failed change follows as its own failed row. One alert per approval request.
      await raise('privilege_change', target.id, null, undefined, typeof meta.requestId === 'string' ? `request:${meta.requestId}` : undefined);
    } else if (action === 'auth.mfa_locked' && (target?.id || actorId)) {
      await raise('mfa_locked', String(target?.id ?? actorId), HOUR);
    }
  } catch (e) {
    console.error('security alert failed', action, e instanceof Error ? e.name : 'error');
  }
}

/** A webhook event id that was already processed came again. A normal provider retry after a lost 200 reply also does this,
 * so it is information, not proof of an attack: one alert per event per hour. */
export async function webhookReplay(eventId: string): Promise<void> {
  try {
    await raise('webhook_replay', eventId.slice(0, 80), HOUR);
  } catch (e) {
    console.error('security alert failed', 'webhook_replay', e instanceof Error ? e.name : 'error');
  }
}
