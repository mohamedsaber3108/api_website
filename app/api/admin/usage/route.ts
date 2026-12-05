import { and, gte, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../../../../db';
import { usageEvents } from '../../../../db/schema';
import { requireRole } from '../../../../lib/server/auth';
import { handle, json, parseQuery } from '../../../../lib/server/http';
import { usageSummary } from '../../../../lib/server/usage';

export const dynamic = 'force-dynamic';

export const GET = handle(async request => {
  await requireRole(request, 'admin');
  const { days } = parseQuery(request, z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }));
  const since = Date.now() - days * 86_400_000;
  // Older rows have no provider cost recorded (NULL). They count as 0 in providerCostMicroUsd, which lifts the margin.
  // The screen names how many calls and how much billing that covers, so the margin is never read as exact.
  const [summary, [unpriced]] = await Promise.all([
    usageSummary(null, days),
    getDb().select({ requests: sql<number>`COUNT(*)`, costMicroUsd: sql<number>`COALESCE(SUM(${usageEvents.costMicroUsd}), 0)` })
      .from(usageEvents).where(and(gte(usageEvents.createdAt, since), isNull(usageEvents.providerCostMicroUsd))),
  ]);
  return json({ ...summary, unpriced: { requests: Number(unpriced?.requests ?? 0), costMicroUsd: Number(unpriced?.costMicroUsd ?? 0) } });
});
