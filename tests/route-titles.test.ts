import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { SITE_NAME, pageTitle, shouldMoveFocus } from '../lib/page-title';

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

  it('moves focus only when the screen changed: never on first load or a language switch', () => {
    expect(shouldMoveFocus(null, 'home')).toBe(false); // first render
    expect(shouldMoveFocus('home', 'home')).toBe(false); // same screen, e.g. language or theme change
    expect(shouldMoveFocus('home', 'models')).toBe(true);
    expect(app).toContain('}, [page]);'); // the focus effect depends on the page only
    expect(app).toContain('document.querySelector<HTMLElement>("main h1") ?? document.querySelector<HTMLElement>("main")');
  });

  it('every main element is the skip-link target, and the title covers the staff and support pages', () => {
    expect(app).not.toMatch(/<main(>| className=)/);
    expect(app.split('<main id="main"').length - 1).toBeGreaterThan(10);
    for (const k of ['admin', '"use-cases"', 'support', 'trust', 'status', 'login', 'register']) expect(app).toMatch(new RegExp('nav: \\{[^}]*' + k + ':'));
  });

  it('has a skip link first in the page, visible on focus, in both languages', () => {
    expect(app).toContain('<div className="site-shell"><a href="#main" className="skip-link" onClick={skipToMain}>{isAr ? "تخطَّ إلى المحتوى" : "Skip to content"}</a>');
    expect(css).toMatch(/\.skip-link\{[^}]*top:-60px/);
    expect(css).toMatch(/\.skip-link:focus\{top:8px\}/);
    expect(css).toMatch(/\.skip-link\{[^}]*inset-inline-start:8px/);
    expect(css).toContain('.skip-link:focus-visible{outline:2px solid var(--focus)');
    expect(readFileSync(path.join(root, 'app/globals.css'), 'utf8')).toMatch(/:root\{--focus:/);
  });
});
