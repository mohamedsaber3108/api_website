import { z } from 'zod';
import { aiError } from '../../../../../../lib/admin-ai/errors';
import { findTool, isAllowed, LIMITS } from '../../../../../../lib/admin-ai/registry';
import { scrub } from '../../../../../../lib/admin-ai/registry';
import { audit, auditDeniedOnce } from '../../../../../../lib/server/audit';
import { requireRole } from '../../../../../../lib/server/auth';
import { features } from '../../../../../../lib/server/config';
import { handle, HttpError, json, parseBody, requireSameOrigin } from '../../../../../../lib/server/http';
import { rateLimit } from '../../../../../../lib/server/ratelimit';

export const dynamic = 'force-dynamic';

/** The 429 audit target: one per route, so the dedupe key is actor + route. */
const RATE_TARGET = { type: 'ai_tool', id: 'admin.ai.tools' };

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
  const { name } = await ctx.params;
  const meta = { source: 'ai', call_id: callId, ai_run_id: callId };
  // Two limits: 30 per 10 minutes, then 200 per UTC day (contract limits.requestsPerDay). A refused call is audited once a minute
  // per admin and route (auditDeniedOnce keyed on the fixed target RATE_TARGET, never the name from the URL), so a flood of made-up
  // tool names cannot fill the audit log. Only a known tool name goes into meta.
  const now = new Date();
  const nextDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const limits: { key: string; limit: number; window: number; resetAt: (retry: number) => number }[] = [
    { key: `admin_ai:tool:${p.userId}`, limit: LIMITS.requestsPer10Min, window: 600, resetAt: retry => Date.now() + retry * 1000 },
    { key: `admin_ai:day:${p.userId}:${now.toISOString().slice(0, 10)}`, limit: LIMITS.requestsPerDay, window: 86_400, resetAt: () => nextDay },
  ];
  for (const l of limits) {
    try {
      await rateLimit(l.key, l.limit, l.window);
    } catch (e) {
      if (!(e instanceof HttpError) || e.status !== 429) throw e;
      const resetAt = new Date(l.resetAt(Number(e.extra.retry_after) || 1)).toISOString();
      await auditDeniedOnce(request, p.userId, 'admin.ai_tool', RATE_TARGET, 'rate_limited', { actorRole: p.role }, { ...meta, tool: findTool(name) ? name : 'unknown', limit: l.limit, reset_at: resetAt });
      return aiError(429, 'rate_limited', callId, { reset_at: resetAt }, e.headers);
    }
  }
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
  // The audit row keeps the arguments, but scrubbed: an e-mail filter (list_audit_events actor) is stored as [redacted-email].
  await log('admin.ai_tool', 'success', undefined, { tool: name, args: scrub(args) }, true);
  return json({ call_id: callId, tool: name, kind: 'read', args, status: 'ran', result: scrub(out.result), source: out.source });
});
