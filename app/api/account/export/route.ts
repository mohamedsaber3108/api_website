import { desc, eq, inArray } from 'drizzle-orm';
import { getDb } from '../../../../db';
import { accounts, apiKeys, invoices, payments, supportTickets, ticketMessages, usageEvents } from '../../../../db/schema';
import { audit } from '../../../../lib/server/audit';
import { requireUser } from '../../../../lib/server/auth';
import { HttpError, handle } from '../../../../lib/server/http';
import { rateLimit } from '../../../../lib/server/ratelimit';

export const dynamic = 'force-dynamic';

/** Usage rows in one export: enough for a long history, bounded so one request stays small. */
export const EXPORT_USAGE_LIMIT = 50_000;

/** Bad stored preferences must not break the export: keep the raw text instead of a 500. */
function readPreferences(raw: string | null): unknown {
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return { unreadable: raw }; }
}

/**
 * AI-14 gap: one download of the signed-in person's own data, as JSON. Their own rows only.
 * Never included: password hash, MFA secrets and recovery codes, session tokens, key hashes, our provider cost, IP addresses.
 * Limited to 3 exports per hour per account, and each export writes an audit row.
 */
export const GET = handle(async request => {
  // A link on another site must not spend this account's 3-an-hour quota (browsers send Sec-Fetch-Site).
  const site = request.headers.get('sec-fetch-site');
  if (site === 'cross-site' || site === 'same-site') throw new HttpError(403, 'Invalid origin', 'invalid_origin');
  const user = await requireUser(request);
  await rateLimit(`account:export:${user.userId}`, 3, 3600, 'Too many exports. Please try again in an hour.');
  const db = getDb();
  const [[acct], keys, usage, pays, invs, tickets] = await Promise.all([
    db.select({ email: accounts.email, name: accounts.name, role: accounts.role, createdAt: accounts.createdAt, emailVerifiedAt: accounts.emailVerifiedAt, preferences: accounts.preferences, termsVersion: accounts.termsVersion }).from(accounts).where(eq(accounts.userId, user.userId)).limit(1),
    db.select({ name: apiKeys.name, prefix: apiKeys.prefix, scopes: apiKeys.scopes, createdAt: apiKeys.createdAt, revokedAt: apiKeys.revokedAt }).from(apiKeys).where(eq(apiKeys.userId, user.userId)).orderBy(desc(apiKeys.createdAt)),
    db.select({ createdAt: usageEvents.createdAt, model: usageEvents.model, inputTokens: usageEvents.inputTokens, outputTokens: usageEvents.outputTokens, costMicroUsd: usageEvents.costMicroUsd, status: usageEvents.status, source: usageEvents.source }).from(usageEvents).where(eq(usageEvents.userId, user.userId)).orderBy(desc(usageEvents.createdAt)).limit(EXPORT_USAGE_LIMIT),
    db.select({ amountMinor: payments.amountMinor, currency: payments.currency, creditMicroUsd: payments.creditMicroUsd, refundedMinor: payments.refundedMinor, status: payments.status, createdAt: payments.createdAt, completedAt: payments.completedAt }).from(payments).where(eq(payments.userId, user.userId)).orderBy(desc(payments.createdAt)),
    db.select({ number: invoices.number, amountMinor: invoices.amountMinor, currency: invoices.currency, description: invoices.description, status: invoices.status, issuedAt: invoices.issuedAt }).from(invoices).where(eq(invoices.userId, user.userId)).orderBy(desc(invoices.issuedAt)),
    db.select({ id: supportTickets.id, subject: supportTickets.subject, message: supportTickets.message, status: supportTickets.status, createdAt: supportTickets.createdAt }).from(supportTickets).where(eq(supportTickets.userId, user.userId)).orderBy(desc(supportTickets.createdAt)),
  ]);
  const ids = tickets.map(t => t.id);
  const msgs = ids.length ? await db.select({ ticketId: ticketMessages.ticketId, authorRole: ticketMessages.authorRole, body: ticketMessages.body, createdAt: ticketMessages.createdAt }).from(ticketMessages).where(inArray(ticketMessages.ticketId, ids)).orderBy(ticketMessages.createdAt) : [];
  const body = {
    exportedAt: new Date().toISOString(),
    account: acct ? { ...acct, preferences: readPreferences(acct.preferences) } : null,
    apiKeys: keys,
    usage: { rows: usage, truncated: usage.length >= EXPORT_USAGE_LIMIT },
    payments: pays,
    invoices: invs,
    supportTickets: tickets.map(({ id, ...t }) => ({ ...t, messages: msgs.filter(m => m.ticketId === id).map(({ ticketId: _t, ...m }) => m) })),
  };
  await audit(request, user.userId, 'account.exported', { type: 'account', id: user.userId }, { usageRows: usage.length, tickets: tickets.length });
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="wasl-my-data.json"', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  });
});
