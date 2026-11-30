import { eq } from 'drizzle-orm';
import { getDb } from '../../db';
import { accounts } from '../../db/schema';
import { enqueue, kickDelivery } from '../engines/outbox';
import { getAvailableMicroUsd } from './ledger';
import { errText } from './redact';

/** Default alert level: $1. A user can set preferences.lowBalanceThresholdMicroUsd (0 = never alert). */
export const DEFAULT_LOW_BALANCE_MICRO_USD = 1_000_000;

export function lowBalanceThreshold(preferences: string | null): number {
  try {
    const v = (JSON.parse(preferences || '{}') as Record<string, unknown>).lowBalanceThresholdMicroUsd;
    if (typeof v === 'number' && Number.isInteger(v) && v >= 0) return v;
  } catch {
    /* bad JSON: use the default */
  }
  return DEFAULT_LOW_BALANCE_MICRO_USD;
}

/**
 * Call right after a usage charge was written. Enqueues balance.dropped_low when this charge took the available
 * balance (balance minus open holds) under the user's threshold. Once per UTC month per user: the outbox id is
 * `balance.dropped_low:<user>:<YYYY-MM>`. Never throws.
 * shortcut: the enqueue is a second write right after the charge, not in the same batch, because "available" can only be
 * read after the charge exists. If the worker dies between the two, that month's mail is missed. The "was above before"
 * test is approximate (available + charged) because the closed hold is already gone.
 */
export async function maybeEnqueueLowBalance(userId: string, chargedMicroUsd: number): Promise<boolean> {
  try {
    if (chargedMicroUsd <= 0) return false;
    const [a] = await getDb().select({ preferences: accounts.preferences }).from(accounts).where(eq(accounts.userId, userId)).limit(1);
    const threshold = lowBalanceThreshold(a?.preferences ?? null);
    const available = await getAvailableMicroUsd(userId);
    if (available >= threshold || available + chargedMicroUsd < threshold) return false;
    const period = new Date().toISOString().slice(0, 7);
    const added = await enqueue('balance.dropped_low', { userId, availableMicroUsd: available, thresholdMicroUsd: threshold, period }, `${userId}:${period}`);
    if (added) kickDelivery();
    return added;
  } catch (e) {
    console.error('low balance check failed', errText(e));
    return false;
  }
}
