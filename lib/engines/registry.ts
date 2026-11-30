/**
 * Engine registry (API-ENG-01). Plain module-level Maps.
 * shortcut: state is per server instance (edge/serverless). Nothing here must survive a restart:
 * health is only a hint for the admin page. Anything that must not be lost belongs in the DB, not here.
 */
export type Health = { last_ok_at: string | null; last_error: string | null };

export type Engine = {
  name: string;
  description: string;
  version: string;
  enabled: boolean;
  setup(): void;
};

export type EngineStatus = {
  name: string;
  description: string;
  version: string;
  enabled: boolean;
  health: Health;
  subscribed_events: string[];
};

export type EnginesStatus = { generated_at: string; engines: EngineStatus[] };

const engines = new Map<string, Engine>();
const health = new Map<string, Health>();
const subscriptions = new Map<string, Set<string>>();

/** Registers an engine once. A second register with the same name is ignored, so the log line appears once. */
export function register(engine: Engine): void {
  if (engines.has(engine.name)) return;
  engines.set(engine.name, engine);
  health.set(engine.name, { last_ok_at: null, last_error: null });
  console.info(`Engine registered: ${engine.name}`);
}

export const get = (name: string): Engine | undefined => engines.get(name);
export const all = (): Engine[] => [...engines.values()];

export function markOk(name: string): void {
  const h = health.get(name);
  if (h) {
    h.last_ok_at = new Date().toISOString();
    h.last_error = null; // a later success clears the old error
  }
}

/** `code` is a short code such as handler_failed:usage.recorded. Never pass a raw error message (it may hold secrets). */
export function markError(name: string, code: string): void {
  const h = health.get(name);
  if (h) h.last_error = code.slice(0, 120);
}

/** Called by the bus when an engine subscribes. */
export function noteSubscription(name: string, event: string): void {
  const s = subscriptions.get(name) ?? new Set<string>();
  s.add(event);
  subscriptions.set(name, s);
}

/** Response shape of GET /api/admin/engines (docs/ADMIN_AI_CONTRACT.json $defs/enginesResponse). */
export function status(): EnginesStatus {
  return {
    generated_at: new Date().toISOString(),
    engines: all().map(e => ({
      name: e.name,
      description: e.description,
      version: e.version,
      enabled: e.enabled,
      health: { ...(health.get(e.name) as Health) },
      subscribed_events: [...(subscriptions.get(e.name) ?? [])].sort(),
    })),
  };
}

/** Test only. */
export function clearRegistry(): void {
  engines.clear();
  health.clear();
  subscriptions.clear();
}
