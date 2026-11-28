import { aiError } from '../../../../../lib/admin-ai/errors';
import { CONTRACT_VERSION, toolsFor } from '../../../../../lib/admin-ai/registry';
import { requireRole } from '../../../../../lib/server/auth';
import { features } from '../../../../../lib/server/config';
import { handle, json } from '../../../../../lib/server/http';

export const dynamic = 'force-dynamic';

/** Contract $defs/toolList. Staff only; lists only the tools the caller's role may use. Off (503) unless ADMIN_AI_ENABLED=true. */
export const GET = handle(async request => {
  if (!features.adminAi()) return aiError(503, 'ai_disabled', crypto.randomUUID());
  const p = await requireRole(request, 'support', 'admin', 'super_admin');
  return json({ version: CONTRACT_VERSION, tools: toolsFor(p.role) });
});
