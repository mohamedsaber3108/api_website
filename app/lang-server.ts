import { headers } from "next/headers";
import { DEFAULT_LANG, langFromCookieHeader, type Lang } from "../lib/lang";
import { introSeenFromCookieHeader } from "../lib/intro";

/** Page language for this request, from the wasl_lang cookie. Arabic when the cookie is missing or invalid. */
export async function serverLang(): Promise<Lang> {
  const h = await headers();
  return langFromCookieHeader(h.get("cookie")) ?? DEFAULT_LANG;
}

/** True when this browser session already saw the home hero intro (FX-07). */
export async function serverIntroSeen(): Promise<boolean> {
  const h = await headers();
  return introSeenFromCookieHeader(h.get("cookie"));
}
