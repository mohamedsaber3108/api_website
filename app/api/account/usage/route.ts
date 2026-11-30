import { z } from 'zod';
import { requireUser } from '../../../../lib/server/auth';
import { handle, json, parseQuery } from '../../../../lib/server/http';
import { usageSummary } from '../../../../lib/server/usage';

export const dynamic = 'force-dynamic';

export const GET = handle(async request => {
  const user = await requireUser(request);
  const { days } = parseQuery(request, z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }));
  const summary = await usageSummary(user.userId, days);
  // Our provider cost is internal (it shows the platform margin). A customer sees only what they were billed.
  const { providerCostMicroUsd: _internal, ...totals } = summary.totals ?? { providerCostMicroUsd: 0 };
  return json({ ...summary, totals: summary.totals ? totals : summary.totals });
});
