'use client';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { errorText, toErrorInfo, viewState, type Fetch, type ViewState } from '../../lib/admin-state';

export type LoadResult<T> = Fetch<T> & { view: ViewState; reload: () => Promise<void> };

/** Loads once and on every change of `fetcher` (keep it in useCallback). A later failure keeps the old data and gives the 'stale' state. */
export function useAdminLoad<T>(fetcher: () => Promise<T>, isEmpty?: (d: T) => boolean): LoadResult<T> {
  const [s, setS] = useState<Fetch<T>>({ data: null, error: null, loading: true, updatedAt: null });
  const seq = useRef(0);
  // The fetcher that produced the data on screen. A new fetcher (new filter or search) drops the old rows,
  // so a failed load never shows the previous filter's rows as "stale".
  const owner = useRef<(() => Promise<T>) | null>(null);
  const reload = useCallback(() => {
    const id = ++seq.current;
    setS(p => (owner.current === fetcher ? { ...p, loading: true } : { data: null, error: null, loading: true, updatedAt: null }));
    return fetcher().then(
      data => { if (id === seq.current) { owner.current = fetcher; setS({ data, error: null, loading: false, updatedAt: Date.now() }); } },
      e => { if (id === seq.current) setS(p => ({ ...p, loading: false, error: toErrorInfo(e) })); },
    );
  }, [fetcher]);
  useEffect(() => { reload(); }, [reload]);
  return { ...s, view: viewState(s, isEmpty), reload };
}

/** Shows the right state for a load. Children render only when there is data (success or stale). */
export default function StateView<T>({ r, tr, fmt, emptyText, emptyAction, children }: { r: LoadResult<T>; tr: (a: string, e: string) => string; fmt: (t: number) => string; emptyText?: string; emptyAction?: ReactNode; children?: ReactNode }) {
  const retry = <button type="button" className="pill-link" onClick={() => { void r.reload(); }}>{tr('إعادة المحاولة', 'Retry')}</button>;
  switch (r.view) {
    case 'loading': return <p className="muted" role="status" aria-live="polite" aria-busy="true">{tr('جارٍ التحميل…', 'Loading…')}</p>;
    case 'empty': return <div><p className="muted" role="status">{emptyText ?? tr('لا توجد بيانات بعد.', 'Nothing here yet.')}</p>{emptyAction}</div>;
    case 'forbidden': return <p className="live-error" role="alert">{r.error ? errorText(r.error, tr) : ''}</p>;
    case 'error': return <div><p className="live-error" role="alert">{r.error ? errorText(r.error, tr) : ''}</p>{retry}</div>;
    default: return <>
      {r.view === 'stale' && <div className="live-error" role="status"><p>{tr('تعذّر التحديث. البيانات أدناه قديمة', 'Refresh failed. The data below is old')}{r.updatedAt ? <> ({tr('آخر تحديث', 'last updated')} {fmt(r.updatedAt)})</> : null}. {r.error ? errorText(r.error, tr) : ''}</p>{retry}</div>}
      {children}</>;
  }
}
