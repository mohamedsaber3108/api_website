/** FX-02: one place for the document title of each screen. Pure, so it is tested without a browser. */
export const SITE_NAME = 'Wasl AI';

/** `label` is the page name in the page language (nav word, legal title, or null for home). */
export function pageTitle(label: string | null): string {
  return label ? label + ' · ' + SITE_NAME : SITE_NAME + ' — One API. Every possibility.';
}
