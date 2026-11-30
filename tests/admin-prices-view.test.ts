import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pricesByPackage } from '../components/admin';
import { sectionsFor } from '../lib/admin-nav';

// O19-11e: read-only Packages and prices tab.
const admin = readFileSync(path.resolve(__dirname, '../components/admin.tsx'), 'utf8');
const pp = (packageId: string, currency: string, credits: number, active = true) => ({ id: packageId + currency, packageId, currency, amountMinor: 100, credits, active, updatedAt: 1, updatedBy: null });

describe('admin Packages and prices tab', () => {
  it('only super_admin sees it, like GET /api/admin/prices', () => {
    expect(sectionsFor('super_admin').map(s => s.id)).toContain('prices');
    for (const role of ['support', 'admin', 'customer']) expect(sectionsFor(role).map(s => s.id)).not.toContain('prices');
    expect(admin).toContain("{tab === 'prices' && (isSuper ? <PricesTab tr={tr} fmt={fmt} /> :");
  });

  it('groups by package, smallest package first, currencies in a fixed order', () => {
    const g = pricesByPackage([pp('credits-100', 'SAR', 100_000_000), pp('credits-10', 'EGP', 10_000_000), pp('credits-100', 'USD', 100_000_000), pp('credits-10', 'USD', 10_000_000)]);
    expect(g.map(x => x.packageId)).toEqual(['credits-10', 'credits-100']);
    expect(g[0].prices.map(p => p.currency)).toEqual(['USD', 'EGP']);
    expect(g[1].prices.map(p => p.currency)).toEqual(['USD', 'SAR']);
  });

  it('is read-only: it never sends a price change, and it names a package with a currency missing', () => {
    const tab = admin.slice(admin.indexOf('function PricesTab'), admin.indexOf('type Funnel'));
    expect(tab).not.toMatch(/method: 'PUT'|method: \x27POST\x27/);
    expect(tab).toContain("tr('بلا سعر فعّال في', 'No active price in')");
    expect(tab).toContain("tr('لا توجد أسعار. صفحة الدفع لن تعرض باقات.', 'No prices. Checkout will show no packages.')");
  });
});
