'use client';
import { useCallback, useContext, useEffect, useState } from 'react';
import { RouteInitialContext } from './route-initial';
import { buildUrl, decideNav, parseLocation, screenFor, type Screen } from './route-state';

const here = () => location.pathname + location.search;

/**
 * The only history writer and the only popstate listener (FX-01).
 * The screen always comes from the URL, so a remount or a Back press shows the same page.
 * navigate: page, tab, section, model detail. close: a full-screen dialog (back when we opened it, else replace).
 */
export function useRoute() {
  const initial = useContext(RouteInitialContext);
  const [screen, setScreen] = useState<Screen>(() => initial ?? screenFor('home'));
  useEffect(() => {
    const sync = () => setScreen(parseLocation(location));
    sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  const apply = useCallback((url: string, opts: { replace?: boolean; closing?: boolean }) => {
    const prev = (history.state as { prev?: string | null } | null)?.prev ?? null;
    const mode = decideNav(here(), url, { ...opts, prev });
    if (mode === 'none') return;
    if (mode === 'back') { history.back(); return; } // popstate updates the screen
    history[mode === 'push' ? 'pushState' : 'replaceState']({ wasl: 1, prev: mode === 'push' ? here() : prev }, '', url);
    setScreen(parseLocation(new URL(url, location.origin)));
  }, []);
  const navigate = useCallback((to: Screen | string, opts: { replace?: boolean } = {}) => apply(typeof to === 'string' ? to : buildUrl(to), opts), [apply]);
  const close = useCallback((base: Screen) => apply(buildUrl(base), { closing: true }), [apply]);
  return { screen, navigate, close };
}
