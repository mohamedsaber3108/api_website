import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { SITE_NAME, pageTitle } from '../lib/page-title';

// FX-02: title per screen, focus to the page heading on a screen change, skip link.
const root = path.resolve(__dirname, '..');
const app = readFileSync(path.join(root, 'app/wasl-app.tsx'), 'utf8');
const css = readFileSync(path.join(root, 'app/semantics.css'), 'utf8');

describe('route titles and focus (FX-02)', () => {
  it('each screen gets its own title; home keeps the product line', () => {
    expect(pageTitle('Models')).toBe('Models · ' + SITE_NAME);
    expect(pageTitle('النماذج')).toBe('النماذج · Wasl AI');
    expect(pageTitle(null)).toBe('Wasl AI — One API. Every possibility.');
  });

  it('the app sets document.title from the nav word, the legal title or not-found, on every page or language change', () => {
    expect(app).toContain('document.title = pageTitle(label);');
    expect(app).toContain('legalTitle(page as LegalPage, lang)');
    expect(app).toContain('}, [page, lang, isAr, t]);');
  });

  it('moves focus to the new page heading on a screen change but not on the first load', () => {
    expect(app).toContain('if (firstScreen.current) { firstScreen.current = false; return; }');
    expect(app).toContain('document.querySelector<HTMLElement>("main h1")');
    expect(app).toContain('h.focus({ preventScroll: true })');
  });

  it('has a skip link first in the page, visible on focus, in both languages', () => {
    expect(app).toContain('<div className="site-shell"><a href="#main" className="skip-link" onClick={skipToMain}>{isAr ? "تخطَّ إلى المحتوى" : "Skip to content"}</a>');
    expect(css).toMatch(/\.skip-link\{[^}]*top:-60px/);
    expect(css).toMatch(/\.skip-link:focus\{top:8px\}/);
    expect(css).toMatch(/\.skip-link\{[^}]*inset-inline-start:8px/);
  });
});
