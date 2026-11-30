import { desc, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb } from '../../db';
import { usageEvents } from '../../db/schema';
import * as auditRoute from '../../app/api/admin/audit/route';
import * as incidentsRoute from '../../app/api/admin/incidents/route';
import * as overviewRoute from '../../app/api/admin/overview/route';
import * as pricesRoute from '../../app/api/admin/prices/route';
import * as ticketsRoute from '../../app/api/admin/tickets/route';
import type { Role } from '../server/auth';
import { HttpError } from '../server/http';
import { redact } from '../server/redact';
import { usageSummary } from '../server/usage';

/**
 * Admin AI read tools (ADM-AI-01). Contract: docs/ADMIN_AI_CONTRACT.json, $defs/tool.
 * No model call here: staff call the tools directly. Handlers reuse the admin routes' own code
 * (same filters, same role checks) by calling the route handler with the caller's cookie, so the two can not drift.
 * get_engines_status is left out: lib/engines is not on main yet.
 */
export const CONTRACT_VERSION = '1.0.0';
export const LIMITS = { maxRowsPerRead: 50, requestsPer10Min: 30, requestsPerDay: 200 } as const;

export type ToolDef = {
  name: string;
  description: string;
  kind: 'read';
  required_permission: string;
  needs_step_up: false;
  needs_confirm: false;
  max_rows: number;
  phase: 'ADM-AI-01';
  input_schema: Record<string, unknown>;
  output_schema: Record<string, unknown>;
};
type Out = { result: unknown; source: string };
type Ctx = { request: Request };
export type ToolEntry = { def: ToolDef; schema: z.ZodType; run: (args: unknown, ctx: Ctx) => Promise<Out> };

/** Our roles to contract permission strings. Customers have none. super_admin passes wherever admin does, plus the two it owns today. */
const SUPPORT = ['analytics:read', 'tickets:read'];
const ADMIN = [...SUPPORT, 'usage:read'];
export const PERMISSIONS: Record<string, readonly string[]> = {
  support: SUPPORT,
  admin: ADMIN,
  super_admin: [...ADMIN, 'prices:read', 'audit:read'],
};
export const permissionsFor = (role: Role | string): readonly string[] => PERMISSIONS[role] ?? [];

/** Keys that can hold a secret. The handlers already pick columns by name; this is the second wall. */
const SECRET_KEY = /pass(word)?|hash|secret|mfa|otp|recovery|credential|private|cipher|api_?key|authorization|cookie|^key$|^code$|^(?:[a-z]+[_-])?token$/i;
const SECRET_KEY_CAMEL = /[a-z]Token$/;

/** Deep copy without secret-like keys; every string goes through lib/server/redact.ts (keys, bearer tokens, hex tokens, e-mail addresses). */
export function scrub(v: unknown): unknown {
  if (typeof v === 'string') return redact(v);
  if (Array.isArray(v)) return v.map(scrub);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).filter(([k]) => !SECRET_KEY.test(k) && !SECRET_KEY_CAMEL.test(k)).map(([k, x]) => [k, scrub(x)]));
  }
  return v;
}

const obj = (properties: Record<string, unknown> = {}, required: string[] = []) => ({ type: 'object', additionalProperties: false, properties, required });
const rowsOut = (max: number, columns: Record<string, string>, extra: Record<string, unknown> = {}) => ({
  type: 'object',
  properties: {
    rows: { type: 'array', maxItems: max, items: { type: 'object', properties: Object.fromEntries(Object.entries(columns).map(([k, t]) => [k, { type: t }])) } },
    truncated: { type: 'boolean' },
    ...extra,
  },
});
const pick = <T extends Record<string, unknown>>(row: T, keys: string[]) => Object.fromEntries(keys.map(k => [k, row[k]]));
const cap = <T>(rows: T[], max: number) => ({ rows: rows.slice(0, max), truncated: rows.length > max });

/** Runs an admin route handler as the same caller (cookie and proxy headers) and returns its JSON. Its role and MFA checks run again. */
async function viaRoute(request: Request, handler: (r: Request, c: { params: Promise<Record<string, string>> }) => Promise<Response>, path: string, query: Record<string, string | number | undefined> = {}) {
  const url = new URL(path, request.url);
  for (const [k, v] of Object.entries(query)) if (v !== undefined) url.searchParams.set(k, String(v));
  const headers = new Headers(request.headers);
  for (const h of ['content-type', 'content-length', 'origin']) headers.delete(h);
  const res = await handler(new Request(url, { method: 'GET', headers }), { params: Promise.resolve({}) });
  const body = (await res.json()) as Record<string, unknown>;
  if (!res.ok) throw new HttpError(res.status, String(body.error ?? 'Error'), typeof body.code === 'string' ? body.code : undefined);
  return body;
}

function tool<S extends z.ZodType>(
  def: Pick<ToolDef, 'name' | 'description' | 'required_permission' | 'max_rows' | 'input_schema' | 'output_schema'>,
  schema: S,
  run: (args: z.infer<S>, ctx: Ctx) => Promise<Out>,
): ToolEntry {
  return { def: { ...def, kind: 'read', needs_step_up: false, needs_confirm: false, phase: 'ADM-AI-01' }, schema, run: run as ToolEntry['run'] };
}

const noArgs = z.object({}).strict();
const days = (max: number, dflt: number) => z.number().int().min(1).max(max).default(dflt);
const limit = (dflt: number) => z.number().int().min(1).max(LIMITS.maxRowsPerRead).default(dflt);
const text = z.string().trim().min(1).max(120);

export const REGISTRY: ToolEntry[] = [
  tool(
    { name: 'get_kpi_summary', description: 'Admin overview numbers: users, active keys, open tickets, 30-day revenue and usage, credits outstanding, latest sign-ups (ids only).', required_permission: 'analytics:read', max_rows: 8, input_schema: obj(), output_schema: { type: 'object', properties: { users: { type: 'object' }, activeKeys: { type: 'integer' }, openTickets: { type: 'integer' }, revenueLast30DaysMinor: { type: 'integer' }, usageLast30Days: { type: 'object' }, customerCreditsOutstandingMicroUsd: { type: 'integer' }, recentSignups: { type: 'array', maxItems: 8 } } } },
    noArgs,
    async (_a, { request }) => {
      const o = await viaRoute(request, overviewRoute.GET, '/api/admin/overview');
      const signups = ((o.recentSignups as Record<string, unknown>[]) ?? []).slice(0, 8).map(s => pick(s, ['id', 'createdAt']));
      return { result: { ...pick(o, ['users', 'activeKeys', 'openTickets', 'revenueLast30DaysMinor', 'usageLast30Days', 'customerCreditsOutstandingMicroUsd']), recentSignups: signups }, source: 'GET /api/admin/overview' };
    },
  ),
  tool(
    { name: 'get_usage_summary', description: 'Platform usage and spend for the last N days: totals, per day (latest rows) and per model.', required_permission: 'usage:read', max_rows: 25, input_schema: obj({ days: { type: 'integer', minimum: 1, maximum: 365, default: 30 } }), output_schema: { type: 'object', properties: { days: { type: 'integer' }, totals: { type: 'object' }, daily: rowsOut(25, { day: 'string', requests: 'integer', tokens: 'integer', costMicroUsd: 'integer' }), byModel: rowsOut(25, { model: 'string', requests: 'integer', inputTokens: 'integer', outputTokens: 'integer', costMicroUsd: 'integer' }) } } },
    z.object({ days: days(365, 30) }).strict(),
    async ({ days: d }) => {
      const s = await usageSummary(null, d);
      const max = 25;
      const daily = s.daily.slice(-max);
      return { result: { days: d, totals: s.totals, daily: { rows: daily, truncated: s.daily.length > max }, byModel: cap(s.byModel, max) }, source: 'usage_events (same query as GET /api/admin/usage)' };
    },
  ),
  tool(
    { name: 'list_recent_errors', description: 'Failed gateway requests per model for the last N days, and the latest incidents. Usage events keep no error code, so models stand in for codes.', required_permission: 'usage:read', max_rows: 25, input_schema: obj({ days: { type: 'integer', minimum: 1, maximum: 90, default: 7 } }), output_schema: { type: 'object', properties: { days: { type: 'integer' }, errorsByModel: rowsOut(25, { model: 'string', requests: 'integer', errors: 'integer' }), incidents: rowsOut(25, { id: 'string', title: 'string', status: 'string', severity: 'string', createdAt: 'integer', resolvedAt: 'integer' }) } } },
    z.object({ days: days(90, 7) }).strict(),
    async ({ days: d }, { request }) => {
      const max = 25;
      const errors = sql<number>`SUM(CASE WHEN ${usageEvents.status} = 'error' THEN 1 ELSE 0 END)`;
      const byModel = await getDb()
        .select({ model: usageEvents.model, requests: sql<number>`COUNT(*)`, errors })
        .from(usageEvents)
        .where(gte(usageEvents.createdAt, Date.now() - d * 86_400_000))
        .groupBy(usageEvents.model)
        .having(sql`${errors} > 0`)
        .orderBy(desc(errors))
        .limit(max + 1);
      const inc = await viaRoute(request, incidentsRoute.GET, '/api/admin/incidents');
      const incidents = ((inc.incidents as Record<string, unknown>[]) ?? []).map(i => pick(i, ['id', 'title', 'status', 'severity', 'createdAt', 'resolvedAt']));
      return { result: { days: d, errorsByModel: cap(byModel, max), incidents: cap(incidents, max) }, source: 'usage_events and GET /api/admin/incidents' };
    },
  ),
  tool(
    { name: 'list_tickets', description: 'Support tickets, newest first, without the customer message, name or e-mail.', required_permission: 'tickets:read', max_rows: 50, input_schema: obj({ status: { type: 'string', enum: ['open', 'pending', 'resolved', 'closed'] }, limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 } }), output_schema: rowsOut(50, { id: 'string', subject: 'string', status: 'string', priority: 'string', assigneeId: 'string', createdAt: 'integer', updatedAt: 'integer' }) },
    z.object({ status: z.enum(['open', 'pending', 'resolved', 'closed']).optional(), limit: limit(20) }).strict(),
    async ({ status, limit: n }, { request }) => {
      const t = await viaRoute(request, ticketsRoute.GET, '/api/admin/tickets', { status, limit: n + 1 });
      const rows = ((t.tickets as Record<string, unknown>[]) ?? []).map(r => pick(r, ['id', 'subject', 'status', 'priority', 'assigneeId', 'createdAt', 'updatedAt']));
      return { result: { rows: rows.slice(0, n), truncated: rows.length > n }, source: 'GET /api/admin/tickets' };
    },
  ),
  tool(
    { name: 'list_prices', description: 'Price points per package and currency, active or not. Read only.', required_permission: 'prices:read', max_rows: 50, input_schema: obj(), output_schema: rowsOut(50, { id: 'string', packageId: 'string', currency: 'string', amountMinor: 'integer', credits: 'integer', active: 'boolean', updatedAt: 'integer' }) },
    noArgs,
    async (_a, { request }) => {
      const p = await viaRoute(request, pricesRoute.GET, '/api/admin/prices');
      const rows = ((p.prices as Record<string, unknown>[]) ?? []).map(r => pick(r, ['id', 'packageId', 'currency', 'amountMinor', 'credits', 'active', 'updatedAt']));
      return { result: cap(rows, 50), source: 'GET /api/admin/prices' };
    },
  ),
  tool(
    { name: 'list_audit_events', description: 'Search the audit log, newest first. Filters: actor (id or e-mail), action (part of name), target, result. super_admin only.', required_permission: 'audit:read', max_rows: 50, input_schema: obj({ actor: { type: 'string', maxLength: 120 }, action: { type: 'string', maxLength: 120 }, target: { type: 'string', maxLength: 120 }, result: { type: 'string', enum: ['success', 'denied', 'failed'] }, limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 } }), output_schema: rowsOut(50, { id: 'string', createdAt: 'integer', actorId: 'string', actorRole: 'string', action: 'string', targetType: 'string', targetId: 'string', result: 'string', reason: 'string', meta: 'object', before: 'object', after: 'object' }) },
    z.object({ actor: text.optional(), action: text.optional(), target: text.optional(), result: z.enum(['success', 'denied', 'failed']).optional(), limit: limit(20) }).strict(),
    async ({ limit: n, ...filters }, { request }) => {
      const a = await viaRoute(request, auditRoute.GET, '/api/admin/audit', { ...filters, limit: n + 1 });
      const rows = ((a.events as Record<string, unknown>[]) ?? []).map(r => pick(r, ['id', 'createdAt', 'actorId', 'actorRole', 'action', 'targetType', 'targetId', 'result', 'reason', 'meta', 'before', 'after']));
      return { result: { rows: rows.slice(0, n), truncated: rows.length > n }, source: 'GET /api/admin/audit' };
    },
  ),
];

export const findTool = (name: string) => REGISTRY.find(t => t.def.name === name);
export const isAllowed = (role: Role | string, entry: ToolEntry) => permissionsFor(role).includes(entry.def.required_permission);
/** Only the tools this role may call, in the contract $defs/tool shape. */
export const toolsFor = (role: Role | string): ToolDef[] => REGISTRY.filter(t => isAllowed(role, t)).map(t => t.def);
