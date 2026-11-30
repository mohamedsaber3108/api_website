import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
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

  it('privacy 2026-10-01 is pinned: its words can only change by changing this hash (checked equal to the live text at main 07811bb)', () => {
    const hash = (l: 'ar' | 'en') => createHash('sha256').update(JSON.stringify(LEGAL_ARCHIVE.privacy!['2026-10-01'][l])).digest('hex');
    expect(hash('en')).toBe('f8135fa49cd2f7278b9d022c5f2be49d9ce5fbfb0a34bc9a117148311d213793');
    expect(hash('ar')).toBe('7df48eac6c2c46b278f07a24919c3983e21eaae7f1f399c68c25430e584abefc');
    expect(legalDoc('privacy', '2026-10-01', 'en')!.sections.at(-1)!.p).toEqual(['We use a single essential cookie to keep you signed in. Language, theme, currency, and favourites are stored in your browser.']);
  });
});
