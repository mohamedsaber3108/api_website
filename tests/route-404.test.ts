import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ADMIN_SECTIONS } from '../lib/admin-nav';
import { PAGES } from '../lib/route-state';

// TE-11b: a path no screen owns answers 404 from the server, and the client starts on "not-found".
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND'); } }));
vi.mock('../app/wasl-app', () => ({ default: () => null }));
vi.mock('../app/lang-server', () => ({ serverLang: async () => 'ar' }));

const { default: ProductRoute } = await import('../app/[...slug]/page');
const page = (slug: string[]) => ProductRoute({ params: Promise.resolve({ slug }) });

describe('catch-all route', () => {
  it.each([[['zzz-nope']], [['legal', 'privacy']], [['models', 'x', 'y']], [['admin', 'nope']], [['not-found']], [['api', 'v1', 'nope']]])('404 for %j', async slug => {
    await expect(page(slug)).rejects.toThrow('NEXT_NOT_FOUND');
  });
  it('renders every top-level page', async () => {
    for (const p of PAGES) await expect(page([p]), p).resolves.toBeTruthy();
  });
  it('renders every admin section and 404s deeper admin paths', async () => {
    for (const sec of ADMIN_SECTIONS) await expect(page(['admin', sec.id]), sec.id).resolves.toBeTruthy();
    await expect(page(['admin', ADMIN_SECTIONS[0].id, 'x'])).rejects.toThrow('NEXT_NOT_FOUND');
  });
  it('404s a page name in another case, as the client does', async () => {
    await expect(page(['Models'])).rejects.toThrow('NEXT_NOT_FOUND');
  });
});

describe('client start screen', () => {
  const root = join(__dirname, '..');
  it('use-route starts from the server screen when one is given, else home', () => {
    const src = readFileSync(join(root, 'lib/use-route.ts'), 'utf8');
    expect(src).toContain('useContext(RouteInitialContext)');
    expect(src).toContain("initial ?? screenFor('home')");
  });
  it('not-found page hands the not-found screen to the client', () => {
    const src = readFileSync(join(root, 'app/not-found.tsx'), 'utf8');
    expect(src).toContain('screenFor("not-found")');
    expect(src).toContain('<RouteInitial');
  });
});
