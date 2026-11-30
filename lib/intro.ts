/** FX-07: the home hero intro plays once per browser session. A session cookie (no Max-Age, no personal data) tells the
 * server, so a reload renders the finished hero at first paint instead of starting the intro and snapping to the end. */
export const INTRO_COOKIE = 'wasl_intro';

export function introCookie(secure: boolean): string {
  return INTRO_COOKIE + '=1; Path=/; SameSite=Lax' + (secure ? '; Secure' : '');
}

export function introSeenFromCookieHeader(header: string | null | undefined): boolean {
  if (!header) return false;
  return header.split(';').some(part => part.trim() === INTRO_COOKIE + '=1');
}
