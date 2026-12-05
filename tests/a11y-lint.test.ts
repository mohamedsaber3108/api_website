import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { a11yRules } from '../eslint.a11y.mjs';

// TE-08: the jsx-a11y rules run on site code and fail the lint.
const eslint = new ESLint({ cwd: join(__dirname, '..') });
const rulesHit = async (code: string, file = 'components/a11y-probe.tsx') =>
  (await eslint.lintText(code, { filePath: join(__dirname, '..', file) }))[0].messages.filter(m => m.severity === 2).map(m => m.ruleId);

describe('accessibility lint (TE-08)', () => {
  it('turns on exactly the recommended rules that are on upstream, all as errors', () => {
    // The plugin is a dependency of eslint-config-next, so load it from there.
    const fromNext = createRequire(createRequire(join(__dirname, '../package.json')).resolve('eslint-config-next'));
    const rec = fromNext('eslint-plugin-jsx-a11y').configs.recommended.rules as Record<string, unknown>;
    const on = Object.keys(rec).filter(k => (Array.isArray(rec[k]) ? (rec[k] as unknown[])[0] : rec[k]) !== 'off').sort();
    expect(Object.keys(a11yRules).sort()).toEqual(on);
    for (const v of Object.values(a11yRules)) expect(Array.isArray(v) ? v[0] : v).toBe('error');
  });
  it('fails an image with no alt and a clickable div', async () => {
    const hit = await rulesHit('export const X = () => <div><img src="/a.png" /><div onClick={() => 1}>go</div></div>;\n');
    expect(hit).toContain('jsx-a11y/alt-text');
    expect(hit).toContain('jsx-a11y/no-static-element-interactions');
  }, 60_000);
  it('allows a keyboard-reachable scrolling region, but not a tab stop on a plain div', async () => {
    expect(await rulesHit('export const X = () => <div role="region" tabIndex={0} aria-label="t"><table /></div>;\n')).not.toContain('jsx-a11y/no-noninteractive-tabindex');
    expect(await rulesHit('export const X = () => <div role="note" tabIndex={0}>t</div>;\n')).toContain('jsx-a11y/no-noninteractive-tabindex');
  }, 60_000);
  it('leaves vendored components/ui alone and checks other component files', async () => {
    const bad = 'export const X = () => <img src="/a.png" />;\n';
    expect(await rulesHit(bad, 'components/ui/a11y-probe.tsx')).not.toContain('jsx-a11y/alt-text');
    expect(await rulesHit(bad, 'components/discovery-probe.tsx')).toContain('jsx-a11y/alt-text');
  }, 60_000);
  it('TE-08b: no a11y rule is switched off for a whole site file in the config', async () => {
    const cfg = (await import('../eslint.config.mjs')).default as { files?: string[]; rules?: Record<string, unknown> }[];
    for (const block of cfg) {
      const offA11y = Object.entries(block.rules ?? {}).some(([k, v]) => k.startsWith('jsx-a11y/') && (Array.isArray(v) ? v[0] : v) === 'off');
      if (offA11y) expect(block.files, JSON.stringify(block.files)).toEqual(['components/ui/**/*.{ts,tsx}', 'hooks/use-mobile.ts']);
    }
  });
});
