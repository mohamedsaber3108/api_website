/**
 * Security response headers, applied to every response in worker/index.ts.
 * Pure functions (no Workers imports) so they can be unit tested.
 */

/** SE-14: the CSP is enforced. Each HTML response carries a fresh script nonce. */
export const CSP_HEADER_NAME = 'Content-Security-Policy';

/**
 * script-src has no 'unsafe-inline': the framework's inline bootstrap scripts carry a per-request nonce
 * (vinext reads it from the request's content-security-policy header, see nonceRequest).
 * style-src keeps 'unsafe-inline' because the UI uses React style attributes.
 * No 'unsafe-eval'. OpenRouter catalog calls are made server side, so connect-src is 'self' only.
 */
export function cspDirectives(nonce?: string): string[] {
  return [
    "default-src 'self'",
    nonce ? `script-src 'self' 'nonce-${nonce}'` : "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];
}

export function cspValue(nonce?: string): string {
  return cspDirectives(nonce).join('; ');
}

/** The policy with no nonce: no inline script at all. */
export const CSP_VALUE = cspValue();

/** 16 random bytes, base64: a fresh script nonce for one response. */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/**
 * Hands the nonce to the framework, which reads it from the request's CSP header.
 * A client-sent CSP header is always removed; only GET and HEAD (page renders) get the nonce.
 * A request with no client CSP header and a method other than GET/HEAD passes through untouched.
 */
export function nonceRequest(request: Request, nonce: string): Request {
  const page = request.method === 'GET' || request.method === 'HEAD';
  const sent = request.headers.has('content-security-policy') || request.headers.has('content-security-policy-report-only');
  if (!page && !sent) return request;
  const headers = new Headers(request.headers);
  headers.delete('content-security-policy');
  headers.delete('content-security-policy-report-only');
  if (page) headers.set('content-security-policy', cspValue(nonce));
  return new Request(request, { headers });
}

/** 180 days. */
export const HSTS_VALUE = 'max-age=15552000';

export function isHttps(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (forwarded) return forwarded === 'https';
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return false;
  }
}

export function securityHeaders(request: Request, nonce?: string): Record<string, string> {
  const headers: Record<string, string> = {
    [CSP_HEADER_NAME]: cspValue(nonce),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  };
  if (isHttps(request)) headers['Strict-Transport-Security'] = HSTS_VALUE;
  return headers;
}

/** Adds the headers to a response. A header the route already set (e.g. the invoice page CSP) is kept. */
export function withSecurityHeaders(request: Request, response: Response, nonce?: string): Response {
  const extra = securityHeaders(request, nonce);
  const hasCsp = response.headers.has('Content-Security-Policy') || response.headers.has('Content-Security-Policy-Report-Only');
  const out = new Response(response.body, response);
  for (const [name, value] of Object.entries(extra)) {
    if (name === CSP_HEADER_NAME && hasCsp) continue;
    if (!out.headers.has(name)) out.headers.set(name, value);
  }
  return out;
}
