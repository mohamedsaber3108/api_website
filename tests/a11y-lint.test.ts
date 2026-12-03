import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';
import { join } from 'node:path';
import { a11yRules } from '../eslint.a11y.mjs';

// TE-08: the jsx-a11y rules run on site code and fail the lint.
const eslint = new ESLint({ cwd: join(__dirname, '..') });
const rulesHit = async (code: string, file = 'components/a11y-probe.tsx') =>
  (await eslint.lintText(code, { filePath: join(__dirname, '..', file) }))[0].messages.filter(m => m.severity === 2).map(m => m.ruleId);

describe('accessibility lint (TE-08)', () => {
  it('turns on every recommended rule that is not off upstream', () => {
    expect(Object.keys(a11yRules).length).toBe(31);
    for (const v of Object.values(a11yRules)) expect(Array.isArray(v) ? v[0] : v).toBe('error');
  });
  it('fails an image with no alt and a clickable div', async () => {
    const hit = await rulesHit('export const X = () => <div><img src="/a.png" /><div onClick={() => 1}>go</div></div>;\n');
    expect(hit).toContain('jsx-a11y/alt-text');
    expect(hit).toContain('jsx-a11y/no-static-element-interactions');
  }, 60_000);
  it('allows a keyboard-reachable scrolling region', async () => {
    const hit = await rulesHit('export const X = () => <div role="region" tabIndex={0} aria-label="t"><table /></div>;\n');
    expect(hit).not.toContain('jsx-a11y/no-noninteractive-tabindex');
  }, 60_000);
});
