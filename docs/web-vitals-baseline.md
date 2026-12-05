# Web vitals baseline (TE-11)

Lab numbers for LCP, INP and CLS on main `93745a0` (a clean worktree of that commit), measured 2026-12-02. They are a starting point to compare later changes against, not a target and not field data.

## How it was measured

- Built worker (`pnpm build`, then `pnpm start --port 8794`), local wrangler, local database. No CDN, no HTTPS.
- Headless Chromium (Playwright 1194 build), cache off, 3 runs per row, median shown.
- Mobile: 360 x 780, CPU slowed 4x, network 1.6 Mbps down, 750 kbps up, 150 ms latency.
- Desktop: 1280 x 800, no slowdown.
- LCP and CLS from `PerformanceObserver` (`largest-contentful-paint`, `layout-shift` without recent input).
- INP here is one interaction only: a click on the language button (`EN`), read from `event` entries. It is not a real INP, which needs many interactions.
- Signed-out pages only. Dashboard and admin need an account and are not in this table.
- The `/privacy` row came from a second run with the same settings.
- CLS leaves out shifts within 500 ms of the click, as the browser does.
- JS sizes below are the built files in `dist/client`, gzip-compressed locally, for the scripts the home page HTML loads.

## Results

| page | mobile LCP ms | mobile INP ms | mobile CLS | desktop LCP ms | desktop INP ms | desktop CLS |
|---|---|---|---|---|---|---|
| `/` | 2452 | 192 | 0.003 | 340 | 112 | 0.004 |
| `/models` | 2424 | 248 | 0.003 | 596 | 88 | 0.004 |
| `/pricing` | 2412 | 144 | 0.003 | 624 | 56 | 0.004 |
| `/docs` | 2400 | 144 | 0.003 | 648 | 72 | 0.004 |
| `/login` | 2420 | 56 | 0.023 | 340 | 24 | 0.004 |
| `/status` | 2448 | 96 | 0.007 | 316 | 24 | 0.005 |
| `/privacy` | 2080 | 96 | 0.003 | 444 | 24 | 0.004 |
| unknown path (`/legal/privacy`) | 2404 | 80 | 0.273 | 336 | 24 | 0.262 |

Google's "good" lines: LCP 2500 ms, INP 200 ms, CLS 0.1.

## JavaScript on the home page

| file | raw KB | gzip KB |
|---|---|---|
| `wasl-app-*.js` | 579 | 117 |
| `index-*.js` | 224 | 57 |
| `framework-*.js` | 185 | 57 |
| other 3 files | 1 | 0 |
| total | 992 | 233 |

HTML of `/` is 32 KB.

## What the numbers show

1. Mobile LCP sits near 2.4 s on every page, close to the 2.5 s line. This is consistent with the JS download setting it, not the page content; no run isolates that.
2. The server always renders the home screen. `lib/use-route.ts` starts on `home` and reads the URL only after hydration. So every other page shows its real content only after about 233 KB gzip of JS has loaded and run.
3. An unknown path returns HTTP 200, shows the home screen, then swaps to "Page not found". That swap is the 0.26 CLS, and search engines see a 200 for a page that does not exist.
4. `wasl-app-*.js` appears to hold every screen, admin included, in one chunk (it contains the admin API paths), so signed-out visitors appear to download admin code.
5. INP for one click is under 200 ms on desktop and near or above it on slow mobile for the home and models pages.

## Follow-up rows (queued in the plan, not in this PR)

- TE-11b: server renders the screen the URL asks for, and unknown paths return 404. Needs the client to start from the same screen to avoid a hydration mismatch.
- TE-11c: split admin and dashboard screens out of the first chunk with dynamic import.

## Re-run

The measuring script is not in the repo, because `playwright-core` is not a project dependency. To repeat:

1. Build and start the worker as above.
2. For each page in the table and each of the two settings, open the page 3 times in a fresh browser context with cache off.
3. Register the three observers before the page loads, wait for network idle, click the `EN` button, wait 600 ms, then read LCP, CLS and the longest event duration.
4. Take the median of the 3 runs and compare on the same machine.
