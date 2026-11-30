import { and, desc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import { getDb } from '../../../../db';
import { accounts, apiKeys, creditLedger, payments, supportTickets, usageEvents } from '../../../../db/schema';
import { requireRole } from '../../../../lib/server/auth';
import { handle, json } from '../../../../lib/server/http';

export const dynamic = 'force-dynamic';

/** A payment that was taken. The refund webhook moves it to refunded or partially_refunded, so those still count as paid money. */
const SETTLED = ['paid', 'refunded', 'partially_refunded'] as const;

export const GET = handle(async request => {
  await requireRole(request, 'admin', 'support');
  const db = getDb();
  const since = Date.now() - 30 * 86_400_000;
  const [[users], [keys], [openTickets], [revenue], [usage], [liability], recent] = await Promise.all([
    db.select({ total: sql<number>`COUNT(*)`, last30: sql<number>`COALESCE(SUM(CASE WHEN ${accounts.createdAt} >= ${since} THEN 1 ELSE 0 END), 0)` }).from(accounts).where(eq(accounts.status, 'active')),
    db.select({ total: sql<number>`COUNT(*)` }).from(apiKeys).where(isNull(apiKeys.revokedAt)),
    db.select({ total: sql<number>`COUNT(*)` }).from(supportTickets).where(eq(supportTickets.status, 'open')),
    db.select({ amountMinor: sql<number>`COALESCE(SUM(${payments.amountMinor} - ${payments.refundedMinor}), 0)` }).from(payments).where(and(inArray(payments.status, [...SETTLED]), gte(payments.completedAt, since))),
    db
      .select({
        requests: sql<number>`COUNT(*)`,
        billedMicroUsd: sql<number>`COALESCE(SUM(${usageEvents.costMicroUsd}), 0)`,
        providerMicroUsd: sql<number>`COALESCE(SUM(${usageEvents.providerCostMicroUsd}), 0)`,
      })
      .from(usageEvents)
      .where(gte(usageEvents.createdAt, since)),
    db.select({ total: sql<number>`COALESCE(SUM(${creditLedger.deltaMicroUsd}), 0)` }).from(creditLedger),
    db.select({ id: accounts.userId, email: accounts.email, name: accounts.name, createdAt: accounts.createdAt }).from(accounts).orderBy(desc(accounts.createdAt)).limit(8),
  ]);
  // AD-03 funnel: the cohort is accounts created in the period; each step counts how many of them reached it (ever, not only in the period).
  const cohort = sql`SELECT ${accounts.userId} FROM ${accounts} WHERE ${accounts.createdAt} >= ${since}`;
  const [[funnel], [money], [calls]] = await Promise.all([
    db.select({
      registered: sql<number>`COUNT(*)`,
      verified: sql<number>`COALESCE(SUM(CASE WHEN ${accounts.emailVerifiedAt} IS NOT NULL THEN 1 ELSE 0 END), 0)`,
      withKey: sql<number>`(SELECT COUNT(DISTINCT ${apiKeys.userId}) FROM ${apiKeys} WHERE ${apiKeys.userId} IN (${cohort}))`,
      firstCall: sql<number>`(SELECT COUNT(DISTINCT ${usageEvents.userId}) FROM ${usageEvents} WHERE ${usageEvents.userId} IN (${cohort}))`,
      paid: sql<number>`(SELECT COUNT(DISTINCT ${payments.userId}) FROM ${payments} WHERE ${payments.status} IN ('paid', 'refunded', 'partially_refunded') AND ${payments.userId} IN (${cohort}))`,
    }).from(accounts).where(gte(accounts.createdAt, since)),
    db.select({
      paidMinor: sql<number>`COALESCE(SUM(${payments.amountMinor}), 0)`,
      refundedMinor: sql<number>`COALESCE(SUM(${payments.refundedMinor}), 0)`,
    }).from(payments).where(and(inArray(payments.status, [...SETTLED]), gte(payments.completedAt, since))),
    db.select({
      total: sql<number>`COUNT(*)`,
      failed: sql<number>`COALESCE(SUM(CASE WHEN ${usageEvents.status} <> 'ok' THEN 1 ELSE 0 END), 0)`,
    }).from(usageEvents).where(gte(usageEvents.createdAt, since)),
  ]);
  const n = (v: unknown) => Number(v ?? 0);
  const rate = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 10_000) / 10_000 : null);
  return json({
    users: { total: Number(users?.total ?? 0), last30Days: Number(users?.last30 ?? 0) },
    activeKeys: Number(keys?.total ?? 0),
    openTickets: Number(openTickets?.total ?? 0),
    revenueLast30DaysMinor: Number(revenue?.amountMinor ?? 0),
    usageLast30Days: { requests: Number(usage?.requests ?? 0), billedMicroUsd: Number(usage?.billedMicroUsd ?? 0), providerMicroUsd: Number(usage?.providerMicroUsd ?? 0) },
    customerCreditsOutstandingMicroUsd: Number(liability?.total ?? 0),
    recentSignups: recent,
    period: { days: 30, since, generatedAt: Date.now() },
    funnel: { registered: n(funnel?.registered), verified: n(funnel?.verified), withKey: n(funnel?.withKey), firstCall: n(funnel?.firstCall), paid: n(funnel?.paid) },
    // null when there is nothing to divide by, so the page shows a dash, never a made-up 0%.
    rates: { refund: rate(n(money?.refundedMinor), n(money?.paidMinor)), callFailure: rate(n(calls?.failed), n(calls?.total)) },
  });
});
