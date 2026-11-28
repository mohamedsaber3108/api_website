import type { Engine } from './registry';

/**
 * Wraps lib/server/usage.ts (usage_events ledger). No behaviour change.
 * shortcut: status only. usage.recorded is not emitted yet because usage rows are written inside the gateway
 * (not a one-line hook). Upgrade: emit there after the insert commits, in the next engine PR.
 */
export const usageEngine: Engine = {
  name: 'usage',
  description: 'Usage and spend ledger (lib/server/usage.ts). Reports only; no events emitted yet.',
  version: '1.0.0',
  enabled: true,
  setup() {},
};
