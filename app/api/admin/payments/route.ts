import { and, desc, eq, gte, lt, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../../../../db';
import { accounts, payments } from '../../../../db/schema';
import { requireRole } from '../../../../lib/server/auth';
import { paymentProvider } from '../../../../lib/server/config';
import { handle, json, parseQuery } from '../../../../lib/server/http';

export const dynamic = 'force-dynamic';

const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'expired', 'refunded', 'partially_refunded'] as const;

/**
 * AD-10 / O19-11d: payments, read-only. admin and super_admin. No write of any kind here.
 * Provider session and payment-intent ids are never returned (they open the provider dashboard); card data never reaches us.
 * Rows from the stub provider are flagged, so test data never reads as real money. `provider` is the active provider (stripe, stub, or null when billing is off).
 * Paging: newest first, `before` = created_at cursor.
 */
export const GET = handle(async request => {
  await requireRole(request, 'admin');
  const q = parseQuery(request, z.object({
    status: z.enum(PAYMENT_STATUSES).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
    before: z.coerce.number().int().optional(),
  }));
  const db = getDb();
  const conds = [];
  if (q.status) conds.push(eq(payments.status, q.status));
  if (q.before) conds.push(lt(payments.createdAt, q.before));
  const rows = await db.select({
    id: payments.id, userId: payments.userId, email: accounts.email, provider: payments.provider,
    amountMinor: payments.amountMinor, currency: payments.currency, creditMicroUsd: payments.creditMicroUsd,
    refundedMinor: payments.refundedMinor, status: payments.status, createdAt: payments.createdAt, completedAt: payments.completedAt,
  }).from(payments).leftJoin(accounts, eq(accounts.userId, payments.userId))
    .where(conds.length ? and(...conds) : undefined).orderBy(desc(payments.createdAt)).limit(q.limit);
  const since = Date.now() - 30 * 86_400_000;
  // Real-provider rows and stub (test) rows are counted apart, so test data never inflates the money numbers.
  const count = async (stub: boolean) => {
    const rows = await db.select({ status: payments.status, n: sql<number>`COUNT(*)` }).from(payments).where(and(gte(payments.createdAt, since), stub ? eq(payments.provider, 'stub') : ne(payments.provider, 'stub'))).groupBy(payments.status);
    return Object.fromEntries(PAYMENT_STATUSES.map(s => [s, Number(rows.find(c => c.status === s)?.n ?? 0)]));
  };
  const [counts, testCounts] = await Promise.all([count(false), count(true)]);
  return json({
    provider: paymentProvider(),
    period: { days: 30, since },
    counts,
    testCounts,
    payments: rows.map(r => ({ ...r, test: r.provider === 'stub' })),
    nextBefore: rows.length === q.limit ? rows[rows.length - 1].createdAt : null,
  });
});
