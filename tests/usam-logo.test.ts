import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

describe('USAM logo (UI-01)', () => {
  const comp = read('components/usam-logo.tsx');
  it('component sets width, height and alt "USAM" on a plain img', () => {
    expect(comp).toContain('<img');
    expect(comp).toContain('width={width}');
    expect(comp).toContain('height={height}');
    expect(comp).toContain('alt="USAM"');
    expect(comp).toContain('decoding="async"');
    expect(comp).toContain('/brand/usam-navigation-logo.png');
    expect(comp).toContain('/brand/usam-logo.png');
  });
  it('wasl-app header and footer both use it', () => {
    const src = read('app/wasl-app.tsx');
    expect(src.match(/<UsamLogo /g)?.length).toBe(2);
    expect(src).toContain('<header className="site-header">');
    expect(src.indexOf('<UsamLogo ')).toBeLessThan(src.indexOf('<nav className="desktop-nav"'));
    expect(src.lastIndexOf('<UsamLogo ')).toBeGreaterThan(src.indexOf('<footer className="site-footer">'));
  });
  it('the standalone stub checkout page shows it once', () => {
    expect(read('components/stub-checkout.tsx').match(/<UsamLogo /g)?.length).toBe(1);
  });
  it('the dark theme puts it on a light plate from theme tokens, no hex', () => {
    const css = read('app/globals.css');
    expect(css).toMatch(/:root\[data-theme="dark"\] \.usam-logo\{background:var\(--ink\)\}/);
    expect(css).toMatch(/\.site-footer \.usam-logo\{background:var\(--surface\)\}/);
  });
  it('no SVG logo was added', () => {
    expect(readdirSync(path.join(root, 'public/brand')).filter((f) => f.endsWith('.svg'))).toEqual([]);
    expect(existsSync(path.join(root, 'components/usam-logo.svg'))).toBe(false);
  });
});

describe('shared motion tokens (UI-01)', () => {
  const tokens = read('app/motion-tokens.css');
  it('keeps the prefers-reduced-motion block', () => {
    expect(tokens).toContain('@media (prefers-reduced-motion: reduce)');
    expect(tokens).toContain('--usam-motion-duration-hover: 0.01ms');
  });
  it('is byte-identical to the kit copy when the kit exists', () => {
    const kit = '/home/ec2-user/projects/usam-ops-status/outputs/_shared/kit/motion-tokens.css';
    if (!existsSync(kit)) return; // CI has no kit
    expect(readFileSync(path.join(root, 'app/motion-tokens.css')).equals(readFileSync(kit))).toBe(true);
  });
  it('is imported by globals.css and mapped in @theme', () => {
    const css = read('app/globals.css');
    expect(css).toContain('@import "./motion-tokens.css";');
    expect(css).toContain('--duration-hover:var(--usam-motion-duration-hover)');
    expect(css).toContain('--ease-drawer:var(--usam-motion-easing-drawer)');
  });
  it('the header button hover uses the hover token and reduced motion rules stay', () => {
    const css = read('app/globals.css');
    expect(css).toMatch(/\.header-cta\{[^}]*transition:all var\(--usam-motion-duration-hover\)/);
    expect(css).toContain('@media(prefers-reduced-motion:reduce)');
  });
});
