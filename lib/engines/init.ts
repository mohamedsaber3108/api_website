// Server only: import this from route handlers or the instrumentation file, never from a client component.
// (No 'server-only' package import: it is not a dependency here.)
import { clearBus } from './bus';
import { notificationsEngine } from './notifications-engine';
import { permissionsEngine } from './permissions-engine';
import { all, clearRegistry, markError, markOk, register } from './registry';
import { usageEngine } from './usage-engine';

let done = false;

/** Registers the engines and runs setup() of the enabled ones. Safe to call many times. */
export function initEngines(): void {
  if (done) return;
  done = true;
  register(usageEngine);
  register(permissionsEngine);
  register(notificationsEngine);
  for (const e of all()) {
    if (!e.enabled) continue;
    try {
      e.setup();
      markOk(e.name);
    } catch (err) {
      markError(e.name, 'setup_failed');
      console.error(`Engine setup failed: ${e.name}`, err instanceof Error ? err.name : 'error');
    }
  }
}

/** Test only. */
export function resetEnginesForTests(): void {
  done = false;
  clearRegistry();
  clearBus();
}
