'use client';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { Activity, BarChart3, CreditCard, Cpu, FileClock, Gauge, KeyRound, LayoutDashboard, Package, LifeBuoy, Puzzle, ShieldCheck, SlidersHorizontal, Users } from 'lucide-react';
import { api, ApiError, errorMessage, usd, type SessionInfo } from '../lib/client-api';
import { approvalCodeMessage } from '../lib/admin-error';
import StateView, { useAdminLoad } from './ui/state-view';
import Dialog from './dialog';
import MfaPanel from './mfa';
import SettingsTab from './admin-settings';
import SessionTimeout from './session-timeout';
import ConfirmDialog from './confirm-dialog';
import { pathForSection, resolveSection, sectionsFor, type AdminSectionId } from '../lib/admin-nav';
import DataTable from './data-table';
import { fmtAmount, fmtNum, type Lang } from '../lib/format';
import { ROLE_ACTIONS, ROLE_TEXT, STAFF_ROLES, roleMay, sectionMatrix } from '../lib/admin-roles';

type Tab = AdminSectionId;
const ICONS: Record<AdminSectionId, typeof Users> = { overview: LayoutDashboard, users: Users, approvals: ShieldCheck, tickets: LifeBuoy, models: Cpu, settings: SlidersHorizontal, incidents: Activity, engines: Puzzle, audit: FileClock, quality: Gauge, prices: Package, roles: KeyRound, payments: CreditCard, usage: BarChart3 };
type Overview = { users: { total: number; last30Days: number }; activeKeys: number; openTickets: number; revenueLast30DaysMinor: number; usageLast30Days: { requests: number; billedMicroUsd: number; providerMicroUsd: number }; customerCreditsOutstandingMicroUsd: number; recentSignups: { id: string; email: string; name: string | null; createdAt: number }[]; period?: { days: number; since: number; generatedAt: number }; funnel?: { registered: number; verified: number; withKey: number; firstCall: number; paid: number }; rates?: { refund: number | null; callFailure: number | null } };
type User = { id: string; email: string; name: string | null; role: string; status: string; provider: string; emailVerified: boolean; createdAt: number; lastLoginAt: number | null; balanceMicroUsd: number };
type Ticket = { id: string; email: string; name: string; subject: string; status: string; priority: string; createdAt: number; updatedAt: number | null };
type Msg = { id: string; authorRole: string; authorName: string; body: string; createdAt: number };
type Incident = { id: string; title: string; body: string; status: string; severity: string; createdAt: number; resolvedAt: number | null };
type AuditEvent = { id: string; seq: number | null; actorId: string | null; actorEmail: string | null; actorRole: string | null; action: string; targetType: string | null; targetId: string | null; ip: string | null; createdAt: number; meta: unknown; before: unknown; after: unknown; reason: string | null; result: 'success' | 'denied' | 'failed' | null };
type Req = { id: string; kind: 'credit_adjustment' | 'role_change' | 'flag_change'; status: string; payload: { amountUsd?: number; note?: string; role?: string; from?: string; flag?: string }; reason: string; target: { id: string; email: string | null }; requestedBy: { id: string; email: string | null }; createdAt: number; expiresAt: number };
type ModelCfg = { modelId: string; enabled: boolean; markupPercent: number | null; note: string | null; updatedAt: number };

export default function AdminConsole({ lang, session, path, onNavigate }: { lang: 'ar' | 'en'; session: SessionInfo; path: string; onNavigate: (path: string, replace?: boolean) => void }) {
  const ar = lang === 'ar';
  const tr = (a: string, e: string) => (ar ? a : e);
  const isSuper = session.user?.role === 'super_admin';
  const isAdmin = session.user?.role === 'admin' || isSuper;
  // The tab comes from the URL. A missing, unknown or forbidden /admin/<x> shows the first section this role may use (the server still enforces).
  const allowed = sectionsFor(session.user?.role);
  const tab: Tab = resolveSection(path, session.user?.role) ?? 'overview';
  const prod = session.environment === 'production';
  // A forbidden or unknown /admin/<x> shows another section: correct the address bar without adding a history entry.
  useEffect(() => { const want = pathForSection(tab); if (path !== want) onNavigate(want, true); }, [path, tab, onNavigate]);
  // All staff (support too, SEC-3b) must pass MFA before any admin data loads.
  const [mfa, setMfa] = useState<'checking' | 'ok' | 'need'>('checking');
  const [mfaReason, setMfaReason] = useState('');
  useEffect(() => { api<{ verified: boolean }>('/api/auth/mfa/status').then(s => setMfa(s.verified ? 'ok' : 'need')).catch(() => setMfa('need')); }, []);
  // Step-up shows the MFA panel above the console; the console stays mounted so a typed credit form is not lost (WCAG 3.3.7).
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const stepUp = () => { setMfaReason(tr('لتعديل الرصيد أدخل رمزًا جديدًا (صالح ١٥ دقيقة). ما كتبته محفوظ.', 'To change credit, enter a fresh code (valid for 15 minutes). What you typed is kept.')); setStepUpOpen(true); };
  const fmt = (t: number) => new Date(t).toLocaleString(ar ? 'ar-EG' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' });

  if (mfa !== 'ok') return <main className="inner-page"><section className="page-heading section"><span className="section-kicker" lang="en">WASL / ADMIN</span><h1>{tr('لوحة الإدارة', 'Admin console')}</h1><div className="page-heading-art">◈</div></section>
    <section className="section">{mfa === 'checking' ? <p className="muted" role="status">{tr('جارٍ التحميل…', 'Loading…')}</p> : <MfaPanel tr={tr} reason={mfaReason} onVerified={() => { setMfaReason(''); setMfa('ok'); }} />}</section></main>;
  return <main className="inner-page"><section className="page-heading section"><span className="section-kicker" lang="en">WASL / ADMIN</span><h1>{tr('لوحة الإدارة', 'Admin console')}</h1><div className="page-heading-art">◈</div></section>
    <SessionTimeout tr={tr} />
    <section className="section"><div role="note" aria-label={tr('المنتج والبيئة', 'Product and environment')} style={prod ? { border: '1px solid var(--line)', borderRadius: 8, padding: '6px 12px', background: 'var(--surface)', color: 'var(--ink)' } : { border: '2px dashed currentColor', borderRadius: 8, padding: '6px 12px', background: 'var(--surface-alt)', color: 'var(--ink)', fontWeight: 600 }}>
      <b lang="en">Wasl AI</b> · {tr('لوحة الإدارة', 'Admin')}{session.environment && <> · <b>{prod ? tr('بيئة الإنتاج', 'Production environment') : tr('بيئة تطوير، ليست الإنتاج', 'Development environment, not production')}</b></>}</div></section>
    {stepUpOpen && <section className="section"><MfaPanel tr={tr} reason={mfaReason} onVerified={() => { setMfaReason(''); setStepUpOpen(false); }} /></section>}
    <section className="section dashboard-app"><nav className="dash-nav" aria-label={tr('أقسام الإدارة', 'Admin sections')}><div className="dash-tablist">{allowed.map(s => { const Icon = ICONS[s.id]; return <button key={s.id} type="button" aria-current={tab === s.id ? 'page' : undefined} className={tab === s.id ? 'dash-selected' : ''} onClick={() => onNavigate(pathForSection(s.id))}><Icon size={18} />{tr(s.ar, s.en)}</button>; })}</div></nav>
      <div className="dash-body" id="admin-panel">
        {tab === 'overview' && <OverviewTab tr={tr} fmt={fmt} />}
        {tab === 'users' && <UsersTab tr={tr} fmt={fmt} onStepUp={stepUp} isSuper={isSuper} />}
        {tab === 'approvals' && <ApprovalsTab tr={tr} fmt={fmt} me={session.user?.id ?? ''} isSuper={isSuper} />}
        {tab === 'tickets' && <TicketsTab tr={tr} fmt={fmt} />}
        {tab === 'models' && <ModelsTab tr={tr} fmt={fmt} />}
        {tab === 'settings' && <SettingsTab tr={tr} fmt={fmt} />}
        {tab === 'incidents' && <IncidentsTab tr={tr} fmt={fmt} canEdit={isAdmin} />}
        {tab === 'engines' && <EnginesTab tr={tr} fmt={fmt} />}
        {tab === 'quality' && <QualityTab tr={tr} fmt={fmt} />}
        {tab === 'payments' && <PaymentsTab tr={tr} fmt={fmt} />}
        {tab === 'usage' && <UsageTab tr={tr} fmt={fmt} />}
        {tab === 'roles' && <RolesTab tr={tr} />}
        {tab === 'prices' && (isSuper ? <PricesTab tr={tr} fmt={fmt} /> : <div className="dash-panel"><h3>{tr('الباقات والأسعار', 'Packages and prices')}</h3><p className="muted" role="status">{tr('الأسعار للمديرين الأعلى فقط.', 'Prices are for super admins only.')}</p></div>)}
        {tab === 'audit' && (isSuper ? <AuditTab tr={tr} fmt={fmt} /> : <div className="dash-panel"><h3>{tr('سجل التدقيق', 'Audit log')}</h3><p className="muted" role="status">{tr('سجل التدقيق للمديرين الأعلى فقط.', 'The audit log is for super admins only.')}</p></div>)}
      </div></section></main>;
}

type P = { tr: (a: string, e: string) => string; fmt: (t: number) => string };

/** Arabic and English text for the approval error codes. Unknown errors show the server message. */
function apiMsg(e: unknown, tr: P['tr']): string {
  if (e instanceof ApiError) {
    const d = e.data as { message_ar?: string; message_en?: string } | undefined;
    if (e.code === 'no_second_approver') return tr(d?.message_ar ?? 'لا يوجد مدير ثانٍ للموافقة.', d?.message_en ?? e.message);
    const known = approvalCodeMessage(e.code, tr);
    if (known) return known;
  }
  return errorMessage(e);
}

type EnginesInfo = { generated_at: string; engines: { name: string; description: string; version: string; enabled: boolean; health: { last_ok_at: string | null; last_error: string | null }; subscribed_events: string[] }[] };

function EnginesTab({ tr, fmt }: P) {
  const fetchEngines = useCallback(() => api<EnginesInfo>('/api/admin/engines'), []);
  const er = useAdminLoad(fetchEngines, d => d.engines.length === 0);
  const list = er.data?.engines ?? [];
  return <div className="dash-panel"><div className="panel-head"><h3>{tr('المحركات', 'Engines')}</h3></div>
    <StateView r={er} tr={tr} fmt={fmt} emptyText={tr('لا توجد محركات.', 'No engines.')}><DataTable caption={tr('المحركات', 'Engines')} heads={[tr('المحرك', 'Engine'), tr('الإصدار', 'Version'), tr('الحالة', 'State'), tr('آخر نجاح', 'Last OK'), tr('آخر خطأ', 'Last error'), tr('الأحداث', 'Events')]}>{list.map(e => <tr key={e.name}><th scope="row"><b lang="en">{e.name}</b><br /><small lang="en">{e.description}</small></th><td><bdi dir="ltr">{e.version}</bdi></td><td>{e.enabled ? tr('مفعّل', 'Enabled') : tr('معطّل', 'Disabled')}</td><td>{e.health.last_ok_at ? fmt(Date.parse(e.health.last_ok_at)) : '-'}</td><td><bdi dir="ltr">{e.health.last_error ?? '-'}</bdi></td><td><bdi dir="ltr">{e.subscribed_events.join(', ') || '-'}</bdi></td></tr>)}</DataTable></StateView>
    <p className="muted">{tr('الحالة لكل نسخة خادم وتبدأ من جديد عند إعادة التشغيل.', 'Health is per server instance and resets on restart.')}</p></div>;
}

/** AD-16 Quality and bugs: is the site really up, which release runs, what is broken now. A 200 alone is not proof,
 * so one row reads real data (the model catalog). Read-only; it uses the public health route, the models route and incidents. */
type Health = { status: string; database: string; inference: string; billing: string; email: string; version: string };
type Quality = { health: Health | null; healthHttp: number | null; models: number | null; modelsLive: boolean; open: Incident[]; capped: boolean };
export async function loadQuality(get: typeof fetch = fetch, call: typeof api = api): Promise<Quality> {
  const health = await get('/api/v1/health', { cache: 'no-store' }).then(async r => ({ http: r.status, body: (await r.json().catch(() => null)) as Health | null })).catch(() => ({ http: null, body: null }));
  const cat = await call<{ meta?: { total?: number; live?: boolean } }>('/api/v1/models?limit=1').then(d => ({ total: typeof d.meta?.total === 'number' ? d.meta.total : null, live: d.meta?.live === true })).catch(() => ({ total: null, live: false }));
  const { incidents } = await call<{ incidents: Incident[] }>('/api/admin/incidents');
  // The incidents route returns the newest 50; capped says an older open incident may be missing from the list.
  return { health: health.body, healthHttp: health.http, models: cat.total, modelsLive: cat.live, open: incidents.filter(i => i.resolvedAt == null), capped: incidents.length >= 50 };
}
function QualityTab({ tr, fmt }: P) {
  const fetchQuality = useCallback(() => loadQuality(), []);
  const q = useAdminLoad(fetchQuality);
  const n = (x: number) => fmtNum(x, tr('ar', 'en') as Lang);
  const h = q.data?.health ?? null;
  const word = (v: string | undefined) => v === 'ok' || v === 'available' ? tr('يعمل', 'Working') : v === 'not_configured' ? tr('غير مُعدّ', 'Not set up') : v === 'degraded' ? tr('يعمل جزئيًا', 'Degraded') : v ? tr('متعطّل', 'Down') : tr('لا رد', 'No answer');
  const sev = (v: string) => v === 'critical' ? tr('حرج', 'Critical') : v === 'major' ? tr('كبير', 'Major') : v === 'minor' ? tr('بسيط', 'Minor') : v;
  const sha = h?.version && h.version !== 'unknown' ? h.version : null;
  const rows: [string, React.ReactNode, string][] = q.data ? [
    [tr('الخادم', 'Server'), <>{word(h?.status)} <small className="muted">(<bdi dir="ltr">HTTP {q.data.healthHttp ?? '-'}</bdi>)</small></>, tr('مسار الصحة /api/v1/health', 'Health route /api/v1/health')],
    [tr('قاعدة البيانات', 'Database'), word(h?.database), tr('استعلام فعلي على القاعدة', 'A real query on the database')],
    [tr('فحص وظيفي', 'Functional check'), q.data.models == null ? tr('فشل: الكتالوج لم يرد', 'Failed: the catalog did not answer') : tr(n(q.data.models) + ' نموذجًا في الكتالوج', n(q.data.models) + ' models in the catalog') + (q.data.modelsLive ? '' : tr(' (نسخة محفوظة، ليست مباشرة)', ' (saved copy, not live)')), tr('رد 200 وحده ليس دليلًا، لذا نقرأ بيانات حقيقية', 'A 200 alone is not proof, so this reads real data')],
    [tr('الإصدار المنشور', 'Deployed version'), sha ? <bdi dir="ltr"><code>{sha}</code></bdi> : tr('غير معروف: النشر لم يسجّل الإصدار', 'Unknown: the release did not record it'), tr('أول 12 حرفًا من الـ commit', 'First 12 characters of the commit')],
    [tr('الاستدلال والفوترة والبريد', 'Inference, billing, e-mail'), <>{word(h?.inference)} · {word(h?.billing)} · {word(h?.email)}</>, tr('مفعّل أم غير مُعدّ في هذه البيئة', 'Set up or not in this environment')],
    [tr('آخر تشغيل للاختبارات', 'Last test run'), tr('غير محفوظ في التطبيق بعد', 'Not stored in the app yet'), tr('نتيجة الاختبارات في كل PR تحت Local CI', 'Each PR records its test result under Local CI')],
  ] : [];
  const open = q.data?.open ?? [];
  return <div className="dash-panel"><div className="panel-head"><h3>{tr('الجودة والأعطال', 'Quality and bugs')}</h3><button type="button" className="pill-link" onClick={() => { void q.reload(); }}>{tr('افحص الآن', 'Check now')}</button></div>
    <StateView r={q} tr={tr} fmt={fmt}><DataTable caption={tr('فحوص الجودة', 'Quality checks')} heads={[tr('الفحص', 'Check'), tr('النتيجة', 'Result'), tr('ما يقيسه', 'What it measures')]}>{rows.map(([k, v, d]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td><td><small className="muted">{d}</small></td></tr>)}</DataTable>
      <h4>{tr('حوادث مفتوحة', 'Open incidents')} ({n(open.length)})</h4>
      {open.length === 0 ? <p className="muted" role="status">{tr('لا توجد حوادث مفتوحة.', 'No open incidents.')}</p> : <ul>{open.map(i => <li key={i.id}><b><bdi>{i.title}</bdi></b> <small className="muted">· {sev(i.severity)} · {fmt(i.createdAt)}</small></li>)}</ul>}
      {q.data?.capped && <p className="muted">{tr('القائمة تقرأ أحدث 50 حادثة فقط؛ قد توجد حادثة مفتوحة أقدم في تبويب الحوادث.', 'This list reads the newest 50 incidents only; an older open one may be in the Incidents tab.')}</p>}
      {q.updatedAt && <p className="muted">{tr('آخر فحص', 'Last checked')}: {fmt(q.updatedAt)}</p>}
    </StateView></div>;
}

/** O19-11f / O19-11h: platform usage, read-only (GET /api/admin/usage, the same summary the CSV export uses). Totals, error rate,
 * billed vs provider cost, the top 25 models and each day. Real rows only; a period with no calls says so. */
type UsageTotals = { requests: number; errors: number; inputTokens: number; outputTokens: number; costMicroUsd: number; providerCostMicroUsd: number };
type UsageInfo = { days: number; totals: UsageTotals | null; unpriced?: { requests: number; costMicroUsd: number }; byModel: { model: string; requests: number; inputTokens: number; outputTokens: number; costMicroUsd: number }[]; daily: { day: string; requests: number; tokens: number; costMicroUsd: number }[] };
export function usageFigures(t: UsageTotals | null) {
  // Number(): SQL sums can come back as strings from some drivers; never join them as text.
  const v = (x: unknown) => Number(x ?? NaN);
  if (!t || !(v(t.requests) > 0)) return null;
  const errorRate = v(t.errors) / v(t.requests);
  const margin = v(t.costMicroUsd) - v(t.providerCostMicroUsd);
  return { errorRate, marginMicroUsd: margin, tokens: v(t.inputTokens) + v(t.outputTokens) };
}
function UsageTab({ tr, fmt }: P) {
  const [days, setDays] = useState(30);
  const fetchUsage = useCallback(() => api<UsageInfo>('/api/admin/usage?days=' + days), [days]);
  const ur = useAdminLoad(fetchUsage, d => !d.totals || Number(d.totals.requests) === 0);
  const lang = tr('ar', 'en') as Lang;
  const n = (x: number) => fmtNum(Number(x), lang);
  const money = (micro: number) => <bdi dir="ltr">{fmtAmount(Math.round(Number(micro) / 10_000), 'USD', lang)}</bdi>;
  const t = ur.data?.totals ?? null;
  const f = usageFigures(t);
  return <div className="dash-panel"><div className="panel-head"><h3>{tr('الاستخدام', 'Usage')}</h3>
      <label>{tr('الفترة', 'Period')} <select value={days} onChange={e => setDays(Number(e.target.value))}>{[7, 30, 90].map(d => <option key={d} value={d}>{tr('آخر ' + n(d) + ' يومًا', 'Last ' + n(d) + ' days')}</option>)}</select></label></div>
    <StateView r={ur} tr={tr} fmt={fmt} emptyText={tr('لا توجد طلبات API في هذه الفترة.', 'No API calls in this period.')}>
      {t && f && <DataTable caption={tr('المجموع', 'Totals')} heads={[tr('الطلبات', 'Requests'), tr('نسبة الأخطاء', 'Error rate'), tr('الرموز', 'Tokens'), tr('المحصَّل من العملاء', 'Billed to customers'), tr('تكلفة المزوّد', 'Provider cost'), tr('الهامش', 'Margin')]}><tr><td>{n(t.requests)}</td><td><bdi dir="ltr">{fmtNum(f.errorRate * 100, lang, { maximumFractionDigits: 1 })}%</bdi> <small className="muted">({n(t.errors)})</small></td><td>{n(f.tokens)}</td><td>{money(t.costMicroUsd)}</td><td>{money(t.providerCostMicroUsd)}</td><td>{money(f.marginMicroUsd)}</td></tr></DataTable>}
      {ur.data?.unpriced && ur.data.unpriced.requests > 0 && <p className="muted" role="note">{tr('عدد الطلبات بلا تكلفة مزوّد مسجّلة (صفوف قديمة): ', 'Calls with no recorded provider cost (older rows): ')}<bdi dir="ltr">{n(ur.data.unpriced.requests)}</bdi>{tr('، ومحصَّلها ', ', billed ')}{money(ur.data.unpriced.costMicroUsd)}{tr('. الهامش أعلى من الحقيقي بقدر تكلفتها.', '. The margin is higher than the real one by their cost.')}</p>}
      <DataTable caption={tr('أعلى 25 نموذجًا حسب التكلفة', 'Top 25 models by cost')} heads={[tr('النموذج', 'Model'), tr('الطلبات', 'Requests'), tr('رموز الإدخال', 'Input tokens'), tr('رموز الإخراج', 'Output tokens'), tr('المحصَّل', 'Billed')]}>{(ur.data?.byModel ?? []).map(m => <tr key={m.model}><th scope="row"><bdi dir="ltr">{m.model}</bdi></th><td>{n(m.requests)}</td><td>{n(m.inputTokens)}</td><td>{n(m.outputTokens)}</td><td>{money(m.costMicroUsd)}</td></tr>)}</DataTable>
      <DataTable caption={tr('كل يوم (UTC؛ أول يوم قد يكون جزئيًا)', 'Each day (UTC; the first day may be partial)')} heads={[tr('اليوم', 'Day'), tr('الطلبات', 'Requests'), tr('الرموز', 'Tokens'), tr('المحصَّل', 'Billed')]}>{(ur.data?.daily ?? []).map(d => <tr key={d.day}><th scope="row"><bdi dir="ltr">{d.day}</bdi></th><td>{n(d.requests)}</td><td>{n(d.tokens)}</td><td>{money(d.costMicroUsd)}</td></tr>)}</DataTable>
      <p className="muted">{tr('المبالغ مقرّبة إلى أقرب سنت؛ أقل من سنت يظهر 0.00.', 'Amounts are rounded to the cent; less than a cent shows as 0.00.')}</p>
      {ur.updatedAt && <p className="muted">{tr('آخر تحديث', 'Last updated')}: {fmt(ur.updatedAt)}</p>}
    </StateView></div>;
}

/** AD-10 / O19-11d: payments, read-only (GET /api/admin/payments). No refund or change button.
 * Billing is gated by PAYMENT_PROVIDER plus the Stripe keys (lib/server/config.ts paymentProvider); this tab never changes it. Stub-provider rows are labelled test data, so they never read as real money. */
type AdminPayment = { id: string; userId: string; email: string | null; provider: string; amountMinor: number; currency: string; creditMicroUsd: number; refundedMinor: number; status: string; createdAt: number; test: boolean };
type PaymentsInfo = { provider: 'stripe' | 'stub' | null; period: { days: number; since: number }; counts: Record<string, number>; testCounts: Record<string, number>; payments: AdminPayment[]; nextBefore: number | null };
export const PAYMENT_STATUS_TEXT: Record<string, [string, string]> = {
  pending: ['قيد الانتظار', 'Pending'], paid: ['مدفوع', 'Paid'], failed: ['فشل', 'Failed'], expired: ['انتهت المهلة', 'Expired'],
  refunded: ['مسترد', 'Refunded'], partially_refunded: ['مسترد جزئيًا', 'Partly refunded'],
};
function PaymentsTab({ tr, fmt }: P) {
  const [status, setStatus] = useState('');
  const [before, setBefore] = useState<number | null>(null);
  const fetchPayments = useCallback(() => {
    const q = new URLSearchParams();
    if (status) q.set('status', status);
    if (before) q.set('before', String(before));
    const qs = q.toString();
    return api<PaymentsInfo>('/api/admin/payments' + (qs ? '?' + qs : ''));
  }, [status, before]);
  const pr = useAdminLoad(fetchPayments, d => d.payments.length === 0);
  const lang = tr('ar', 'en') as Lang;
  const line = (c: Record<string, number>) => Object.keys(PAYMENT_STATUS_TEXT).map(s => st(s) + ' ' + (typeof c[s] === 'number' ? fmtNum(c[s], lang) : '-')).join(' · ');
  const st = (s: string) => (PAYMENT_STATUS_TEXT[s] ? tr(...PAYMENT_STATUS_TEXT[s]) : s);
  const d = pr.data;
  const providerLine = !d ? '' : d.provider === null ? tr('الدفع غير مفعّل في هذه البيئة.', 'Billing is off in this environment.') : d.provider === 'stub' ? tr('مزوّد الدفع تجريبي: لا تُحصَّل أموال حقيقية.', 'The payment provider is the test stub: no real money is taken.') : tr('مزوّد الدفع: Stripe.', 'Payment provider: Stripe.');
  return <div className="dash-panel"><div className="panel-head"><h3>{tr('المدفوعات', 'Payments')}</h3>
      <label>{tr('الحالة', 'Status')} <select value={status} onChange={e => { setStatus(e.target.value); setBefore(null); }}><option value="">{tr('الكل', 'All')}</option>{Object.keys(PAYMENT_STATUS_TEXT).map(s => <option key={s} value={s}>{st(s)}</option>)}</select></label></div>
    {d && <p className="muted">{providerLine} {tr('للقراءة فقط: لا تعديل ولا استرداد من هنا.', 'Read-only: no change or refund from here.')}</p>}
    {d && <p className="muted">{tr('آخر 30 يومًا، مزوّد حقيقي', 'Last 30 days, real provider')}: {line(d.counts)}</p>}
    {d && Object.values(d.testCounts).some(n => n > 0) && <p className="muted">{tr('بيانات تجريبية (المزوّد التجريبي)، لا تُحتسب أعلاه', 'Test data (stub provider), not counted above')}: {line(d.testCounts)}</p>}
    <StateView r={pr} tr={tr} fmt={fmt} emptyText={status ? tr('لا توجد مدفوعات بهذه الحالة.', 'No payments with this status.') : tr('لا توجد مدفوعات بعد.', 'No payments yet.')}><DataTable caption={tr('المدفوعات', 'Payments')} heads={[tr('الوقت', 'Time'), tr('العميل', 'Customer'), tr('المبلغ', 'Amount'), tr('الرصيد', 'Credit'), tr('المسترد', 'Refunded'), tr('الحالة', 'Status'), tr('المزوّد', 'Provider')]}>{(d?.payments ?? []).map(p => <tr key={p.id}><td>{fmt(p.createdAt)}</td><td><bdi dir="ltr">{p.email ?? p.userId}</bdi></td><td><bdi dir="ltr">{fmtAmount(p.amountMinor, p.currency, lang)}</bdi></td><td><bdi dir="ltr">{fmtAmount(Math.round(p.creditMicroUsd / 10_000), 'USD', lang)}</bdi></td><td>{p.refundedMinor > 0 ? <bdi dir="ltr">{fmtAmount(p.refundedMinor, p.currency, lang)}</bdi> : '-'}</td><td>{st(p.status)}</td><td><bdi dir="ltr">{p.provider}</bdi>{p.test && <> <small className="muted">({tr('بيانات تجريبية', 'test data')})</small></>}</td></tr>)}</DataTable>
</StateView>
    {/* Outside the state view, so an empty older page still offers the way back to the newest. */}
    <div className="form-row">{before && <button type="button" className="pill-link" onClick={() => setBefore(null)}>{tr('الأحدث', 'Newest')}</button>}{d?.nextBefore && <button type="button" className="pill-link" onClick={() => setBefore(d.nextBefore)}>{tr('أقدم', 'Older')}</button>}</div></div>;
}

/** AD-07 / O19-11c: read-only roles catalogue. Built from the menu list and the server checks (lib/admin-roles.ts), not typed numbers. */
function RolesTab({ tr }: { tr: P['tr'] }) {
  const yes = (v: boolean) => (v ? <span role="img" aria-label={tr('مسموح', 'Allowed')}>✓</span> : <span role="img" aria-label={tr('غير مسموح', 'Not allowed')} className="muted">—</span>);
  const heads = [tr('القسم', 'Section'), ...STAFF_ROLES.map(r => tr(ROLE_TEXT[r].ar, ROLE_TEXT[r].en))];
  return <div className="dash-panel"><div className="panel-head"><h3>{tr('الأدوار والصلاحيات', 'Roles and permissions')}</h3></div>
    <p className="muted">{tr('ثلاثة أدوار للفريق. كل دور يملك ما قبله. كل حساب فريق يحتاج MFA. الخادم يتحقق من كل طلب؛ هذا الجدول يعرض ما يتحقق منه.', 'Three staff roles. Each role has everything the one before has. Every staff account needs MFA. The server checks every request; this table shows what it checks.')}</p>
    <ul>{STAFF_ROLES.map(r => <li key={r}><b>{tr(ROLE_TEXT[r].ar, ROLE_TEXT[r].en)}</b> <bdi dir="ltr"><code>{r}</code></bdi>: {tr(ROLE_TEXT[r].arDo, ROLE_TEXT[r].enDo)}</li>)}</ul>
    <DataTable caption={tr('من يفتح كل قسم', 'Who can open each section')} heads={heads}>{sectionMatrix().map(s => <tr key={s.id}><th scope="row">{tr(s.ar, s.en)}</th>{STAFF_ROLES.map(r => <td key={r}>{yes(s.roles[r])}</td>)}</tr>)}</DataTable>
    <DataTable caption={tr('الإجراءات الحساسة', 'Sensitive actions')} heads={[tr('الإجراء', 'Action'), ...STAFF_ROLES.map(r => tr(ROLE_TEXT[r].ar, ROLE_TEXT[r].en)), tr('فحص إضافي', 'Extra check')]}>{ROLE_ACTIONS.map(a => <tr key={a.id}><th scope="row">{tr(a.ar, a.en)}</th>{STAFF_ROLES.map(r => <td key={r}>{yes(roleMay(r, a.minRole))}</td>)}<td><small>{tr(a.arCheck, a.enCheck)}</small></td></tr>)}</DataTable></div>;
}

/** O19-10e / O19-11e: the credit packages and their price in each currency, read from price_points (the same rows checkout
 * uses). Read-only for now: a price change still goes through PUT /api/admin/prices (fresh MFA, 50% confirm, audit). */
type AdminPricePoint = { id: string; packageId: string; currency: string; amountMinor: number; credits: number; active: boolean; updatedAt: number; updatedBy: string | null };
export function pricesByPackage(rows: AdminPricePoint[]): { packageId: string; prices: AdminPricePoint[] }[] {
  const order = ['USD', 'EGP', 'SAR'];
  // Smallest package first (credits are micro-USD of credit), like the checkout list.
  const size = (id: string) => Math.min(...rows.filter(r => r.packageId === id).map(r => r.credits));
  const ids = [...new Set(rows.map(r => r.packageId))].sort((a, b) => size(a) - size(b) || a.localeCompare(b));
  return ids.map(packageId => ({ packageId, prices: rows.filter(r => r.packageId === packageId).sort((a, b) => order.indexOf(a.currency) - order.indexOf(b.currency)) }));
}
function PricesTab({ tr, fmt }: P) {
  const fetchPrices = useCallback(() => api<{ allowedCurrencies: string[]; prices: AdminPricePoint[] }>('/api/admin/prices'), []);
  const pr = useAdminLoad(fetchPrices, d => d.prices.length === 0);
  const lang = tr('ar', 'en') as Lang;
  const groups = pricesByPackage(pr.data?.prices ?? []);
  const missing = (g: { prices: AdminPricePoint[] }) => (pr.data?.allowedCurrencies ?? []).filter(c => !g.prices.some(p => p.currency === c && p.active));
  return <div className="dash-panel"><div className="panel-head"><h3>{tr('الباقات والأسعار', 'Packages and prices')}</h3></div>
    <p className="muted">{tr('هذه هي الأسعار التي تقرؤها صفحة الدفع. لا تحويل عملات: كل سعر مكتوب كما هو. التعديل عبر واجهة الأسعار مع رمز MFA حديث وسجل تدقيق.', 'These are the prices checkout reads. No currency conversion: each price is stored as typed. Changes go through the prices API with a fresh MFA code and an audit row.')}</p>
    <StateView r={pr} tr={tr} fmt={fmt} emptyText={tr('لا توجد أسعار. صفحة الدفع لن تعرض باقات.', 'No prices. Checkout will show no packages.')}><DataTable caption={tr('الباقات والأسعار', 'Packages and prices')} heads={[tr('الباقة', 'Package'), tr('العملة', 'Currency'), tr('السعر', 'Price'), tr('الرصيد', 'Credits'), tr('الحالة', 'State'), tr('آخر تعديل', 'Last change')]}>{groups.map(g => g.prices.map((p, i) => <tr key={p.id}>{i === 0 && <th scope="row" rowSpan={g.prices.length}><bdi dir="ltr"><code>{g.packageId}</code></bdi>{missing(g).length > 0 && <><br /><small className="muted">{tr('بلا سعر فعّال في', 'No active price in')} <bdi dir="ltr">{missing(g).join(', ')}</bdi></small></>}</th>}<td><bdi dir="ltr">{p.currency}</bdi></td><td><bdi dir="ltr">{fmtAmount(p.amountMinor, p.currency, lang)}</bdi></td><td><bdi dir="ltr">{usd(p.credits)}</bdi> {tr('رصيد', 'credit')}</td><td>{p.active ? tr('فعّال', 'Active') : tr('موقوف', 'Off')}</td><td>{fmt(p.updatedAt)}</td></tr>))}</DataTable></StateView></div>;
}

type Funnel = NonNullable<Overview['funnel']>;
/** AD-03: each funnel step with its definition, so a number never stands without what it counts. */
export function funnelSteps(f: Funnel, tr: (ar: string, en: string) => string) {
  return [
    { id: 'registered', count: f.registered, label: tr('سجّل', 'Signed up'), def: tr('أنشأ حسابًا خلال الفترة', 'created an account in the period') },
    { id: 'verified', count: f.verified, label: tr('أكّد البريد', 'Verified e-mail'), def: tr('أكّد عنوان بريده', 'confirmed the e-mail address') },
    { id: 'withKey', count: f.withKey, label: tr('أنشأ مفتاحًا', 'Created a key'), def: tr('أنشأ مفتاح API واحدًا على الأقل', 'created at least one API key') },
    { id: 'firstCall', count: f.firstCall, label: tr('أول طلب', 'First call'), def: tr('أرسل طلبًا واحدًا على الأقل', 'sent at least one API call') },
    { id: 'paid', count: f.paid, label: tr('دفع', 'Paid'), def: tr('أتمّ دفعة واحدة على الأقل', 'completed at least one payment') },
  ];
}

function OverviewTab({ tr, fmt }: P) {
  const fetchOverview = useCallback(() => api<Overview>('/api/admin/overview'), []);
  const ov = useAdminLoad(fetchOverview);
  const o = ov.data;
  if (!o) return <StateView r={ov} tr={tr} fmt={fmt} />;
  const lang = tr('ar', 'en') as Lang;
  const n = (x: number) => fmtNum(x, lang);
  const margin = o.usageLast30Days.billedMicroUsd - o.usageLast30Days.providerMicroUsd;
  // A missing rate (nothing to divide by) shows a dash, never 0%.
  const pct = (r: number | null | undefined) => (r == null ? '—' : fmtNum(r * 100, lang, { maximumFractionDigits: 1 }) + '%');
  return <StateView r={ov} tr={tr} fmt={fmt}><p className="muted" role="status">{tr('البيانات حتى', 'As of')} {ov.updatedAt ? fmt(ov.updatedAt) : ''}</p><div className="stat-grid four">
    <div className="stat-card"><span>{tr('المستخدمون', 'Users')}</span><strong>{n(o.users.total)}</strong><small>+{n(o.users.last30Days)} {tr('خلال ٣٠ يومًا', '/ 30d')}</small></div>
    <div className="stat-card"><span>{tr('إيراد 30 يومًا', 'Revenue 30d')}</span><strong><bdi dir="ltr">${fmtNum(o.revenueLast30DaysMinor / 100, lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</bdi></strong></div>
    <div className="stat-card"><span>{tr('طلبات 30 يومًا', 'Requests 30d')}</span><strong>{n(o.usageLast30Days.requests)}</strong><small>{tr('هامش', 'margin')} {usd(margin, 4)}</small></div>
    <div className="stat-card"><span>{tr('أرصدة العملاء', 'Customer credits')}</span><strong>{usd(o.customerCreditsOutstandingMicroUsd)}</strong></div>
    <div className="stat-card"><span>{tr('مفاتيح فعّالة', 'Active keys')}</span><strong>{n(o.activeKeys)}</strong></div>
    <div className="stat-card"><span>{tr('تذاكر مفتوحة', 'Open tickets')}</span><strong>{n(o.openTickets)}</strong></div>
    {o.rates && <div className="stat-card"><span>{tr('نسبة الاسترداد', 'Refund rate')}</span><strong>{pct(o.rates.refund)}</strong><small>{tr('المبلغ المسترد ÷ المدفوع، ٣٠ يومًا', 'refunded ÷ paid amount, 30d')}</small></div>}
    {o.rates && <div className="stat-card"><span>{tr('نسبة فشل الطلبات', 'Call failure rate')}</span><strong>{pct(o.rates.callFailure)}</strong><small>{tr('طلبات غير ناجحة ÷ كل الطلبات، ٣٠ يومًا', 'failed ÷ all calls, 30d')}</small></div>}
  </div>{o.funnel && <div className="dash-panel"><h3>{tr('مسار التفعيل', 'Activation funnel')}</h3>
    <p className="muted">{tr('الحسابات التي سُجّلت خلال آخر ', 'Accounts that signed up in the last ')}<bdi dir="ltr">{n(o.period?.days ?? 30)}</bdi>{tr(' يومًا، وكم منها بلغ كل خطوة (في أي وقت).', ' days, and how many of them reached each step (at any time).')}</p>
    <DataTable caption={tr('مسار التفعيل', 'Activation funnel')} heads={[tr('الخطوة', 'Step'), tr('العدد', 'Count'), tr('من المسجلين', 'Of sign-ups')]}>{funnelSteps(o.funnel, tr).map(s => <tr key={s.id}><th scope="row">{s.label}<br /><small className="muted">{s.def}</small></th><td><bdi dir="ltr">{n(s.count)}</bdi></td><td><bdi dir="ltr">{pct(o.funnel!.registered > 0 ? s.count / o.funnel!.registered : null)}</bdi></td></tr>)}</DataTable></div>}
  <div className="dash-panel"><h3>{tr('أحدث التسجيلات', 'Recent sign-ups')}</h3><div className="rows">{o.recentSignups.length === 0 && <p className="muted">{tr('لا تسجيلات جديدة.', 'No recent sign-ups.')}</p>}{o.recentSignups.map(u => <div key={u.id}><span><b>{u.name || u.email}</b><small>{u.email} · {fmt(u.createdAt)}</small></span></div>)}</div></div></StateView>;
}

function UsersTab({ tr, fmt, onStepUp, isSuper }: P & { onStepUp: () => void; isSuper: boolean }) {
  const [q, setQ] = useState('');

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [credit, setCredit] = useState<{ id: string; amount: string; note: string } | null>(null);
  const [promote, setPromote] = useState<{ id: string; email: string; role: string; reason: string; error: string } | null>(null);
  const [suspend, setSuspend] = useState<User | null>(null);
  const fetchUsers = useCallback(() => api<{ users: User[] }>(`/api/admin/users?q=${encodeURIComponent(q)}`), [q]);
  const ur = useAdminLoad(fetchUsers, d => d.users.length === 0);
  const users = ur.data?.users ?? [];
  const load = ur.reload;
  const sent = () => setNotice(tr('أُرسل الطلب. يجب أن يوافق عليه مدير آخر خلال ٢٤ ساعة. تجده في تبويب الموافقات.', 'Request sent. Another admin must approve it within 24 hours. See the Approvals tab.'));
  const patch = async (id: string, body: object) => { try { await api(`/api/admin/users/${id}`, { method: 'PATCH', body }); await load(); } catch (e) { setError(apiMsg(e, tr)); } };
  const isAdminLevel = (r: string) => r === 'admin' || r === 'super_admin';
  return <div className="dash-panel"><div className="panel-head"><h3>{tr('المستخدمون', 'Users')}</h3><input aria-label={tr('بحث بالبريد أو الاسم', 'Search email or name')} placeholder={tr('بحث بالبريد أو الاسم', 'Search email or name')} value={q} onChange={e => setQ(e.target.value)} /></div>
    {error && <p className="live-error" role="alert">{error}</p>}
    {notice && <p className="notice-ok" role="status">{notice}</p>}
    <StateView r={ur} tr={tr} fmt={fmt} emptyText={tr('لا يوجد مستخدمون مطابقون.', 'No matching users.')}><DataTable caption={tr('المستخدمون', 'Users')} heads={[tr('المستخدم', 'User'), tr('طريقة الدخول', 'Sign-in'), tr('حالة البريد', 'Email status'), tr('تاريخ الإنشاء', 'Created'), tr('الرصيد', 'Balance'), tr('إجراءات', 'Actions')]}>{users.map(u => <Fragment key={u.id}><tr><th scope="row"><b><bdi>{u.name || u.email}</bdi></b>{u.name && <><br /><small><bdi>{u.email}</bdi></small></>}</th><td>{u.provider}</td><td>{u.emailVerified ? tr('مؤكد', 'Verified') : tr('غير مؤكد', 'Unverified')}</td><td>{fmt(u.createdAt)}</td><td><bdi dir="ltr">{usd(u.balanceMicroUsd, 4)}</bdi></td><td>
      <span className="row-actions">
        <select aria-label={tr('الدور', 'Role')} value={u.role} disabled={u.status === 'deleted' || (!isSuper && isAdminLevel(u.role))} onChange={e => { const role = e.target.value; if (isAdminLevel(role)) setPromote({ id: u.id, email: u.email, role, reason: '', error: '' }); else patch(u.id, { role }); }}><option>customer</option><option>support</option>{(isSuper || u.role === 'admin') && <option>admin</option>}{(isSuper || u.role === 'super_admin') && <option>super_admin</option>}</select>
        {u.status !== 'deleted' && <button className="pill-link" disabled={!isSuper && isAdminLevel(u.role)} onClick={() => setSuspend(u)}>{u.status === 'active' ? tr('فعّال', 'Active') : u.status === 'suspended' ? tr('موقوف', 'Suspended') : u.status}</button>}
        <button className="pill-link" onClick={() => setCredit({ id: u.id, amount: '', note: '' })}>{tr('رصيد', 'Credit')}</button></span></td></tr>
      {credit?.id === u.id && <tr><td colSpan={6}><form className="form-row" onSubmit={async e => { e.preventDefault(); try { await api(`/api/admin/users/${u.id}/credits`, { method: 'POST', body: { amountUsd: Number(credit.amount), note: credit.note, requestKey: crypto.randomUUID() } }); setCredit(null); setError(''); sent(); await load(); } catch (err) { if (err instanceof ApiError && (err.code === 'mfa_recent_required' || err.code === 'mfa_required')) onStepUp(); else setError(apiMsg(err, tr)); } }}>
        <input type="number" step="0.01" required aria-label={tr('المبلغ بالدولار (موجب أو سالب)', 'Amount in USD (+/-)')} placeholder="USD (+/-)" value={credit.amount} onChange={e => setCredit({ ...credit, amount: e.target.value })} /><input required minLength={3} aria-label={tr('السبب', 'Reason')} placeholder={tr('السبب', 'Reason')} value={credit.note} onChange={e => setCredit({ ...credit, note: e.target.value })} /><button className="button-dark">{tr('طلب موافقة', 'Request approval')}</button><button type="button" className="link" aria-label={tr('إغلاق', 'Close')} onClick={() => setCredit(null)}>×</button></form></td></tr>}</Fragment>)}</DataTable></StateView>
    {promote && <Dialog title={<>{tr('طلب ترقية إلى ', 'Request promotion to ')}<bdi>{promote.role}</bdi></>} onClose={() => setPromote(null)}>
      <form className="auth-form" onSubmit={async e => { e.preventDefault(); try { await api(`/api/admin/users/${promote.id}`, { method: 'PATCH', body: { role: promote.role, reason: promote.reason.trim(), requestKey: crypto.randomUUID() } }); setPromote(null); setError(''); sent(); } catch (err) { setPromote({ ...promote, error: apiMsg(err, tr) }); } }}>
        <p><bdi>{promote.email}</bdi></p>
        <label>{tr('سبب الترقية', 'Reason for the promotion')}<textarea required minLength={3} maxLength={200} value={promote.reason} onChange={e => setPromote({ ...promote, reason: e.target.value })} /></label>
        <p className="muted">{tr('لن تُطبَّق الترقية قبل موافقة مدير أعلى آخر.', 'The promotion is not applied until another super admin approves it.')}</p>
        {promote.error && <p className="live-error" role="alert">{promote.error}</p>}
        <div className="modal-actions"><button className="button-dark">{tr('إرسال الطلب', 'Send request')}</button><button type="button" className="pill-link" onClick={() => setPromote(null)}>{tr('إلغاء', 'Cancel')}</button></div></form></Dialog>}
    {suspend && <ConfirmDialog title={suspend.status === 'active' ? tr('إيقاف الحساب', 'Suspend account') : tr('إعادة التفعيل', 'Reactivate account')} message={<>{suspend.status === 'active' ? tr('إيقاف الحساب وإلغاء مفاتيحه؟', 'Suspend this account and revoke its keys?') : tr('إعادة تفعيل هذا الحساب؟', 'Reactivate this account?')} <bdi>{suspend.email}</bdi></>} confirmLabel={suspend.status === 'active' ? tr('إيقاف', 'Suspend') : tr('إعادة التفعيل', 'Reactivate')} cancelLabel={tr('رجوع', 'Cancel')} onCancel={() => setSuspend(null)} onConfirm={() => { const u = suspend; setSuspend(null); patch(u.id, { status: u.status === 'active' ? 'suspended' : 'active' }); }} />}
  </div>;
}

function ApprovalsTab({ tr, fmt, me, isSuper }: P & { me: string; isSuper: boolean }) {
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState<{ req: Req; action: 'approve' | 'reject' } | null>(null);
  // Typed reasons live here, not in the dialog, so a step-up (or closing with Esc) does not lose them (WCAG 3.3.7).
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [stepUp, setStepUp] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [busy, setBusy] = useState(false);
  const fetchReqs = useCallback(() => api<{ requests: Req[] }>('/api/admin/requests'), []);
  const rq = useAdminLoad(fetchReqs, d => d.requests.length === 0);
  const items = rq.data?.requests ?? [];
  const load = rq.reload;
  const describe = (r: Req) => r.kind === 'flag_change' ? <>{tr('تشغيل الاستدلال المدفوع', 'Turn on paid inference')} (<bdi>{String(r.payload.flag)}</bdi>)</> : r.kind === 'credit_adjustment' ? <>{tr('رصيد ', 'Credit ')}<bdi>{r.payload.amountUsd == null ? '—' : usd(r.payload.amountUsd * 1e6)}</bdi>{tr(' إلى ', ' for ')}<bdi>{r.target.email}</bdi></> : <>{tr('ترقية ', 'Promote ')}<bdi>{r.target.email}</bdi>{tr(' إلى ', ' to ')}<bdi>{String(r.payload.role)}</bdi></>;
  const canApprove = (r: Req) => r.requestedBy.id !== me && r.target.id !== me && (r.kind !== 'role_change' || isSuper);
  const close = () => { setOpen(null); setStepUp(false); setDialogError(''); };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!open) return;
    setBusy(true); setDialogError('');
    try {
      await api(`/api/admin/requests/${open.req.id}`, { method: 'POST', body: { action: open.action, reason: (reasons[open.req.id] ?? '').trim() } });
      const doneId = open.req.id;
      setReasons(old => Object.fromEntries(Object.entries(old).filter(([k]) => k !== doneId)));
      setNotice(open.action === 'approve' ? tr('تمت الموافقة وطُبّق التغيير.', 'Approved. The change was applied.') : tr('تم إنهاء الطلب.', 'The request was closed.'));
      close(); await load();
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'mfa_recent_required' || err.code === 'mfa_required')) setStepUp(true);
      else { setDialogError(apiMsg(err, tr)); if (err instanceof ApiError && ['request_expired', 'request_closed', 'request_stale'].includes(err.code ?? '')) load(); }
    } finally { setBusy(false); }
  };
  const title = open ? (open.action === 'approve' ? tr('الموافقة على الطلب', 'Approve request') : open.req.requestedBy.id === me ? tr('إلغاء طلبك', 'Cancel your request') : tr('رفض الطلب', 'Reject request')) : '';
  return <div className="dash-panel"><h3>{tr('طلبات تنتظر موافقة', 'Requests waiting for approval')}</h3>
    <p className="muted">{tr('كل تعديل رصيد وكل ترقية لمدير يحتاج موافقة شخص آخر. تنتهي الطلبات بعد ٢٤ ساعة.', 'Every credit change and every promotion to admin needs a second person. Requests expire after 24 hours.')}</p>
    {notice && <p className="notice-ok" role="status">{notice}</p>}
    <StateView r={rq} tr={tr} fmt={fmt} emptyText={tr('لا توجد طلبات تنتظر موافقة.', 'No requests are waiting.')}><DataTable caption={tr('طلبات تنتظر موافقة', 'Requests waiting for approval')} heads={[tr('الطلب', 'Request'), tr('طلب من', 'Requested by'), tr('تاريخ الطلب', 'Created'), tr('ينتهي', 'Expires'), tr('السبب', 'Reason'), tr('إجراءات', 'Actions')]}>{items.map(r => <tr key={r.id}><th scope="row"><b>{describe(r)}</b></th><td><bdi>{r.requestedBy.email}</bdi></td><td>{fmt(r.createdAt)}</td><td>{fmt(r.expiresAt)}</td><td>{r.reason}</td><td>
      <span className="row-actions">
        {canApprove(r) && <button className="pill-link" onClick={() => setOpen({ req: r, action: 'approve' })}>{tr('موافقة', 'Approve')}</button>}
        {(canApprove(r) || r.requestedBy.id === me || isSuper) && <button className="pill-link" onClick={() => setOpen({ req: r, action: 'reject' })}>{r.requestedBy.id === me ? tr('إلغاء الطلب', 'Cancel request') : tr('رفض', 'Reject')}</button>}
      </span></td></tr>)}</DataTable></StateView>
    {open && <Dialog title={title} onClose={close}>
      {stepUp ? <MfaPanel tr={tr} reason={tr('للموافقة على تعديل رصيد أدخل رمزًا جديدًا (صالح ١٥ دقيقة). ما كتبته محفوظ.', 'To approve a credit change, enter a fresh code (valid for 15 minutes). What you typed is kept.')} onVerified={() => setStepUp(false)} />
      : <form className="auth-form" onSubmit={submit}>
        <dl><dt>{describe(open.req)}</dt><dd>{tr('طلب من', 'Requested by')} <bdi>{open.req.requestedBy.email}</bdi></dd><dd>{tr('السبب', 'Reason')}: {open.req.reason}</dd></dl>
        <label>{tr('سببك', 'Your reason')}<textarea required minLength={3} maxLength={200} value={reasons[open.req.id] ?? ''} onChange={e => setReasons({ ...reasons, [open.req.id]: e.target.value })} /></label>
        {dialogError && <p className="live-error" role="alert">{dialogError}</p>}
        <div className="modal-actions"><button className="button-dark" disabled={busy}>{busy ? tr('جارٍ الإرسال…', 'Sending…') : open.action === 'approve' ? tr('موافقة', 'Approve') : open.req.requestedBy.id === me ? tr('إلغاء الطلب', 'Cancel request') : tr('رفض', 'Reject')}</button><button type="button" className="pill-link" onClick={close}>{tr('إغلاق', 'Close')}</button></div></form>}
    </Dialog>}
  </div>;
}

function TicketsTab({ tr, fmt }: P) {
  const [status, setStatus] = useState('open');

  const [open, setOpen] = useState<{ ticket: Ticket; messages: Msg[] } | null>(null);
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const fetchTickets = useCallback(() => api<{ tickets: Ticket[] }>(`/api/admin/tickets${status ? `?status=${status}` : ''}`), [status]);
  const tk = useAdminLoad(fetchTickets, d => d.tickets.length === 0);
  const tickets = tk.data?.tickets ?? [];
  const load = tk.reload;
  const show = (id: string) => api<{ ticket: Ticket; messages: Msg[] }>(`/api/admin/tickets/${id}`).then(setOpen).catch(e => setError(errorMessage(e)));
  const update = async (body: object) => { if (!open) return; try { await api(`/api/admin/tickets/${open.ticket.id}`, { method: 'PATCH', body }); await show(open.ticket.id); await load(); } catch (e) { setError(errorMessage(e)); } };
  return <div className="dash-panel">{error && <p className="live-error">{error}</p>}
    {open ? <div><button className="link" onClick={() => setOpen(null)}>← {tr('رجوع', 'Back')}</button><h3>{open.ticket.subject}</h3><p className="muted">{open.ticket.name} · {open.ticket.email}</p>
      <div className="form-row"><select value={open.ticket.status} onChange={e => update({ status: e.target.value })}>{['open', 'pending', 'resolved', 'closed'].map(s => <option key={s}>{s}</option>)}</select><select value={open.ticket.priority} onChange={e => update({ priority: e.target.value })}>{['low', 'normal', 'high', 'urgent'].map(s => <option key={s}>{s}</option>)}</select></div>
      <div className="thread">{open.messages.map(m => <div key={m.id} className={m.authorRole === 'staff' ? 'staff' : ''}><small>{m.authorName} · {fmt(m.createdAt)}</small><p>{m.body}</p></div>)}</div>
      <form className="auth-form" onSubmit={async e => { e.preventDefault(); try { await api(`/api/admin/tickets/${open.ticket.id}`, { method: 'POST', body: { body: reply } }); setReply(''); await show(open.ticket.id); await load(); } catch (err) { setError(errorMessage(err)); } }}><textarea required minLength={2} maxLength={4000} value={reply} onChange={e => setReply(e.target.value)} placeholder={tr('رد فريق الدعم…', 'Staff reply…')} /><button className="button-primary">{tr('إرسال الرد', 'Send reply')}</button></form></div>
    : <><div className="panel-head"><h3>{tr('التذاكر', 'Tickets')}</h3><select value={status} onChange={e => setStatus(e.target.value)}><option value="">{tr('الكل', 'All')}</option>{['open', 'pending', 'resolved', 'closed'].map(s => <option key={s}>{s}</option>)}</select></div>
      <StateView r={tk} tr={tr} fmt={fmt} emptyText={tr('لا توجد تذاكر بهذه الحالة.', 'No tickets with this status.')}><div className="rows">{tickets.map(t => <div key={t.id}><span><b>{t.subject}</b><small>{t.email} · {t.priority} · {fmt(t.updatedAt ?? t.createdAt)}</small></span><button className="pill-link" onClick={() => show(t.id)}>{t.status}</button></div>)}</div></StateView></>}</div>;
}

function ModelsTab({ tr, fmt }: P) {

  const [form, setForm] = useState({ modelId: '', enabled: true, markup: '', note: '' });
  const [error, setError] = useState('');
  const fetchModels = useCallback(() => api<{ defaultMarkupPercent: number; configs: ModelCfg[] }>('/api/admin/models'), []);
  const md = useAdminLoad(fetchModels, d => d.configs.length === 0);
  const data = md.data;
  const load = md.reload;
  const save = async (body: { modelId: string; enabled: boolean; markupPercent: number | null; note: string | null }) => { try { await api('/api/admin/models', { method: 'PUT', body }); await load(); } catch (e) { setError(apiMsg(e, tr)); } };
  return <div className="dash-panel"><h3>{tr('النماذج والتسعير', 'Models & pricing')}</h3>{data && <p className="muted">{tr('الهامش الافتراضي', 'Default markup')}: {data.defaultMarkupPercent}% ({tr('يُضبط بالمتغير', 'set via')} <code dir="ltr">DEFAULT_MARKUP_PERCENT</code>)</p>}{error && <p className="live-error">{error}</p>}
    <form className="form-row" onSubmit={e => { e.preventDefault(); save({ modelId: form.modelId.trim(), enabled: form.enabled, markupPercent: form.markup === '' ? null : Number(form.markup), note: form.note || null }); setForm({ modelId: '', enabled: true, markup: '', note: '' }); }}>
      <input required placeholder="provider/model-id" value={form.modelId} onChange={e => setForm({ ...form, modelId: e.target.value })} /><input type="number" min={0} max={500} placeholder={tr('هامش %', 'Markup %')} value={form.markup} onChange={e => setForm({ ...form, markup: e.target.value })} /><label className="chk"><input type="checkbox" checked={form.enabled} onChange={e => setForm({ ...form, enabled: e.target.checked })} />{tr('مفعّل', 'Enabled')}</label><input placeholder={tr('ملاحظة', 'Note')} value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /><button className="button-dark">{tr('حفظ', 'Save')}</button></form>
    <StateView r={md} tr={tr} fmt={fmt} emptyText={tr('لا توجد إعدادات نماذج بعد.', 'No model settings yet.')}><div className="rows">{data?.configs.map(c => <div key={c.modelId}><span><b><bdi dir="ltr">{c.modelId}</bdi></b><small>{c.markupPercent ?? tr('افتراضي', 'default')}% · {c.note || ''} · {fmt(c.updatedAt)}</small></span><button className="pill-link" onClick={() => save({ modelId: c.modelId, enabled: !c.enabled, markupPercent: c.markupPercent, note: c.note })}>{c.enabled ? tr('مفعّل', 'enabled') : tr('معطّل', 'disabled')}</button></div>)}</div></StateView></div>;
}

function IncidentsTab({ tr, fmt, canEdit }: P & { canEdit: boolean }) {

  const [form, setForm] = useState({ title: '', body: '', severity: 'minor' });
  const [error, setError] = useState('');
  const fetchIncidents = useCallback(() => api<{ incidents: Incident[] }>('/api/admin/incidents'), []);
  const inc = useAdminLoad(fetchIncidents, d => d.incidents.length === 0);
  const items = inc.data?.incidents ?? [];
  const load = inc.reload;
  return <div className="dash-panel"><h3>{tr('الحوادث', 'Incidents')}</h3>{error && <p className="live-error">{error}</p>}
    {canEdit && <form className="auth-form" onSubmit={async e => { e.preventDefault(); try { await api('/api/admin/incidents', { method: 'POST', body: form }); setForm({ title: '', body: '', severity: 'minor' }); await load(); } catch (err) { setError(errorMessage(err)); } }}>
      <input required minLength={3} placeholder={tr('العنوان', 'Title')} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /><textarea required minLength={3} placeholder={tr('التفاصيل', 'Details')} value={form.body} onChange={e => setForm({ ...form, body: e.target.value })} /><select value={form.severity} onChange={e => setForm({ ...form, severity: e.target.value })}><option>minor</option><option>major</option><option>critical</option></select><button className="button-dark">{tr('نشر حادثة', 'Publish incident')}</button></form>}
    <StateView r={inc} tr={tr} fmt={fmt} emptyText={tr('لا توجد حوادث.', 'No incidents.')}><div className="rows">{items.map(i => <div key={i.id}><span><b>{i.title}</b><small>{i.severity} · {fmt(i.createdAt)} · {i.body}</small></span>{canEdit ? <select value={i.status} onChange={async e => { try { await api('/api/admin/incidents', { method: 'PATCH', body: { id: i.id, status: e.target.value } }); await load(); } catch (err) { setError(errorMessage(err)); } }}>{['investigating', 'identified', 'monitoring', 'resolved'].map(s => <option key={s}>{s}</option>)}</select> : <span className="role-pill">{i.status}</span>}</div>)}</div></StateView></div>;
}

function AuditTab({ tr, fmt }: P) {
  const empty = { actor: '', action: '', target: '', result: '', from: '', to: '' };
  const [form, setForm] = useState(empty);
  // Filters in use. Changing them (Apply / Clear) starts a new load. Loading, error and stale states come from useAdminLoad.
  const [applied, setApplied] = useState(empty);
  const resultText = (r: AuditEvent['result']) => (r === 'denied' ? tr('مرفوض', 'Denied') : r === 'failed' ? tr('فشل', 'Failed') : r === 'success' ? tr('نجح', 'Success') : tr('قديم', 'Legacy'));
  const fetchAudit = useCallback(() => {
    const f = applied;
    const qs = new URLSearchParams({ limit: '100' });
    for (const k of ['actor', 'action', 'target', 'result'] as const) if (f[k].trim()) qs.set(k, f[k].trim());
    // Dates are the viewer's local days: from 00:00 to 23:59:59.999 of the chosen days.
    if (f.from) qs.set('from', String(new Date(`${f.from}T00:00:00`).getTime()));
    if (f.to) qs.set('to', String(new Date(`${f.to}T23:59:59.999`).getTime()));
    return api<{ events: AuditEvent[] }>(`/api/admin/audit?${qs}`);
  }, [applied]);
  const au = useAdminLoad(fetchAudit, d => d.events.length === 0);
  const events = au.data?.events ?? [];
  const busy = au.loading;
  const field = (id: string, label: string, el: React.ReactNode) => <label htmlFor={id} style={{ display: 'grid', gap: 4 }}>{label}{el}</label>;
  const set = (k: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });
  return <div className="dash-panel"><h3>{tr('سجل التدقيق', 'Audit log')}</h3>
    <form className="auth-form" role="search" aria-label={tr('تصفية سجل التدقيق', 'Filter the audit log')} onSubmit={e => { e.preventDefault(); setApplied(form); }}>
      {field('au-actor', tr('المنفِّذ (المعرّف أو البريد)', 'Actor (id or e-mail)'), <input id="au-actor" value={form.actor} onChange={set('actor')} maxLength={120} />)}
      {field('au-action', tr('الإجراء (جزء من الاسم)', 'Action (part of the name)'), <input id="au-action" value={form.action} onChange={set('action')} maxLength={120} />)}
      {field('au-target', tr('الهدف (المعرّف أو النوع)', 'Target (id or type)'), <input id="au-target" value={form.target} onChange={set('target')} maxLength={120} />)}
      {field('au-result', tr('النتيجة', 'Result'), <select id="au-result" value={form.result} onChange={set('result')}><option value="">{tr('الكل', 'All')}</option><option value="success">{tr('نجح', 'Success')}</option><option value="denied">{tr('مرفوض', 'Denied')}</option><option value="failed">{tr('فشل', 'Failed')}</option></select>)}
      {field('au-from', tr('من تاريخ', 'From date'), <input id="au-from" type="date" value={form.from} onChange={set('from')} />)}
      {field('au-to', tr('إلى تاريخ', 'To date'), <input id="au-to" type="date" value={form.to} onChange={set('to')} />)}
      <button className="button-dark" disabled={busy}>{busy ? tr('جارٍ التحميل…', 'Loading…') : tr('تطبيق', 'Apply')}</button>
      <button type="button" disabled={busy} onClick={() => { setForm(empty); setApplied(empty); }}>{tr('مسح التصفية', 'Clear filters')}</button>
    </form>
    <p className="muted">{tr('الأوقات بتوقيت جهازك.', 'Times are in your local time.')}</p>
    <p role="status" className="muted">{au.data && !busy ? tr(`عدد النتائج: ${fmtNum(events.length, 'ar')}`, `Results: ${fmtNum(events.length, 'en')}`) : ''}</p>
    <StateView r={au} tr={tr} fmt={fmt} emptyText={tr('لا توجد سجلات مطابقة.', 'No matching entries.')}><DataTable caption={tr('سجل التدقيق', 'Audit log')} heads={[tr('الإجراء', 'Action'), tr('النتيجة', 'Result'), tr('الوقت', 'Time'), tr('المنفِّذ', 'Actor'), tr('الهدف', 'Target'), 'IP', tr('السبب', 'Reason'), tr('التغيير', 'Change')]}>{events.map(e => <tr key={e.id}><th scope="row"><b><bdi dir="ltr">{e.action}</bdi></b></th><td><span className="role-pill">{resultText(e.result)}</span></td>
      <td>{fmt(e.createdAt)}</td><td><bdi>{e.actorEmail ?? e.actorId ?? '—'}</bdi>{e.actorRole ? <> (<bdi>{e.actorRole}</bdi>)</> : ''}</td><td><bdi>{e.targetType ?? '—'}:{e.targetId ?? '—'}</bdi></td><td>{e.ip ? <bdi>{e.ip}</bdi> : '—'}</td>
      <td>{e.reason ?? '—'}</td>
      <td>{(e.before != null || e.after != null) ? <small dir="ltr" style={{ overflowWrap: 'anywhere' }}>{tr('قبل', 'Before')}: {JSON.stringify(e.before)} · {tr('بعد', 'After')}: {JSON.stringify(e.after)}</small> : '—'}</td></tr>)}</DataTable></StateView></div>;
}
