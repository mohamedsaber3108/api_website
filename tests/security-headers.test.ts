import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CSP_HEADER_NAME, CSP_VALUE, HSTS_VALUE, cspValue, newNonce, nonceRequest, securityHeaders, withSecurityHeaders } from '../lib/server/security-headers';

const root = join(__dirname, '..');
const css = readFileSync(join(root, 'app/globals.css'), 'utf8');
const licences = readFileSync(join(root, 'public/fonts/LICENSES.md'), 'utf8');

describe('self-hosted fonts', () => {
  it('the stylesheet makes no request to Google font hosts', () => {
    expect(css).not.toMatch(/googleapis|gstatic/i);
    expect(css).not.toMatch(/@import\s+url\(['"]?https?:/i);
  });
  it('every @font-face file exists under public/fonts, is listed in LICENSES.md, and uses font-display swap', () => {
    const faces = css.match(/@font-face\{[^}]*\}/g) ?? [];
    expect(faces.length).toBeGreaterThan(0);
    for (const face of faces) {
      const file = face.match(/url\(\/fonts\/([^)]+)\)/)?.[1];
      expect(file, face).toBeTruthy();
      expect(existsSync(join(root, 'public/fonts', file!)), file).toBe(true);
      expect(licences, file).toContain(file!);
      expect(face).toContain('font-display:swap');
      expect(face).toContain('unicode-range:');
    }
  });
});

describe('security headers', () => {
  const http = new Request('http://example.test/');
  const https = new Request('https://example.test/');

  it('sends the CSP with the required directives and no unsafe-eval', () => {
    const csp = securityHeaders(http)[CSP_HEADER_NAME];
    expect(csp).toBe(CSP_VALUE);
    for (const d of ["default-src 'self'", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "img-src 'self' data:", "font-src 'self'", "connect-src 'self'"]) {
      expect(csp).toContain(d);
    }
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toMatch(/https?:/);
  });
  it('SE-14: enforces the CSP and allows no inline script without a nonce', () => {
    expect(CSP_HEADER_NAME).toBe('Content-Security-Policy');
    expect(securityHeaders(http)['Content-Security-Policy-Report-Only']).toBeUndefined();
    const script = CSP_VALUE.split('; ').find(d => d.startsWith('script-src'));
    expect(script).toBe("script-src 'self'");
    expect(CSP_VALUE).not.toMatch(/script-src[^;]*unsafe-inline/);
  });
  it('SE-14: a nonce goes into script-src only, and each nonce is fresh', () => {
    const n = newNonce();
    expect(n).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(newNonce()).not.toBe(n);
    const csp = securityHeaders(http, n)[CSP_HEADER_NAME];
    expect(csp).toContain(`script-src 'self' 'nonce-${n}'`);
    expect(csp.match(/nonce-/g)).toHaveLength(1);
    expect(csp).toBe(cspValue(n));
  });
  it('SE-14: nonceRequest hands the nonce to the framework on GET and replaces a client CSP header', async () => {
    const n = newNonce();
    const sent = new Request('http://example.test/', { headers: { 'content-security-policy': "script-src 'nonce-attacker'", 'content-security-policy-report-only': 'x', cookie: 'a=1' } });
    const out = nonceRequest(sent, n);
    expect(out.headers.get('content-security-policy')).toBe(cspValue(n));
    expect(out.headers.get('content-security-policy-report-only')).toBeNull();
    expect(out.headers.get('cookie')).toBe('a=1');
    expect(out.url).toBe(sent.url);
    const post = new Request('http://example.test/api/x', { method: 'POST', body: 'b' });
    expect(nonceRequest(post, n)).toBe(post);
    const forged = nonceRequest(new Request('http://example.test/api/x', { method: 'POST', body: 'b', headers: { 'content-security-policy': "script-src 'nonce-attacker'", 'content-type': 'text/plain' } }), n);
    expect(forged.headers.get('content-security-policy')).toBeNull();
    expect(forged.headers.get('content-type')).toBe('text/plain');
    expect(await forged.text()).toBe('b');
  });
  it('keeps nosniff and referrer policy', () => {
    const h = securityHeaders(http);
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
  });
  it('sends HSTS only for https', () => {
    expect(securityHeaders(http)['Strict-Transport-Security']).toBeUndefined();
    expect(securityHeaders(https)['Strict-Transport-Security']).toBe(HSTS_VALUE);
    expect(HSTS_VALUE).toBe('max-age=15552000');
    const proxied = new Request('http://example.test/', { headers: { 'x-forwarded-proto': 'https' } });
    expect(securityHeaders(proxied)['Strict-Transport-Security']).toBe(HSTS_VALUE);
    const proxiedHttp = new Request('https://example.test/', { headers: { 'x-forwarded-proto': 'http' } });
    expect(securityHeaders(proxiedHttp)['Strict-Transport-Security']).toBeUndefined();
  });
  it('adds headers to a response and keeps a CSP the route already set', () => {
    const plain = withSecurityHeaders(http, new Response('x'));
    expect(plain.headers.get(CSP_HEADER_NAME)).toBe(CSP_VALUE);
    const own = withSecurityHeaders(http, new Response('x', { headers: { 'Content-Security-Policy': "default-src 'none'" } }));
    expect(own.headers.get('Content-Security-Policy')).toBe("default-src 'none'");
    expect(own.headers.get('Content-Security-Policy-Report-Only')).toBeNull();
    const n = newNonce();
    expect(withSecurityHeaders(http, new Response('x'), n).headers.get(CSP_HEADER_NAME)).toBe(cspValue(n));
  });
});

describe('withSecurityHeaders keeps the rest of the response', () => {
  const req = new Request('https://example.test/');

  it('keeps two Set-Cookie values', () => {
    const res = new Response('x');
    res.headers.append('Set-Cookie', 'a=1; Path=/; HttpOnly');
    res.headers.append('Set-Cookie', 'b=2; Path=/; Secure');
    const out = withSecurityHeaders(req, res);
    expect(out.headers.getSetCookie()).toEqual(['a=1; Path=/; HttpOnly', 'b=2; Path=/; Secure']);
  });
  it('keeps status, statusText and Location', () => {
    const redirect = withSecurityHeaders(req, new Response(null, { status: 302, headers: { Location: '/next' } }));
    expect(redirect.status).toBe(302);
    expect(redirect.headers.get('Location')).toBe('/next');
    const missing = withSecurityHeaders(req, new Response('no', { status: 404, statusText: 'Gone Fishing' }));
    expect(missing.status).toBe(404);
    expect(missing.statusText).toBe('Gone Fishing');
  });
  it('passes a stream body through without reading or locking it', async () => {
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode('chunk-1'));
        c.close();
      },
    });
    const res = new Response(body);
    const out = withSecurityHeaders(req, res);
    expect(out.body).toBeInstanceOf(ReadableStream);
    expect(out.body!.locked).toBe(false);
    const first = await out.body!.getReader().read();
    expect(new TextDecoder().decode(first.value)).toBe('chunk-1');
  });
});
