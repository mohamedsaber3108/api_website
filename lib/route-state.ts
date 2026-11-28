import { ADMIN_SECTIONS } from './admin-nav';

/** Pure route logic (FX-01): URL <-> screen state, and push/replace/back/none. No React, no window. */
export const DASHBOARD_TABS = ['overview', 'keys', 'usage', 'billing', 'support', 'settings'] as const;
export type DashboardTab = (typeof DASHBOARD_TABS)[number];
export const PAGES = ['models', 'providers', 'rankings', 'pricing', 'playground', 'docs', 'dashboard', 'use-cases', 'support', 'trust', 'status', 'admin', 'login', 'register', 'forgot-password', 'reset-password', 'verify-email', 'terms', 'privacy', 'refund', 'acceptable-use'] as const;
export type PageId = 'home' | 'not-found' | (typeof PAGES)[number];
/** sub: dashboard tab or admin section. params: model id (models, playground) or legal version (v). */
export type Screen = { page: PageId; sub: string | null; params: Record<string, string> };
export type Loc = { pathname: string; search: string };
export type NavMode = 'push' | 'replace' | 'back' | 'none';

/** The one query key each page owns. Other query strings (auth tokens) are left alone and never rebuilt. */
const PARAM_KEY: Record<string, string | undefined> = { models: 'model', playground: 'model', terms: 'v', privacy: 'v', refund: 'v', 'acceptable-use': 'v' };
const NOT_FOUND: Screen = { page: 'not-found', sub: null, params: {} };

export function screenFor(page: string, sub: string | null = null, params: Record<string, string> = {}): Screen {
  const s = page === 'dashboard' && sub === 'overview' ? null : sub;
  return { page: page as PageId, sub: s, params };
}

export function parseLocation(loc: Loc): Screen {
  const segs = loc.pathname.split('/').filter(Boolean);
  if (segs.length === 0) return screenFor('home');
  const page = segs[0];
  if (!(PAGES as readonly string[]).includes(page)) return NOT_FOUND;
  if (page === 'admin') {
    if (segs.length === 1) return screenFor('admin');
    if (segs.length === 2 && ADMIN_SECTIONS.some(s => s.id === segs[1])) return screenFor('admin', segs[1]);
    return NOT_FOUND;
  }
  if (segs.length > 1) return NOT_FOUND;
  const q = new URLSearchParams(loc.search);
  if (page === 'dashboard') {
    const tab = q.get('tab');
    return screenFor('dashboard', tab && (DASHBOARD_TABS as readonly string[]).includes(tab) ? tab : null);
  }
  const key = PARAM_KEY[page];
  const val = key ? q.get(key) : null;
  return screenFor(page, null, key && val ? { [key]: val } : {});
}

export function parseUrl(url: string): Screen {
  return parseLocation(new URL(url, 'http://local'));
}

export function buildUrl(s: Screen): string {
  if (s.page === 'home') return '/';
  if (s.page === 'not-found') return '/not-found';
  if (s.page === 'admin') return s.sub ? `/admin/${s.sub}` : '/admin';
  const q = new URLSearchParams();
  if (s.page === 'dashboard') { if (s.sub && s.sub !== 'overview') q.set('tab', s.sub); }
  else { const k = PARAM_KEY[s.page]; if (k && s.params[k]) q.set(k, s.params[k]); }
  const qs = q.toString();
  return `/${s.page}${qs ? `?${qs}` : ''}`;
}

function normalizeUrl(u: string): string {
  const i = u.indexOf('?');
  const path = (i < 0 ? u : u.slice(0, i)).replace(/\/+$/, '') || '/';
  return i < 0 ? path : path + u.slice(i);
}

/**
 * How to move from the current URL to the next one.
 * Same URL: none (no duplicate entry). Normal move: push, or replace when asked.
 * closing (a full-screen dialog closes): back when the previous entry is the page under the dialog, else replace.
 * prev is the URL stored in history.state when we pushed the current entry.
 */
export function decideNav(current: string, next: string, opts: { replace?: boolean; closing?: boolean; prev?: string | null } = {}): NavMode {
  const a = normalizeUrl(current);
  const b = normalizeUrl(next);
  if (a === b) return 'none';
  if (opts.closing) return opts.prev && normalizeUrl(opts.prev) === b ? 'back' : 'replace';
  return opts.replace ? 'replace' : 'push';
}
