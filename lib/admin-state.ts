import { ApiError, errorMessage } from './client-api';
import { approvalCodeMessage } from './admin-error';

export type ErrorInfo = { status?: number; code?: string; message: string };
export type Fetch<T> = { data: T | null; error: ErrorInfo | null; loading: boolean; updatedAt: number | null };
export type ViewState = 'loading' | 'empty' | 'forbidden' | 'error' | 'stale' | 'success';
type Tr = (ar: string, en: string) => string;

const MFA_CODES = ['mfa_required', 'mfa_recent_required', 'mfa_not_configured'];

export function toErrorInfo(e: unknown): ErrorInfo {
  if (e instanceof ApiError) return { status: e.status, code: e.code, message: errorMessage(e) };
  return { message: errorMessage(e) };
}

export function isForbidden(e: ErrorInfo): boolean {
  return e.status === 401 || e.status === 403 || (!!e.code && MFA_CODES.includes(e.code));
}

/** Maps one fetch result to one screen state. A failure never maps to 'empty' or 'success'. */
export function viewState<T>(f: Pick<Fetch<T>, 'data' | 'error' | 'loading'>, isEmpty?: (d: T) => boolean): ViewState {
  if (f.data === null) {
    if (f.error && !f.loading) return isForbidden(f.error) ? 'forbidden' : 'error';
    return 'loading';
  }
  if (f.error) return 'stale';
  return isEmpty?.(f.data) ? 'empty' : 'success';
}

/** One-language text for an error or a no-permission state. */
export function errorText(e: ErrorInfo, tr: Tr): string {
  if (e.code === 'mfa_not_configured') return tr('التحقق بخطوتين غير مُهيّأ على الخادم، لذلك لا تُعرض هذه البيانات.', 'Two-step verification is not set up on the server, so this data is not shown.');
  if (e.code === 'mfa_required' || e.code === 'mfa_recent_required') return tr('أكمل التحقق بخطوتين ثم أعد المحاولة.', 'Complete two-step verification, then try again.');
  const known = approvalCodeMessage(e.code, tr);
  if (known) return known;
  if (e.status === 401) return tr('انتهت جلستك. سجّل الدخول من جديد.', 'Your session ended. Sign in again.');
  if (e.status === 403) return tr('ليست لديك صلاحية لعرض هذه الشاشة.', 'You do not have permission to view this screen.');
  return tr('تعذّر التحميل: ', 'Could not load: ') + e.message;
}
