import { and, asc, eq, isNull, lt } from 'drizzle-orm';
import { getDb } from '../../db';
import { engineOutbox } from '../../db/schema';
import { errText } from '../server/redact';
import { dispatch, type EngineEventName, type EngineEvents } from './bus';
import { initEngines } from './init';

/** A row is tried at most this many times. After that it stays in the table (processed_at null) for a person to look at. */
export const MAX_ATTEMPTS = 5;

/**
 * Insert statement for the outbox. Put it in the same `db.batch` as the cause so both are written or neither is.
 * With `dedupeKey` the id is `<event>:<key>`, so a second enqueue for the same cause is ignored.
 * Payloads carry ids and amounts only, never secrets or free text.
 */
export function outboxInsert<K extends EngineEventName>(event: K, payload: EngineEvents[K], dedupeKey?: string) {
  return getDb()
    .insert(engineOutbox)
    .values({
      id: dedupeKey ? `${event}:${dedupeKey}` : crypto.randomUUID(),
      event,
      payloadJson: JSON.stringify(payload),
      createdAt: Date.now(),
      attempts: 0,
    })
    .onConflictDoNothing();
}

/** For a cause that cannot share a batch: call right after its write. Returns false when the dedupe key already existed. */
export async function enqueue<K extends EngineEventName>(event: K, payload: EngineEvents[K], dedupeKey?: string): Promise<boolean> {
  const rows = await outboxInsert(event, payload, dedupeKey).returning({ id: engineOutbox.id });
  return rows.length === 1;
}

/**
 * Delivers pending rows, oldest first. Each row is claimed first (attempts + 1 only if nobody else did),
 * so two parallel runs never both deliver it. Every subscriber runs; one failing never blocks the others.
 * A subscriber that finished is added to processed_by and is not run again on a retry.
 * The row is processed when all subscribers finished. A failure stores a short code in last_error_code.
 * shortcut: delivery is at least once. A crash between a mail and the update can send that mail twice.
 */
export async function deliverPending(limit = 20): Promise<{ claimed: number; processed: number; failed: number }> {
  initEngines();
  const db = getDb();
  const rows = await db
    .select()
    .from(engineOutbox)
    .where(and(isNull(engineOutbox.processedAt), lt(engineOutbox.attempts, MAX_ATTEMPTS)))
    .orderBy(asc(engineOutbox.createdAt))
    .limit(Math.min(Math.max(1, Math.trunc(limit) || 1), 50));
  const out = { claimed: 0, processed: 0, failed: 0 };
  for (const row of rows) {
    try {
      const won = await db
        .update(engineOutbox)
        .set({ attempts: row.attempts + 1 })
        .where(and(eq(engineOutbox.id, row.id), eq(engineOutbox.attempts, row.attempts), isNull(engineOutbox.processedAt)))
        .returning({ id: engineOutbox.id });
      if (!won.length) continue;
      out.claimed++;
      const done = new Set((row.processedBy ?? '').split(',').filter(Boolean));
      let code: string | null = null;
      try {
        const res = await dispatch(row.event as EngineEventName, JSON.parse(row.payloadJson), done);
        for (const o of res.ok) done.add(o);
        code = res.consumers === 0 ? 'no_consumer' : (res.failed[0]?.code ?? null);
      } catch {
        code = 'bad_payload';
      }
      await db
        .update(engineOutbox)
        .set({ processedAt: code ? null : Date.now(), processedBy: [...done].join(',') || null, lastErrorCode: code })
        .where(eq(engineOutbox.id, row.id));
      if (code) out.failed++;
      else out.processed++;
    } catch (e) {
      out.failed++;
      console.error('outbox delivery failed', row.id, errText(e));
    }
  }
  return out;
}

let auto = true;
/** Test only: turn the best-effort delivery after a request off, so a test controls when delivery runs. */
export function setAutoDeliver(on: boolean): void {
  auto = on;
}

/**
 * Best-effort delivery at the end of the request that enqueued. Not awaited, never throws, never blocks the caller.
 * If the runtime ends the request first, the row stays pending: POST /api/admin/engines/deliver (or a later kick) delivers it.
 * No cron in this PR.
 */
export function kickDelivery(limit = 5): void {
  if (!auto) return;
  void deliverPending(limit).catch(e => console.error('outbox kick failed', errText(e)));
}
