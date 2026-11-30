import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ADMIN_SECTIONS, sectionsFor, type AdminSectionId } from '../lib/admin-nav';
import { ROLE_ACTIONS, STAFF_ROLES, roleMay, sectionMatrix, type StaffRole } from '../lib/admin-roles';
import { ACTION_GUARDS, lowestRole } from '../lib/admin-guards';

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
  const args = /requireRole\(request, ([^)]*)\)/.exec(body)![1];
  const guard = /^\.\.\.ACTION_GUARDS\['([a-z-]+)'\]$/.exec(args.trim());
  if (guard) return lowestRole(ACTION_GUARDS[guard[1] as keyof typeof ACTION_GUARDS]);
  return lowestRole(args.split(',').map(x => x.trim().replace(/'/g, '')) as StaffRole[]);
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
    expect(ROLE_ACTIONS.map(a => a.id).filter(id => id !== 'admin-change').sort()).toEqual(Object.keys(want).sort());
    for (const a of ROLE_ACTIONS) if (want[a.id]) expect(a.minRole, a.id).toBe(lowest(...want[a.id]));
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

describe('actions table is generated from the route guards (PR 56 follow-up)', () => {
  it('every guard has one row and each row takes its role from the guard', () => {
    expect(ROLE_ACTIONS.map(a => a.id).sort()).toEqual(Object.keys(ACTION_GUARDS).sort());
    for (const a of ROLE_ACTIONS) expect(a.minRole).toBe(lowestRole(ACTION_GUARDS[a.id]));
  });

  it('each route passes its action guard to requireRole', () => {
    const uses: Record<string, string> = {
      'ticket-reply': 'app/api/admin/tickets/[id]/route.ts', 'incident-open': 'app/api/admin/incidents/route.ts',
      'credit-change': 'app/api/admin/users/[id]/credits/route.ts', 'flag-change': 'app/api/admin/settings/route.ts',
      'price-change': 'app/api/admin/prices/route.ts', 'audit-read': 'app/api/admin/audit/route.ts',
    };
    for (const [id, file] of Object.entries(uses)) expect(read(file), id).toContain("requireRole(request, ...ACTION_GUARDS['" + id + "'])");
    expect(read('app/api/admin/incidents/route.ts').split("...ACTION_GUARDS['incident-open']")).toHaveLength(3); // open (POST) and close (PATCH)
  });

  it('only super_admin creates, changes or suspends an admin (users/[id] PATCH)', () => {
    const src = read('app/api/admin/users/[id]/route.ts');
    expect(src).toContain("if ((promoting || isAdminRole(targetRole)) && !(ACTION_GUARDS['admin-change'] as readonly string[]).includes(admin.role)) {");
    expect(src).toContain("'super_admin_required'");
    expect(src).toContain("'self_change'");
    expect(src).toContain("kind: 'role_change'");
    expect(lowestRole(ACTION_GUARDS['admin-change'])).toBe('super_admin');
    const row = ROLE_ACTIONS.find(a => a.id === 'admin-change')!;
    expect(STAFF_ROLES.map(r => roleMay(r, row.minRole))).toEqual([false, false, true]);
  });
});
