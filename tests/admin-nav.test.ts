import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as session from '../app/api/auth/session/route';
import { ADMIN_SECTIONS, pathForSection, resolveSection, sectionFromPath, sectionsFor } from '../lib/admin-nav';
import { makeUser, req, startDb } from './helpers/db';

const ids = (role: string | null) => sectionsFor(role).map(s => s.id);

describe('admin nav (AD-01)', () => {
  it('section to URL and back is a round trip', () => {
    for (const s of ADMIN_SECTIONS) {
      expect(pathForSection(s.id)).toBe(`/admin/${s.id}`);
      expect(sectionFromPath(pathForSection(s.id))).toBe(s.id);
    }
    expect(sectionFromPath('/admin/users/')).toBe('users');
  });
  it('shows each role only its sections', () => {
    expect(ids('customer')).toEqual([]);
    expect(ids(null)).toEqual([]);
    expect(ids('support')).toEqual(['overview', 'tickets', 'incidents', 'engines', 'quality']);
    expect(ids('admin')).toEqual(['overview', 'users', 'approvals', 'tickets', 'models', 'settings', 'incidents', 'engines', 'quality', 'usage', 'payments', 'roles']);
    expect(ids('super_admin')).toEqual(ADMIN_SECTIONS.map(s => s.id));
  });
  it('every section has an Arabic and an English label', () => {
    for (const s of ADMIN_SECTIONS) { expect(s.ar.length).toBeGreaterThan(0); expect(s.en.length).toBeGreaterThan(0); }
  });
  it('unknown or forbidden paths fall back to the first allowed section', () => {
    expect(sectionFromPath('/admin')).toBeNull();
    expect(sectionFromPath('/admin/nope')).toBeNull();
    expect(sectionFromPath('/admin/users/extra')).toBeNull();
    expect(sectionFromPath('/dashboard')).toBeNull();
    expect(resolveSection('/admin/nope', 'admin')).toBe('overview');
    expect(resolveSection('/admin', 'support')).toBe('overview');
    expect(resolveSection('/admin/users', 'support')).toBe('overview');
    expect(resolveSection('/admin/audit', 'admin')).toBe('overview');
    expect(resolveSection('/admin/audit', 'super_admin')).toBe('audit');
    expect(resolveSection('/admin/tickets', 'support')).toBe('tickets');
    expect(resolveSection('/admin/users', 'customer')).toBeNull();
  });
});

describe('session environment (AD-01)', () => {
  let h: Awaited<ReturnType<typeof startDb>>;
  beforeAll(async () => { h = await startDb(); });
  afterAll(async () => { await h.dispose(); });
  const get = async (cookie?: string) => (await session.GET(req('/api/auth/session', { cookie }), { params: Promise.resolve({}) } as never)).json();

  it('staff get the environment, customers and anonymous callers do not', async () => {
    for (const role of ['support', 'admin', 'super_admin']) {
      const u = await makeUser({ role });
      expect(['development', 'production']).toContain((await get(u.cookie)).environment);
    }
    const c = await makeUser({ role: 'customer' });
    expect(await get(c.cookie)).not.toHaveProperty('environment');
    expect(await get()).not.toHaveProperty('environment');
  });
});
