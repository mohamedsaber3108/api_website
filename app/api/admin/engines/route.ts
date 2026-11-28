import { initEngines } from '../../../../lib/engines/init';
import { status } from '../../../../lib/engines/registry';
import { requireRole } from '../../../../lib/server/auth';
import { handle, json } from '../../../../lib/server/http';

export const dynamic = 'force-dynamic';

/** Staff only (support, admin, super_admin; MFA enforced by requireRole). Health is per server instance. */
export const GET = handle(async request => {
  await requireRole(request, 'admin', 'support');
  initEngines();
  return json(status());
});
