import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { usageFigures } from '../components/admin';
import { sectionsFor } from '../lib/admin-nav';

// O19-11f / O19-11h: admin Usage tab, read-only, over GET /api/admin/usage.
const admin = readFileSync(path.resolve(__dirname, '../components/admin.tsx'), 'utf8');
const tab = admin.slice(admin.indexOf('function UsageTab'), admin.indexOf('/** AD-10 / O19-11d'));

describe('admin Usage tab', () => {
  it('admin and super_admin see it, like the route; support does not', () => {
    expect(sectionsFor('admin').map(s => s.id)).toContain('usage');
    expect(sectionsFor('super_admin').map(s => s.id)).toContain('usage');
    expect(sectionsFor('support').map(s => s.id)).not.toContain('usage');
    expect(readFileSync(path.resolve(__dirname, '../app/api/admin/usage/route.ts'), 'utf8')).toContain("await requireRole(request, 'admin');");
  });

  it('error rate and margin come from the totals; no calls gives no figures, never a made-up 0%', () => {
    expect(usageFigures(null)).toBeNull();
    expect(usageFigures({ requests: 0, errors: 0, inputTokens: 0, outputTokens: 0, costMicroUsd: 0, providerCostMicroUsd: 0 })).toBeNull();
    expect(usageFigures({ requests: '200', errors: '5', inputTokens: '1000', outputTokens: '500', costMicroUsd: '3000000', providerCostMicroUsd: '2400000' } as never)).toEqual({ errorRate: 0.025, marginMicroUsd: 600_000, tokens: 1500 }); // string sums
    expect(usageFigures({ requests: 200, errors: 5, inputTokens: 1000, outputTokens: 500, costMicroUsd: 3_000_000, providerCostMicroUsd: 2_400_000 })).toEqual({ errorRate: 0.025, marginMicroUsd: 600_000, tokens: 1500 });
  });

  it('reads the route only, says when a period is empty, and shows money in the page language', () => {
    expect(tab.length).toBeGreaterThan(200);
    expect(tab).toContain("api<UsageInfo>('/api/admin/usage?days=' + days)");
    expect(tab).not.toMatch(/method: '(POST|PUT|PATCH|DELETE)'/);
    expect(tab).toContain("tr('لا توجد طلبات API في هذه الفترة.', 'No API calls in this period.')");
    expect(tab).toContain("fmtAmount(Math.round(Number(micro) / 10_000), 'USD', lang)");
    expect(tab).toContain('[7, 30, 90]');
  });
});
