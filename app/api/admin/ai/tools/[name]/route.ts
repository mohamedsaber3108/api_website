import { z } from 'zod';
import { aiError } from '../../../../../../lib/admin-ai/errors';
import { findTool, isAllowed, LIMITS } from '../../../../../../lib/admin-ai/registry';
import { scrub } from '../../../../../../lib/admin-ai/registry';
import { audit } from '../../../../../../lib/server/audit';
import { requireRole } from '../../../../../../lib/server/auth';
import { features } from '../../../../../../lib/server/config';
import { handle, HttpError, json, parseBody, requireSameOrigin } from '../../../../../../lib/server/http';
import { rateLimit } from '../../../../../../lib/server/ratelimit';

export const dynamic = 'force-dynamic';

/**
 * Calls one read tool directly (no model). Order: kill switch (503), same origin, staff + MFA, rate limit (30 per 10 min per person),
 * unknown tool (404), role not allowed (403), bad input (400), run. Every call writes an audit row (source ai) before the answer
 * leaves: denied and failed calls too. There is no ai_run table yet (ADM-AI-03), so ai_run_id is the call id.
 * Body: { "args": { ... } }. Result: contract $defs/toolCall.
 */
export const POST = handle<{ name: string }>(async (request, ctx) => {
  const callId = crypto.randomUUID();
  if (!features.adminAi()) return aiError(503, 'ai_disabled', callId);
  requireSameOrigin(request);
  const p = await requireRole(request, 'support', 'admin', 'super_admin');
  try {
    await rateLimit(`admin_ai:tool:${p.userId}`, LIMITS.requestsPer10Min, 600);
  } catch (e) {
    if (!(e instanceof HttpError) || e.status !== 429) throw e;
    const wait = Number(e.extra.retry_after) || 1;
    return aiError(429, 'rate_limited', callId, { reset_at: new Date(Date.now() + wait * 1000).toISOString() }, e.headers);
  }
  const { name } = await ctx.params;
  const meta = { source: 'ai', call_id: callId, ai_run_id: callId };
  const log = (action: string, result: 'success' | 'denied' | 'failed', reason: string | undefined, extra: Record<string, unknown> = {}, sensitive = false) =>
    audit(request, p.userId, action, { type: 'ai_tool', id: name.slice(0, 64) }, { ...meta, ...extra }, { result, reason, actorRole: p.role, sensitive });

  const entry = findTool(name);
  if (!entry) {
    await log('admin.ai_tool', 'failed', 'unknown_tool');
    return aiError(404, 'unknown_tool', callId);
  }
  if (!isAllowed(p.role, entry)) {
    await log('admin.ai_tool', 'denied', 'permission_denied', { required_permission: entry.def.required_permission });
    return aiError(403, 'forbidden', callId);
  }
  let rawArgs: Record<string, unknown>;
  try {
    rawArgs = (await parseBody(request, z.object({ args: z.record(z.string(), z.unknown()).default({}) }).strict())).args;
  } catch (e) {
    if (!(e instanceof HttpError) || e.status >= 500) throw e;
    await log('admin.ai_tool', 'failed', 'invalid_args');
    return aiError(400, 'invalid_args', callId, { detail: e.message });
  }
  const parsed = entry.schema.safeParse(rawArgs);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    await log('admin.ai_tool', 'failed', 'invalid_args');
    return aiError(400, 'invalid_args', callId, { detail: issue ? `${issue.path.join('.') || 'args'}: ${issue.message}` : undefined });
  }
  let out;
  try {
    out = await entry.run(parsed.data, { request });
  } catch (e) {
    await log('admin.ai_tool', 'failed', 'tool_error');
    throw e;
  }
  const args = parsed.data as Record<string, unknown>;
  await log('admin.ai_tool', 'success', undefined, { tool: name, args }, true);
  return json({ call_id: callId, tool: name, kind: 'read', args, status: 'ran', result: scrub(out.result), source: out.source });
});
