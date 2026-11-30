/** The staff roles each sensitive admin action allows. One list used by the route guards (requireRole) and by the
 * Roles and permissions tab, so the tab cannot drift from what the server checks. No server imports: client and server share it.
 * requireRole lets super_admin pass wherever admin is allowed (lib/server/auth.ts). */
export type StaffRole = 'support' | 'admin' | 'super_admin';

export const ACTION_GUARDS = {
  'ticket-reply': ['admin', 'support'],
  'incident-open': ['admin'],
  'credit-change': ['admin'],
  'flag-change': ['admin'],
  'admin-change': ['super_admin'],
  'price-change': ['super_admin'],
  'audit-read': ['super_admin'],
} as const satisfies Record<string, readonly StaffRole[]>;

export type ActionId = keyof typeof ACTION_GUARDS;

/** The lowest staff role a guard lets through. */
export function lowestRole(roles: readonly StaffRole[]): StaffRole {
  return roles.includes('support') ? 'support' : roles.includes('admin') ? 'admin' : 'super_admin';
}
