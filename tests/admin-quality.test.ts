import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { loadQuality } from '../components/admin';
import { pathForSection, resolveSection, sectionsFor } from '../lib/admin-nav';

// AD-16 Quality and bugs tab.
const admin = readFileSync(path.resolve(__dirname, '../components/admin.tsx'), 'utf8');
const incident = (id: string, resolvedAt: number | null) => ({ id, title: 't-' + id, body: '', status: resolvedAt ? 'resolved' : 'open', severity: 'major', createdAt: 1, resolvedAt });
const fakeFetch = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
const fakeApi = (models: unknown, incidents: unknown[]) => (async (p: string) => {
  if (p.startsWith('/api/v1/models')) { if (models instanceof Error) throw models; return models; }
  if (p === '/api/admin/incidents') return { incidents };
  throw new Error('unexpected ' + p);
}) as never;

describe('admin Quality tab (AD-16)', () => {
  it('every staff role sees it at /admin/quality; a customer does not', () => {
    for (const role of ['support', 'admin', 'super_admin']) expect(sectionsFor(role).map(s => s.id)).toContain('quality');
    expect(sectionsFor('customer').map(s => s.id)).not.toContain('quality');
    expect(pathForSection('quality')).toBe('/admin/quality');
    expect(resolveSection('/admin/quality', 'support')).toBe('quality');
  });

  it('reads health, the deployed version, a real catalog count and only the open incidents', async () => {
    const q = await loadQuality(fakeFetch(200, { status: 'ok', database: 'available', inference: 'not_configured', billing: 'available', email: 'available', version: '0123456789ab' }), fakeApi({ meta: { total: 342, live: true } }, [incident('a', null), incident('b', 5)]));
    expect(q.healthHttp).toBe(200);
    expect(q.health?.version).toBe('0123456789ab');
    expect(q.models).toBe(342);
    expect(q.open.map(i => i.id)).toEqual(['a']);
    expect(q.modelsLive).toBe(true);
    expect(q.capped).toBe(false);
  });

  it('a degraded server (503) still shows its report, and a dead catalog shows as a failed check, not as zero', async () => {
    const q = await loadQuality(fakeFetch(503, { status: 'degraded', database: 'unavailable', inference: 'not_configured', billing: 'not_configured', email: 'not_configured', version: 'unknown' }), fakeApi(new Error('down'), []));
    expect(q.healthHttp).toBe(503);
    expect(q.health?.database).toBe('unavailable');
    expect(q.models).toBeNull();
  });

  it('no answer at all from health gives null, never a made-up ok', async () => {
    const q = await loadQuality((async () => { throw new Error('offline'); }) as unknown as typeof fetch, fakeApi({ meta: { total: 1 } }, []));
    expect(q.health).toBeNull();
    expect(q.healthHttp).toBeNull();
  });

  it('the tab says a 200 alone is not proof, says when the version is unknown, and does not pretend to have a test result', () => {
    expect(admin).toContain("'A 200 alone is not proof, so this reads real data'");
    expect(admin).toContain("'Unknown: the release did not record it'");
    expect(admin).toContain("'Not stored in the app yet'");
    expect(admin).toContain("{tab === 'quality' && <QualityTab tr={tr} fmt={fmt} />}");
  });

  it('says when the catalog is a saved copy and when the incident list may be cut at 50', async () => {
    const many = Array.from({ length: 50 }, (_, i) => incident('x' + i, 5));
    const q = await loadQuality(fakeFetch(200, { status: 'ok', database: 'available', inference: 'available', billing: 'available', email: 'available', version: 'unknown' }), fakeApi({ meta: { total: 10, live: false } }, many));
    expect(q.modelsLive).toBe(false);
    expect(q.capped).toBe(true);
    expect(admin).toContain("' (saved copy, not live)'");
    expect(admin).toContain("tr('يعمل جزئيًا', 'Degraded')");
    expect(admin).toContain('<b><bdi>{i.title}</bdi></b>');
  });

  it('an incidents failure fails the whole check, so the tab shows an error and never an empty list', async () => {
    const failing = (async (p: string) => { if (p === '/api/admin/incidents') throw new Error('403'); return { meta: { total: 1 } }; }) as never;
    await expect(loadQuality(fakeFetch(200, {}), failing)).rejects.toThrow('403');
  });
});
