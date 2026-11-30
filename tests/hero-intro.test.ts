import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { introCookie, introSeenFromCookieHeader } from '../lib/intro';

// FX-07: hero intro. Reads the CSS and the app source as text.
const root = path.resolve(__dirname, '..');
const read = (f: string) => readFileSync(path.join(root, f), 'utf8');
const css = read('app/intro.css');
const app = read('app/wasl-app.tsx');

describe('hero intro (FX-07)', () => {
  it('is loaded by the home app and bound to the hero', () => {
    expect(app).toContain('import "./intro.css";');
    expect(app).toContain('<section className="hero" ref={heroRef}>');
  });

  it('every intro rule sits inside the reduced-motion guard and stops once data-intro is done', () => {
    const guard = css.indexOf('@media (prefers-reduced-motion:no-preference){');
    expect(guard).toBeGreaterThan(-1);
    const rules = css.slice(guard);
    const first = css.indexOf('.hero:not([data-intro="done"])');
    expect(first).toBeGreaterThan(guard);
    for (const line of rules.split('\n').filter(l => l.includes('animation'))) expect(line).toContain('.hero:not([data-intro="done"])');
  });

  it('is short: everything has landed by 2 s, and the buttons by 1.1 s', () => {
    const runs = [...css.matchAll(/(\.[a-z-]+|h1|\.hero-copy>p)\{animation:intro-(?:rise|fade) (\d+)ms [^ ]+ (\d+)ms both\}/g)].map(m => ({ sel: m[1], end: Number(m[2]) + Number(m[3]) }));
    expect(runs.map(r => r.sel)).toEqual(['.eyebrow', 'h1', '.hero-copy>p', '.hero-actions', '.hero-proof', '.hero-art']);
    expect(Math.max(...runs.map(r => r.end))).toBeLessThanOrEqual(2000);
    expect(runs.find(r => r.sel === '.hero-actions')!.end).toBeLessThanOrEqual(1100);
  });

  it('gives each element its own full animation value, so a later delay is never lost to selector weight', () => {
    expect(css).not.toContain('animation-delay');
    expect(css).not.toContain(':is(');
  });

  it('ends visible (opacity 1) and moves with opacity and translate only', () => {
    expect(css).toMatch(/@keyframes intro-rise\{from\{opacity:0;translate:0 var\(--usam-motion-distance-slide\)\}to\{opacity:1;translate:0 0\}\}/);
    expect(css).toMatch(/@keyframes intro-fade\{from\{opacity:0\}to\{opacity:1\}\}/);
    expect(css).not.toMatch(/transform/);
  });

  it('can be skipped by any click, key, wheel or touch', () => {
    expect(app).toContain('const kinds = ["pointerdown", "keydown", "wheel", "touchmove"] as const;');
    expect(app).toContain('el.dataset.intro = "done"');
    expect(app).toContain('return () => { for (const k of kinds) window.removeEventListener(k, end); };');
  });

  it('plays once per browser session: a session cookie, read by the server, so a reload starts finished', () => {
    expect(introCookie(false)).toBe('wasl_intro=1; Path=/; SameSite=Lax');
    expect(introCookie(true)).toBe('wasl_intro=1; Path=/; SameSite=Lax; Secure');
    expect(introCookie(true)).not.toMatch(/max-age|expires/i); // ends with the browser session
    expect(introSeenFromCookieHeader('a=1; wasl_intro=1; wasl_lang=ar')).toBe(true);
    expect(introSeenFromCookieHeader('wasl_intro=0')).toBe(false);
    expect(introSeenFromCookieHeader('x_wasl_intro=1')).toBe(false);
    expect(introSeenFromCookieHeader(null)).toBe(false);
    const layout = read('app/layout.tsx');
    expect(layout).toContain('data-intro={introSeen ? "done" : undefined}');
    expect(css.split('html:not([data-intro="done"]) .hero:not([data-intro="done"])').length - 1).toBe(6);
    expect(app).toContain('document.cookie = introCookie(location.protocol === "https:");');
  });
});
