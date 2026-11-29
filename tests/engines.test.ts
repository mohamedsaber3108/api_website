import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as enginesRoute from '../app/api/admin/engines/route';
import { clearBus, emit, subscribe } from '../lib/engines/bus';
import { initEngines, resetEnginesForTests } from '../lib/engines/init';
import { all, get, register, status } from '../lib/engines/registry';
import { sectionsFor } from '../lib/admin-nav';
import { makeUser, req, startDb } from './helpers/db';

const mk = (name: string) => ({ name, description: `${name} engine`, version: '1.0.0', enabled: true, setup() {} });
const payload = { userId: 'u1', model: 'm', costMicroUsd: 1 };

describe('engine registry and bus', () => {
  beforeEach(() => { resetEnginesForTests(); vi.restoreAllMocks(); });

  it('register + get + status, and logs once', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    register(mk('a'));
    register(mk('a'));
    expect(info.mock.calls.filter(c => c[0] === 'Engine registered: a')).toHaveLength(1);
    expect(get('a')?.name).toBe('a');
    expect(all()).toHaveLength(1);
    const s = status();
    expect(Number.isNaN(Date.parse(s.generated_at))).toBe(false);
    expect(s.engines[0]).toEqual({ name: 'a', description: 'a engine', version: '1.0.0', enabled: true, health: { last_ok_at: null, last_error: null }, subscribed_events: [] });
  });

  it('a failing handler does not block others, does not throw, and is recorded', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
    register(mk('bad'));
    register(mk('good'));
    const ok = vi.fn();
    subscribe('bad', 'usage.recorded', () => { throw new Error('secret-token-123'); });
    subscribe('good', 'usage.recorded', ok);
    expect(() => emit('usage.recorded', payload)).not.toThrow();
    expect(ok).toHaveBeenCalledOnce();
    const byName = Object.fromEntries(status().engines.map(e => [e.name, e]));
    expect(byName.bad!.health.last_error).toBe('handler_failed:usage.recorded');
    expect(JSON.stringify(status())).not.toContain('secret-token-123');
    expect(byName.good!.health.last_ok_at).not.toBeNull();
    expect(byName.good!.subscribed_events).toEqual(['usage.recorded']);
  });

  it('a rejected async handler is recorded and does not throw', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
    register(mk('async'));
    subscribe('async', 'usage.recorded', async () => { throw new Error('x'); });
    expect(() => emit('usage.recorded', payload)).not.toThrow();
    await new Promise(r => setTimeout(r, 0));
    expect(status().engines[0]!.health.last_error).toBe('handler_failed:usage.recorded');
  });

  it('initEngines is idempotent', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    initEngines();
    initEngines();
    expect(all().map(e => e.name)).toEqual(['usage', 'permissions', 'notifications']);
    expect(info.mock.calls.filter(c => String(c[0]).startsWith('Engine registered:'))).toHaveLength(3);
    expect(status().engines.every(e => e.health.last_ok_at !== null)).toBe(true);
    clearBus();
  });
});

describe('GET /api/admin/engines', () => {
  let h: Awaited<ReturnType<typeof startDb>>;
  beforeAll(async () => { h = await startDb(); });
  afterAll(async () => { await h.dispose(); });
  const get_ = (cookie?: string) => enginesRoute.GET(req('/api/admin/engines', { cookie }), { params: Promise.resolve({}) } as never);

  it('anonymous 401, customer 403', async () => {
    expect((await get_()).status).toBe(401);
    const c = await makeUser({ role: 'customer' });
    expect((await get_(c.cookie)).status).toBe(403);
  });

  it('staff 200 with the contract fields', async () => {
    for (const role of ['support', 'admin']) {
      const u = await makeUser({ role });
      const res = await get_(u.cookie);
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(Object.keys(body).sort()).toEqual(['engines', 'generated_at']);
      const names = body.engines.map((e: { name: string }) => e.name);
      expect(names).toEqual(expect.arrayContaining(['usage', 'permissions']));
      for (const e of body.engines) {
        expect(Object.keys(e).sort()).toEqual(['description', 'enabled', 'health', 'name', 'subscribed_events', 'version']);
        expect(Object.keys(e.health).sort()).toEqual(['last_error', 'last_ok_at']);
        for (const ev of e.subscribed_events) expect(ev).toMatch(/^[a-z]+(\.[a-z_]+)+$/);
      }
    }
  });
});

describe('admin nav: engines section', () => {
  it('staff see it, customers do not', () => {
    for (const role of ['support', 'admin', 'super_admin']) expect(sectionsFor(role).map(s => s.id)).toContain('engines');
    expect(sectionsFor('customer').map(s => s.id)).not.toContain('engines');
  });
});
