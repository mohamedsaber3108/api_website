import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// FX-08: layered backdrop (grid, glow, grain) on the home hero and the final call-to-action. Reads the source as text.
const root = path.resolve(__dirname, '..');
const read = (f: string) => readFileSync(path.join(root, f), 'utf8');
const css = read('app/backdrop.css');
const app = read('app/wasl-app.tsx');

describe('hero backdrop (FX-08)', () => {
  it('is imported by globals.css after the motion tokens', () => {
    const g = read('app/globals.css');
    expect(g).toContain('@import "./backdrop.css";');
    expect(g.indexOf('./motion-tokens.css')).toBeLessThan(g.indexOf('./backdrop.css'));
  });

  it('sits in the hero and the CTA section, hidden from screen readers and before the content', () => {
    const layer = '<div className="hero-backdrop" aria-hidden="true"><div className="backdrop-grid" /><div className="backdrop-glow" /><div className="backdrop-grain" /></div>';
    expect(app).toContain('<section className="hero">' + layer + '<div className="hero-grid">');
    expect(app).toContain('<section className="cta-section">' + layer);
    expect(app.split(layer)).toHaveLength(3);
  });

  it('never takes clicks and keeps the hero text above it', () => {
    expect(css).toMatch(/\.hero-backdrop\{[^}]*pointer-events:none/);
    expect(css).toMatch(/\.hero-grid,\.hero-bottom\{position:relative;z-index:1\}/);
  });

  it('has light and dark values', () => {
    expect(css).toMatch(/:root\{--backdrop-line:/);
    expect(css).toMatch(/:root\[data-theme="dark"\]\{--backdrop-line:/);
  });

  it('moves only with motion allowed: the glow uses the hero motion token and stops under reduced motion', () => {
    expect(css).toContain('var(--usam-motion-duration-hero)');
    expect(css).toMatch(/@media\(prefers-reduced-motion:reduce\)\{\.backdrop-glow\{animation:none\}\}/);
  });

  it('uses the logical side for the glow, so Arabic mirrors it', () => {
    expect(css).toMatch(/\.backdrop-glow\{[^}]*inset-inline-end:/);
  });

  it('loads nothing from another host: the grain is an inline data image (CSP img-src self data:)', () => {
    expect(css).not.toMatch(/url\(['"]?https?:/);
    expect(css).toContain('url("data:image/svg+xml,');
  });
});
