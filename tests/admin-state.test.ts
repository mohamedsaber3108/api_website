import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../lib/client-api';
import { errorText, toErrorInfo, viewState } from '../lib/admin-state';

const err = (status: number, code?: string) => toErrorInfo(new ApiError('boom', status, code));
const list = (d: { a: number[] }) => d.a.length === 0;

describe('viewState', () => {
  it('maps each case', () => {
    expect(viewState({ data: null, error: null, loading: true })).toBe('loading');
    expect(viewState({ data: { a: [] }, error: null, loading: false }, list)).toBe('empty');
    expect(viewState({ data: { a: [1] }, error: null, loading: false }, list)).toBe('success');
    expect(viewState({ data: null, error: err(403), loading: false })).toBe('forbidden');
    expect(viewState({ data: null, error: err(401), loading: false })).toBe('forbidden');
    expect(viewState({ data: null, error: err(403, 'mfa_required'), loading: false })).toBe('forbidden');
    expect(viewState({ data: null, error: err(503, 'mfa_not_configured'), loading: false })).toBe('forbidden');
    expect(viewState({ data: null, error: err(500), loading: false })).toBe('error');
    expect(viewState({ data: { a: [1] }, error: err(500), loading: false }, list)).toBe('stale');
  });
  it('a failure is never empty or success', () => {
    for (const e of [err(500), err(403), new Error('x') && toErrorInfo(new Error('x'))]) {
      expect(['error', 'forbidden']).toContain(viewState({ data: null, error: e, loading: false }, list));
    }
  });
  it('error text is one language and names the cause', () => {
    const ar = (a: string) => a;
    const en = (_a: string, e: string) => e;
    expect(errorText(err(403), en)).toBe('You do not have permission to view this screen.');
    expect(errorText(err(403, 'mfa_required'), ar)).not.toMatch(/[A-Za-z]/);
    expect(errorText(err(503, 'mfa_not_configured'), en)).toMatch(/not set up/);
    expect(errorText(err(500), en)).toBe('Could not load: boom');
  });
});

describe('admin screens do not hide failures as zero', () => {
  const read = (p: string) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
  const admin = read('../components/admin.tsx');
  const settings = read('../components/admin-settings.tsx');
  it('no numeric fallback for API values', () => {
    expect(admin).not.toMatch(/\?\?\s*0\b/);
    expect(admin).not.toMatch(/\?\?\s*['"](--|…)['"]/);
  });
  it('every tab loads through useAdminLoad', () => {
    expect(admin.match(/useAdminLoad\(/g)?.length).toBe(12); // 7 tabs + Engines (API-ENG-01) + Quality (AD-16) + Prices (O19-11e) + Payments (AD-10) + Usage (O19-11f)
    expect(settings.match(/useAdminLoad\(/g)?.length).toBe(1);
    expect(admin).not.toMatch(/setItems|setUsers|setTickets|setData\(/);
  });
});
