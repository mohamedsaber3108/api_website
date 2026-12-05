import { markError, markOk, noteSubscription } from './registry';

/** Event names are noun.past_verb. Add a name here before anyone can emit it. */
export type EngineEvents = {
  'usage.recorded': { userId: string; model: string; costMicroUsd: number };
  /** Ids and amounts only (micro-USD). `period` is the UTC month, YYYY-MM. */
  'balance.dropped_low': { userId: string; availableMicroUsd: number; thresholdMicroUsd: number; period: string };
  'incident.opened': { incidentId: string; severity: 'minor' | 'major' | 'critical' };
  /** SE-16. `ref` is an account id, a short hash or an event id: never an e-mail, IP or secret. */
  'security.alert': { rule: 'login_failures' | 'privilege_change' | 'mfa_locked' | 'webhook_replay'; at: number; count?: number; ref?: string };
};
export type EngineEventName = keyof EngineEvents;
export type EngineHandler<K extends EngineEventName> = (payload: EngineEvents[K]) => void | Promise<void>;

type Entry = { owner: string; fn: EngineHandler<EngineEventName> };
const handlers = new Map<EngineEventName, Entry[]>();

export function subscribe<K extends EngineEventName>(owner: string, event: K, fn: EngineHandler<K>): void {
  const list = handlers.get(event) ?? [];
  list.push({ owner, fn: fn as unknown as EngineHandler<EngineEventName> });
  handlers.set(event, list);
  noteSubscription(owner, event);
}

/**
 * Calls every handler in order. A handler that throws (or rejects) never stops the others and never reaches the caller.
 * The failure is logged and recorded on the owner engine as a short code, not the raw message.
 */
export function emit<K extends EngineEventName>(event: K, payload: EngineEvents[K]): void {
  for (const { owner, fn } of handlers.get(event) ?? []) {
    const fail = (e: unknown) => {
      markError(owner, `handler_failed:${event}`);
      console.error(`Engine handler failed: ${owner} on ${event}`, e instanceof Error ? e.name : 'error');
    };
    try {
      const r = fn(payload) as unknown;
      if (r && typeof (r as Promise<void>).then === 'function') (r as Promise<void>).then(() => markOk(owner), fail);
      else markOk(owner);
    } catch (e) {
      fail(e);
    }
  }
}

/**
 * Awaits each handler of `event` that is not in `skip`, one after the other. Used by the outbox.
 * Returns who finished and who failed, with a short code (never the raw message). Never throws.
 */
export async function dispatch<K extends EngineEventName>(event: K, payload: EngineEvents[K], skip: ReadonlySet<string> = new Set()) {
  const list = handlers.get(event) ?? [];
  const ok: string[] = [];
  const failed: { owner: string; code: string }[] = [];
  for (const { owner, fn } of list) {
    if (skip.has(owner)) continue;
    try {
      await fn(payload);
      markOk(owner);
      ok.push(owner);
    } catch (e) {
      markError(owner, `handler_failed:${event}`);
      console.error(`Engine handler failed: ${owner} on ${event}`, e instanceof Error ? e.name : 'error');
      failed.push({ owner, code: e instanceof Error && /^[a-z_]{1,40}$/.test(e.message) ? e.message : 'handler_failed' });
    }
  }
  return { consumers: list.length, ok, failed };
}

/** Test only. */
export function clearBus(): void {
  handlers.clear();
}
