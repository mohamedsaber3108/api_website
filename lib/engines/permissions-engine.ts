import { ADMIN_SECTIONS } from '../admin-nav';
import type { Engine } from './registry';

/**
 * Wraps the roles in lib/server/auth.ts and the section minimum roles in lib/admin-nav.ts. No behaviour change.
 * The contract's engineStatus has no extra fields, so the role matrix is written into `description`.
 */
export const permissionsEngine: Engine = {
  name: 'permissions',
  description: `Roles: customer < support < admin < super_admin. Admin sections by minimum role: ${ADMIN_SECTIONS.map(s => `${s.id}=${s.minRole}`).join(', ')}.`,
  version: '1.0.0',
  enabled: true,
  setup() {},
};
