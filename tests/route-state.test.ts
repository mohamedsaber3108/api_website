import { describe, expect, it } from 'vitest';
import { LEGAL_PAGES } from '../components/legal';
import { ADMIN_SECTIONS } from '../lib/admin-nav';
import { DASHBOARD_TABS, PAGES, buildUrl, decideNav, parseUrl, screenFor, type NavMode, type Screen } from '../lib/route-state';

/** A browser history stack. Each entry remembers the URL it was pushed from (history.state.prev). */
class Browser {
  entries: { url: string; prev: string | null }[] = [{ url: '/', prev: null }];
  i = 0;
  get url() { return this.entries[this.i].url; }
  get prev() { return this.entries[this.i].prev; }
  push(url: string) { this.entries.splice(this.i + 1, Infinity, { url, prev: this.url }); this.i++; }
  replace(url: string) { this.entries[this.i] = { url, prev: this.prev }; }
  back() { if (this.i > 0) this.i--; }
  forward() { if (this.i < this.entries.length - 1) this.i++; }
}

/** Mirrors lib/use-route.ts apply(). */
function nav(b: Browser, to: Screen, o: { replace?: boolean; closing?: boolean } = {}): NavMode {
  const mode = decideNav(b.url, buildUrl(to), { ...o, prev: b.prev });
  if (mode === 'push') b.push(buildUrl(to));
  else if (mode === 'replace') b.replace(buildUrl(to));
  else if (mode === 'back') b.back();
  return mode;
}
const at = (b: Browser) => parseUrl(b.url);

// ---- Step 1: today's behaviour, copied from app/wasl-app.tsx and components/dashboard.tsx ----
const LEGACY_ROUTES = ['models', 'providers', 'rankings', 'pricing', 'playground', 'docs', 'dashboard', 'use-cases', 'support', 'trust', 'status', 'admin', 'login', 'register', 'forgot-password', 'reset-password', 'verify-email', 'terms', 'privacy', 'refund', 'acceptable-use'];
function legacyApp() {
  const b = new Browser();
  const st = { page: 'home', tab: 'overview', detail: false };
  const popPage = () => { const p = b.url.split('/')[1]; st.page = LEGACY_ROUTES.includes(p) ? p : 'home'; };
  return {
    b, st,
    go(p: string) { st.page = p; b.push(p === 'home' ? '/' : `/${p}`); },   // go(): always pushes, even to the same path
    setTab(t: string) { st.tab = t; },                                      // Dashboard setTab: no history
    openDetail() { st.detail = true; },                                     // CatalogExplorer useState: no history
    back() { b.back(); popPage(); },                                        // the popstate handler
  };
}

describe('FX-01 reproduction: what the code does today', () => {
  it('clicking the current page again pushes a duplicate, so Back seems to do nothing', () => {
    const a = legacyApp(); a.go('models'); a.go('models');
    expect(a.b.entries.map(e => e.url)).toEqual(['/', '/models', '/models']);
    a.back(); expect(a.st.page).toBe('models');
  });
  it('a dashboard tab change adds no entry, so Back skips it', () => {
    const a = legacyApp(); a.go('dashboard'); a.setTab('billing');
    expect(a.b.entries).toHaveLength(2);
    a.back(); expect(a.st.page).toBe('home');
  });
  it('opening model detail adds no entry, so Back leaves the page instead of closing it', () => {
    const a = legacyApp(); a.go('models'); a.openDetail();
    a.back(); expect(a.st.page).toBe('home');
  });
  it('an unknown path becomes home', () => {
    const a = legacyApp(); a.go('models'); a.b.push('/nope'); a.back(); a.b.forward(); a.st.page = 'models';
    const p = '/nope'.split('/')[1]; // the popstate handler's rule
    expect(LEGACY_ROUTES.includes(p) ? p : 'home').toBe('home');
  });
});

// ---- Steps 2 and 3: the fixed behaviour ----
describe('route-state', () => {
  it('every page, tab, section and param round-trips', () => {
    for (const p of PAGES) if (p !== 'admin' && p !== 'dashboard') expect(parseUrl(buildUrl(screenFor(p)))).toEqual(screenFor(p));
    for (const t of DASHBOARD_TABS) expect(parseUrl(buildUrl(screenFor('dashboard', t)))).toEqual(screenFor('dashboard', t === 'overview' ? null : t));
    for (const s of ADMIN_SECTIONS) expect(parseUrl(buildUrl(screenFor('admin', s.id)))).toEqual(screenFor('admin', s.id));
    const m = screenFor('models', null, { model: 'openai/gpt-6.1-sol' });
    expect(parseUrl(buildUrl(m))).toEqual(m);
    const v = screenFor('terms', null, { v: '2026-01-01' });
    expect(parseUrl(buildUrl(v))).toEqual(v);
    expect(buildUrl(screenFor('dashboard', 'overview'))).toBe('/dashboard');
    expect(parseUrl('/models/')).toEqual(screenFor('models'));
    expect(buildUrl(screenFor('home'))).toBe('/');
  });
  it('knows every legal page', () => { for (const p of LEGAL_PAGES) expect(PAGES).toContain(p); });
  it('unknown paths are not-found, not home', () => {
    for (const u of ['/nope', '/home', '/models/x', '/admin/zzz', '/admin/users/x', '/Models']) expect(parseUrl(u).page).toBe('not-found');
    expect(parseUrl('/').page).toBe('home');
    expect(parseUrl('/dashboard?tab=zzz')).toEqual(screenFor('dashboard'));
  });
  it('decideNav: same URL is a no-op, otherwise push or replace', () => {
    expect(decideNav('/models', '/models/')).toBe('none');
    expect(decideNav('/models', '/docs')).toBe('push');
    expect(decideNav('/models', '/docs', { replace: true })).toBe('replace');
    expect(decideNav('/models?model=a', '/models', { closing: true, prev: '/models' })).toBe('back');
    expect(decideNav('/models?model=a', '/models', { closing: true, prev: null })).toBe('replace');
  });
  it('Back and Forward walk 6 screens: home, models, model detail, dashboard billing, admin users, legal terms', () => {
    const b = new Browser();
    const walk = [screenFor('home'), screenFor('models'), screenFor('models', null, { model: 'a/b' }), screenFor('dashboard', 'billing'), screenFor('admin', 'users'), screenFor('terms', null, { v: '2026-01-01' })];
    for (const s of walk) nav(b, s);
    expect(b.entries).toHaveLength(6);
    for (let k = 4; k >= 0; k--) { b.back(); expect(at(b)).toEqual(walk[k]); }
    for (let k = 1; k <= 5; k++) { b.forward(); expect(at(b)).toEqual(walk[k]); }
  });
  it('never adds a duplicate entry', () => {
    const b = new Browser();
    for (const s of [screenFor('models'), screenFor('models'), screenFor('dashboard', 'keys'), screenFor('dashboard', 'keys'), screenFor('admin', 'users'), screenFor('admin', 'users')]) nav(b, s);
    const urls = b.entries.map(e => e.url);
    expect(urls).toEqual(['/', '/models', '/dashboard?tab=keys', '/admin/users']);
  });
  it('closing a dialog we opened goes back; a deep-linked one is replaced', () => {
    const b = new Browser(); nav(b, screenFor('models'));
    nav(b, screenFor('models', null, { model: 'a/b' }));
    expect(nav(b, screenFor('models'), { closing: true })).toBe('back');
    expect(b.url).toBe('/models'); expect(b.entries).toHaveLength(3);
    const d = new Browser(); d.replace('/models?model=a%2Fb');
    expect(nav(d, screenFor('models'), { closing: true })).toBe('replace');
    expect(d.url).toBe('/models'); expect(d.entries).toHaveLength(1);
  });
});
