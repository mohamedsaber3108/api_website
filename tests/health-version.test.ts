import { readFileSync } from 'node:fs';
import path from 'node:path';
import { env } from 'cloudflare:workers';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as healthRoute from '../app/api/v1/health/route';
import { deployedVersion } from '../lib/server/health';
import { startDb } from './helpers/db';

let h: Awaited<ReturnType<typeof startDb>>;
beforeAll(async () => { h = await startDb(); });
afterAll(async () => { await h.dispose(); });
afterEach(() => { delete (env as Record<string, unknown>).GIT_SHA; });

const SHA = '905ed4e5188809de17bfddfa5865552be0c338e8';

describe('deployed git sha in the health endpoint (SE-17)', () => {
  it('GET /api/v1/health shows the first 12 characters of GIT_SHA', async () => {
    env.GIT_SHA = SHA;
    const body = await (await healthRoute.GET()).json();
    expect(body.version).toBe('905ed4e51888');
    expect(body.status).toBe('ok');
  });

  it('unset, short, or not-hex values report unknown, never the raw value', () => {
    for (const v of [undefined, '', 'abc123', 'z'.repeat(40), SHA + 'x', ' ']) {
      if (v === undefined) delete (env as Record<string, unknown>).GIT_SHA; else env.GIT_SHA = v;
      expect(deployedVersion()).toBe('unknown');
    }
    env.GIT_SHA = '  ' + SHA.toUpperCase() + ' ';
    expect(deployedVersion()).toBe('905ed4e51888');
  });

  it('release.sh writes GIT_SHA into the release copy of the env file only', () => {
    const sh = readFileSync(path.resolve(__dirname, '../deploy/release.sh'), 'utf8');
    expect(sh).toContain(String.raw`printf 'GIT_SHA=%s\n' "$sha" >> "$dir/dist/server/.dev.vars"`);
    expect(sh).not.toMatch(/GIT_SHA[^\n]*ENV_FILE/);
  });
});
