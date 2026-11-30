import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// FX-05 (card entrance): reads the CSS and layout as text.
const root = path.resolve(__dirname, '..');
const read = (f: string) => readFileSync(path.join(root, f), 'utf8');
const css = read('app/entrance.css');

describe('card entrance (FX-05)', () => {
  it('is loaded by the root layout after globals.css, so the motion tokens exist', () => {
    const layout = read('app/layout.tsx');
    expect(layout).toContain('import "./entrance.css";');
    expect(layout.indexOf('./globals.css')).toBeLessThan(layout.indexOf('./entrance.css'));
  });

  it('runs only where scroll timelines exist and motion is allowed', () => {
    const at = css.indexOf('@supports (animation-timeline:view())');
    const media = css.indexOf('@media (prefers-reduced-motion:no-preference)');
    const rule = css.indexOf('animation:card-rise');
    expect(at).toBeGreaterThan(-1);
    expect(media).toBeGreaterThan(at);
    expect(rule).toBeGreaterThan(media);
    expect(css.split('animation:card-rise')).toHaveLength(2); // no copy outside the guards
  });

  it('moves with opacity and translate only, so the hover transform still works, and uses the rise token', () => {
    const kf = css.match(/@keyframes card-rise\{(.*)\}\}/)?.[1] ?? '';
    expect(kf).toContain('opacity:0');
    expect(kf).toContain('translate:0 calc(var(--usam-motion-distance-rise) * 3)');
    expect(kf).not.toContain('transform');
  });

  it('ends fully visible (opacity 1), so a card can never stay hidden', () => {
    expect(css).toMatch(/to\{opacity:1;translate:0 0\}/);
    expect(css).toContain('animation-range:entry 0% entry 45%');
  });

  it('targets the home model cards, the feature cards and the catalog grid', () => {
    for (const s of ['.featured-grid>*', '.feature-grid>.feature-card', '.explorer-grid>*']) expect(css).toContain(s);
  });

  it('no wrapper between the cards and the page is a scroll container that never scrolls (site-shell clips, not hidden)', () => {
    const g = read('app/globals.css');
    expect(g).toContain('.site-shell{overflow:hidden;overflow:clip;min-height:100vh}');
  });

  it('print shows every card with no animation', () => {
    expect(css).toContain('@media print{.featured-grid>*,.feature-grid>.feature-card,.explorer-grid>*{animation:none}}');
  });
});
