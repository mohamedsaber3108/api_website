import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ADMIN_SECTIONS, sectionsFor, type AdminSectionId } from '../lib/admin-nav';
import { ROLE_ACTIONS, STAFF_ROLES, roleMay, sectionMatrix, type StaffRole } from '../lib/admin-roles';

// AD-07 / O19-11c: the roles catalogue must say what the server checks.
const root = path.resolve(__dirname, '..');
const read = (f: string) => readFileSync(path.join(root, f), 'utf8');
/** Lowest staff role a route handler allows. It reads the FIRST requireRole(...) call after the given export, so keep the role
 * check as the handler's first requireRole (every admin route does today). */
const lowest = (file: string, method = 'GET'): StaffRole => {
  const src = read(file);
  const at = src.search(new RegExp('export (const|async function) ' + method + '\\b'));
  expect(at, file + ' ' + method).toBeGreaterThan(-1);
  const body = src.slice(at);
  const roles = /requireRole\(request, ([^)]*)\)/.exec(body)![1].split(',').map(x => x.trim().replace(/'/g, '')) as StaffRole[];
  return roles.includes('support') ? 'support' : roles.includes('admin') ? 'admin' : 'super_admin';
};
const ROUTE: Partial<Record<AdminSectionId, string>> = {
  overview: 'app/api/admin/overview/route.ts', users: 'app/api/admin/users/route.ts', approvals: 'app/api/admin/requests/route.ts',
  tickets: 'app/api/admin/tickets/route.ts', models: 'app/api/admin/models/route.ts', settings: 'app/api/admin/settings/route.ts',
  incidents: 'app/api/admin/incidents/route.ts', engines: 'app/api/admin/engines/route.ts', audit: 'app/api/admin/audit/route.ts',
  prices: 'app/api/admin/prices/route.ts', quality: 'app/api/admin/incidents/route.ts',
};

describe('roles catalogue (AD-07)', () => {
  it('admin and super_admin see the Roles tab; support and customers do not', () => {
    expect(sectionsFor('admin').map(s => s.id)).toContain('roles');
    expect(sectionsFor('super_admin').map(s => s.id)).toContain('roles');
    expect(sectionsFor('support').map(s => s.id)).not.toContain('roles');
    expect(sectionsFor('customer')).toEqual([]);
  });

  it('every section with a route opens for exactly the roles its GET handler allows', () => {
    for (const s of ADMIN_SECTIONS) {
      const file = ROUTE[s.id];
      if (!file) continue; // roles: client-only catalogue
      expect(s.minRole, s.id).toBe(lowest(file));
    }
  });

  it('the table rows are the menu itself, and each role has everything the one before has', () => {
    const m = sectionMatrix();
    expect(m.map(r => r.id)).toEqual(ADMIN_SECTIONS.map(s => s.id));
    for (const r of m) { if (r.roles.support) expect(r.roles.admin).toBe(true); if (r.roles.admin) expect(r.roles.super_admin).toBe(true); }
  });

  it('each sensitive action names the lowest role the server allows', () => {
    const want: Record<string, [string, string]> = {
      'ticket-reply': ['app/api/admin/tickets/[id]/route.ts', 'POST'],
      'incident-open': ['app/api/admin/incidents/route.ts', 'POST'], // close is PATCH, checked below
      'credit-change': ['app/api/admin/users/[id]/credits/route.ts', 'POST'],
      'flag-change': ['app/api/admin/settings/route.ts', 'POST'],
      'price-change': ['app/api/admin/prices/route.ts', 'PUT'],
      'audit-read': ['app/api/admin/audit/route.ts', 'GET'],
    };
    expect(ROLE_ACTIONS.map(a => a.id).sort()).toEqual(Object.keys(want).sort());
    for (const a of ROLE_ACTIONS) expect(a.minRole, a.id).toBe(lowest(...want[a.id]));
    expect(read('app/api/admin/users/[id]/credits/route.ts')).toContain('assertRecentMfa(admin)');
    expect(read('app/api/admin/prices/route.ts')).toContain('assertRecentMfa(admin)');
    expect(lowest('app/api/admin/incidents/route.ts', 'PATCH')).toBe('admin');
  });

  it('the Extra check column says what the server code does', () => {
    const credits = read('app/api/admin/users/[id]/credits/route.ts');
    expect(credits).toContain("createRequest(request, admin, { kind: 'credit_adjustment'"); // a different admin approves
    expect(read('lib/server/approvals.ts')).toContain("if (isRequester) await deny(403, 'You cannot approve your own request. Another admin must approve it.', 'self_approval');");
    expect(read('lib/server/mfa.ts')).toMatch(/15 \* 60|15 minutes|900/);
    const prices = read('app/api/admin/prices/route.ts');
    expect(prices).toContain('const BIG_CHANGE = 0.5;');
    expect(prices).toContain("'change_needs_confirm'");
    const settings = read('app/api/admin/settings/route.ts');
    expect(settings).toContain('if (!body.enabled) {');
    expect(settings).toContain("createRequest(request, actor, { kind: 'flag_change'");
    const text = ROLE_ACTIONS.map(a => a.enCheck).join(' | ');
    expect(text).toContain('a different admin approves');
    expect(text).toContain('turning on waits for a different admin to approve');
    expect(text).toContain('confirm above a 50% change');
    expect(text).not.toMatch(/export/i);
  });

  it('roleMay follows the rank', () => {
    expect(STAFF_ROLES.map(r => roleMay(r, 'admin'))).toEqual([false, true, true]);
    expect(STAFF_ROLES.map(r => roleMay(r, 'support'))).toEqual([true, true, true]);
  });
});
