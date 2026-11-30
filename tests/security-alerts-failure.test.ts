import { describe, expect, it, vi, beforeAll, afterAll } from 'vitest';
import { eq } from 'drizzle-orm';

// SE-16: an alert that throws must never turn a written audit row into a failure, not even for a sensitive action.
vi.mock('../lib/engines/outbox', async orig => ({ ...(await orig<typeof import('../lib/engines/outbox')>()), enqueue: async () => { throw new Error('outbox down'); } }));

import { getDb } from '../db';
import { auditLogs } from '../db/schema';
import { audit } from '../lib/server/audit';
import { makeUser, startDb } from './helpers/db';

let h: Awaited<ReturnType<typeof startDb>>;
beforeAll(async () => { h = await startDb(); });
afterAll(async () => { await h.dispose(); });

describe('alert failure never breaks the audited action', () => {
  it('a sensitive role-change row is written and audit() resolves although the alert throws', async () => {
    const a = await makeUser({ role: 'super_admin' });
    const u = await makeUser();
    const target = { type: 'account', id: u.userId };
    await expect(audit(null, a.userId, 'admin.user_updated', target, { role: 'admin' }, { sensitive: true })).resolves.toBeUndefined();
    const rows = await getDb().select().from(auditLogs).where(eq(auditLogs.targetId, u.userId));
    expect(rows.filter(r => r.action === 'admin.user_updated' && r.result === 'success')).toHaveLength(1);
  });
});
