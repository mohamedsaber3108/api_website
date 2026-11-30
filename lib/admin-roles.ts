/** AD-07 / O19-11c: the roles catalogue shown to admins. Pure data, no React. The sections come from ADMIN_SECTIONS, so the
 * table cannot disagree with the menu; the actions below mirror the server checks named in each line. The server still decides. */
import { ADMIN_SECTIONS, sectionsFor, type AdminRole, type AdminSectionId } from './admin-nav';

export type StaffRole = Exclude<AdminRole, 'customer'>;
export const STAFF_ROLES: readonly StaffRole[] = ['support', 'admin', 'super_admin'];

export const ROLE_TEXT: Record<StaffRole, { ar: string; en: string; arDo: string; enDo: string }> = {
  support: { ar: 'الدعم', en: 'Support', arDo: 'يقرأ النظرة العامة والتذاكر والحوادث والمحركات والجودة، ويرد على التذاكر.', enDo: 'Reads overview, tickets, incidents, engines and quality, and answers tickets.' },
  admin: { ar: 'مدير', en: 'Admin', arDo: 'كل ما سبق، ويدير المستخدمين والموافقات والنماذج والإعدادات، ويفتح الحوادث.', enDo: 'All of the above, plus users, approvals, models, settings, and opening incidents.' },
  super_admin: { ar: 'مدير أعلى', en: 'Super admin', arDo: 'كل ما سبق، ويرى سجل التدقيق والأسعار ويغيّر الأسعار.', enDo: 'All of the above, plus the audit log, prices and price changes.' },
};

/** Sensitive actions and the lowest role that may do them, with the extra check the server adds. */
export const ROLE_ACTIONS: readonly { id: string; minRole: StaffRole; ar: string; en: string; arCheck: string; enCheck: string }[] = [
  { id: 'ticket-reply', minRole: 'support', ar: 'الرد على تذكرة', en: 'Reply to a ticket', arCheck: 'جلسة موثّقة بـ MFA', enCheck: 'MFA-verified session' },
  { id: 'incident-open', minRole: 'admin', ar: 'فتح حادثة أو إغلاقها', en: 'Open or close an incident', arCheck: 'جلسة موثّقة بـ MFA، وسجل تدقيق', enCheck: 'MFA-verified session, audit row' },
  { id: 'credit-change', minRole: 'admin', ar: 'تعديل رصيد عميل', en: 'Change a customer credit', arCheck: 'رمز MFA حديث (15 دقيقة)، ثم يوافق مدير آخر قبل التنفيذ، وسجل تدقيق', enCheck: 'Fresh MFA (15 min), then a different admin approves before it applies, audit row' },
  { id: 'flag-change', minRole: 'admin', ar: 'تغيير مفتاح ميزة', en: 'Change a feature flag', arCheck: 'الإيقاف فوري؛ التشغيل ينتظر موافقة مدير آخر. سجل تدقيق', enCheck: 'Turning off applies at once; turning on waits for a different admin to approve. Audit row' },
  { id: 'price-change', minRole: 'super_admin', ar: 'تغيير سعر باقة', en: 'Change a package price', arCheck: 'رمز MFA حديث، وتأكيد لأي تغيير فوق 50%، وسجل تدقيق', enCheck: 'Fresh MFA, confirm above a 50% change, audit row' },
  { id: 'audit-read', minRole: 'super_admin', ar: 'قراءة سجل التدقيق', en: 'Read the audit log', arCheck: 'جلسة موثّقة بـ MFA', enCheck: 'MFA-verified session' },
];

const RANK: Record<StaffRole, number> = { support: 1, admin: 2, super_admin: 3 };
export function roleMay(role: StaffRole, minRole: StaffRole): boolean {
  return RANK[role] >= RANK[minRole];
}

/** One row per admin section: which staff roles may open it, read from the same list the menu uses. */
export function sectionMatrix(): { id: AdminSectionId; ar: string; en: string; roles: Record<StaffRole, boolean> }[] {
  return ADMIN_SECTIONS.map(s => ({ id: s.id, ar: s.ar, en: s.en, roles: { support: sectionsFor('support').some(x => x.id === s.id), admin: sectionsFor('admin').some(x => x.id === s.id), super_admin: sectionsFor('super_admin').some(x => x.id === s.id) } }));
}
