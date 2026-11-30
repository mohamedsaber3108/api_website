import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { LEGAL_ARCHIVE, legalDoc } from '../components/legal';
import { LEGAL_HISTORY } from '../lib/legal-versions';

// An archived legal version is a frozen copy: it must not be built from the live text (PR 52 delta follow-up).
const src = readFileSync(path.resolve(__dirname, '../components/legal.tsx'), 'utf8');
const archiveSrc = src.slice(src.indexOf('export const LEGAL_ARCHIVE'), src.indexOf('export function legalDoc'));

describe('legal archive is frozen', () => {
  it('the archive source never reads the live docs', () => {
    expect(archiveSrc.length).toBeGreaterThan(0);
    expect(archiveSrc).not.toMatch(/docs\.|\.\.\.doc|withSection/);
  });

  it('every superseded version has a full archived text in both languages, with its own words', () => {
    for (const [page, list] of Object.entries(LEGAL_HISTORY)) for (const e of list.slice(1)) for (const l of ['ar', 'en'] as const) {
      const d = LEGAL_ARCHIVE[page as keyof typeof LEGAL_ARCHIVE]?.[e.version]?.[l];
      expect(d, page + ' ' + e.version + ' ' + l).toBeTruthy();
      expect(d!.sections.length).toBeGreaterThan(0);
    }
  });

  it('privacy 2026-10-01 is the text as published: same sections as today except the one-cookie line', () => {
    for (const l of ['ar', 'en'] as const) {
      const old = legalDoc('privacy', '2026-10-01', l)!;
      const now = legalDoc('privacy', LEGAL_HISTORY.privacy[0].version, l)!;
      expect(old.sections.map(s => s.h)).toEqual(now.sections.map(s => s.h));
      const changed = old.sections.filter((s, i) => JSON.stringify(s.p) !== JSON.stringify(now.sections[i].p)).map(s => s.h);
      expect(changed).toEqual([l === 'en' ? 'Cookies' : 'ملفات تعريف الارتباط']);
      expect(old.sections.at(-1)!.p).toHaveLength(1);
      expect(old.sections.at(-1)!.p[0]).not.toContain('wasl_');
    }
  });
});
