import { z } from 'zod';
import { deliverPending } from '../../../../../lib/engines/outbox';
import { audit } from '../../../../../lib/server/audit';
import { requireRole } from '../../../../../lib/server/auth';
import { handle, json, parseBody, requireSameOrigin } from '../../../../../lib/server/http';

export const dynamic = 'force-dynamic';

/** Staff only (admin, super_admin; MFA enforced by requireRole). Delivers pending outbox rows now. Support cannot run it. */
export const POST = handle(async request => {
  requireSameOrigin(request);
  const admin = await requireRole(request, 'admin');
  const { limit } = await parseBody(request, z.object({ limit: z.number().int().min(1).max(50).default(20) }));
  const result = await deliverPending(limit);
  await audit(request, admin.userId, 'admin.engines_delivered', { type: 'engine', id: 'outbox' }, result, { actorRole: admin.role });
  return json(result);
});
