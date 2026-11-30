/** Admin sections (AD-01). Pure data, no React. The server routes still enforce every role; this only decides what the UI shows. */
export type AdminRole = 'customer' | 'support' | 'admin' | 'super_admin';
export type AdminSectionId = 'overview' | 'users' | 'approvals' | 'tickets' | 'models' | 'settings' | 'incidents' | 'engines' | 'quality' | 'usage' | 'payments' | 'roles' | 'prices' | 'audit';
export type AdminSection = { id: AdminSectionId; ar: string; en: string; minRole: Exclude<AdminRole, 'customer'> };

const RANK: Record<AdminRole, number> = { customer: 0, support: 1, admin: 2, super_admin: 3 };

/**
 * minRole mirrors app/api/admin/*: overview, tickets, incidents (read) allow support;
 * users, requests, models, settings (flags) need admin; audit needs super_admin.
 * prices (read-only view of /api/admin/prices) needs super_admin, like the route.
 * usage (GET /api/admin/usage) needs admin, like the route.
 */
export const ADMIN_SECTIONS: readonly AdminSection[] = [
  { id: 'overview', ar: 'نظرة عامة', en: 'Overview', minRole: 'support' },
  { id: 'users', ar: 'المستخدمون', en: 'Users', minRole: 'admin' },
  { id: 'approvals', ar: 'الموافقات', en: 'Approvals', minRole: 'admin' },
  { id: 'tickets', ar: 'التذاكر', en: 'Tickets', minRole: 'support' },
  { id: 'models', ar: 'النماذج والتسعير', en: 'Models & pricing', minRole: 'admin' },
  { id: 'settings', ar: 'الإعدادات', en: 'Settings', minRole: 'admin' },
  { id: 'incidents', ar: 'الحوادث', en: 'Incidents', minRole: 'support' },
  { id: 'engines', ar: 'المحركات', en: 'Engines', minRole: 'support' },
  { id: 'quality', ar: 'الجودة والأعطال', en: 'Quality and bugs', minRole: 'support' },
  { id: 'usage', ar: 'الاستخدام', en: 'Usage', minRole: 'admin' },
  { id: 'payments', ar: 'المدفوعات', en: 'Payments', minRole: 'admin' },
  { id: 'roles', ar: 'الأدوار والصلاحيات', en: 'Roles and permissions', minRole: 'admin' },
  { id: 'prices', ar: 'الباقات والأسعار', en: 'Packages and prices', minRole: 'super_admin' },
  { id: 'audit', ar: 'سجل التدقيق', en: 'Audit log', minRole: 'super_admin' },
];

export function isStaffRole(role: string | null | undefined): boolean {
  return role === 'support' || role === 'admin' || role === 'super_admin';
}

/** Sections this role may open, in display order. Unknown or missing roles get none. */
export function sectionsFor(role: string | null | undefined): AdminSection[] {
  const rank = RANK[role as AdminRole] ?? 0;
  return ADMIN_SECTIONS.filter(s => rank >= RANK[s.minRole]);
}

export function pathForSection(id: AdminSectionId): string {
  return `/admin/${id}`;
}

/** The section named by a path like /admin/users (a trailing slash is fine), or null. */
export function sectionFromPath(path: string): AdminSectionId | null {
  const m = /^\/admin\/([a-z]+)\/?$/.exec(path);
  const hit = m && ADMIN_SECTIONS.find(s => s.id === m[1]);
  return hit ? hit.id : null;
}

/** The section to show: the one in the URL if the role may use it, else the first allowed one, else null. */
export function resolveSection(path: string, role: string | null | undefined): AdminSectionId | null {
  const allowed = sectionsFor(role);
  const wanted = sectionFromPath(path);
  if (wanted && allowed.some(s => s.id === wanted)) return wanted;
  return allowed[0]?.id ?? null;
}
