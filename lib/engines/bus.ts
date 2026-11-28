import { markError, markOk, noteSubscription } from './registry';

/** Event names are noun.past_verb. Add a name here before anyone can emit it. */
export type EngineEvents = {
  'usage.recorded': { userId: string; model: string; costMicroUsd: number };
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

/** Test only. */
export function clearBus(): void {
  handlers.clear();
}
