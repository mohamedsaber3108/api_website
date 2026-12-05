import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import snapshot from '../data/catalog-snapshot.json';
import { capabilities, normalizeModel, type CatalogModel } from '../lib/catalog';
import { CAP_TEXT } from '../components/catalog-explorer';

// AI-04: capability badges come only from catalog fields, never typed by hand.
const m = (parameters: string[], inputModalities: string[] = ['text']) => ({ parameters, inputModalities });

describe('model capability badges (AI-04)', () => {
  it('reads tools, JSON, reasoning and vision from the catalog fields only', () => {
    expect(capabilities(m([]))).toEqual([]);
    expect(capabilities(m(['tools', 'tool_choice']))).toEqual(['tools']);
    expect(capabilities(m(['response_format']))).toEqual(['json']);
    expect(capabilities(m(['structured_outputs', 'include_reasoning']))).toEqual(['json', 'reasoning']);
    expect(capabilities(m([], ['text', 'image']))).toEqual(['vision']);
  });

  it('works on the real catalog snapshot: some models have each badge, some have none', () => {
    const rows = ((snapshot as { models?: unknown[] }).models ?? (snapshot as unknown as unknown[])) as CatalogModel[];
    const all = rows.map(r => capabilities(r.parameters ? r : normalizeModel(r)));
    for (const c of ['tools', 'json', 'reasoning', 'vision'] as const) expect(all.some(a => a.includes(c)), c).toBe(true);
    expect(all.some(a => a.length === 0)).toBe(true);
  });

  it('each badge has a short word and a hint in both languages; the hint is readable without hovering', () => {
    for (const lang of ['ar', 'en'] as const) for (const c of ['tools', 'json', 'reasoning', 'vision'] as const) {
      expect(CAP_TEXT[lang][c][0].length).toBeGreaterThan(0);
      expect(CAP_TEXT[lang][c][1].length).toBeGreaterThan(CAP_TEXT[lang][c][0].length);
    }
    expect(CAP_TEXT.en.json[1]).toBe('Supports JSON mode'); // response_format is JSON mode, not a typed schema
    expect(CAP_TEXT.ar.vision[0]).toBe('رؤية');
    const src = readFileSync(path.resolve(__dirname, '../components/catalog-explorer.tsx'), 'utf8');
    expect(src).toContain('<span className="visually-hidden">{CAP_TEXT[lang][c][1]}</span>');
  });
});
