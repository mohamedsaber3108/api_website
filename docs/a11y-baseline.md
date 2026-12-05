# Accessibility baseline (TE-08)

Two checks, measured 2026-12-03 on main `93745a0` plus this PR's lint change.

## 1. Lint: jsx-a11y rules (runs with `pnpm lint`)

- `eslint.a11y.mjs` turns on the 31 rules that eslint-plugin-jsx-a11y 6.10.2 has on in its recommended set, all as errors. The plugin already comes with eslint-config-next, so there is no new dependency.
- One change from upstream: `no-noninteractive-tabindex` also allows `role="region"`, so a scrolling table can be reached by keyboard.
- Vendored shadcn files in `components/ui` are left out, like the other strict rules.
- Allowed on purpose, with the reason next to each:
  - tablists in catalog, dashboard and discovery handle arrow keys for the tab buttons inside them (inline in discovery; file-scoped in catalog and dashboard until PRs 67 and 69 merge, then inline: TE-08b);
  - a catalog card click is a mouse shortcut; the title button opens it by keyboard;
  - the dialog backdrop click is a mouse shortcut; Escape closes it;
  - the MFA code field takes focus for an enrolled admin, because the panel shows only when a code is asked for (admin gate or step-up).
- Result: 0 errors. `tests/a11y-lint.test.ts` checks the rule list against the plugin's recommended set, that the rules catch an image without alt, a clickable div and a tab stop on a plain div, and that `components/ui` is left out while other files are checked.

## 2. axe-core 4.11.4 in a browser (local, automated, not in CI)

- Built worker on local wrangler, headless Chromium, 1280 x 800, reduced motion on, WCAG 2.0 and 2.1 A and AA rules.
- 10 signed-out pages, Arabic and English. The dark theme was not reached (the app reads it from local storage, not the system setting), so these are light theme only.
- Only one rule fails: `color-contrast`. No missing names, labels or lang. Landmark rules are axe best-practice rules and were not run. WCAG 2.2 was not tested.
- Automated checks find only part of the problems. This is not a full WCAG audit. Signed-in pages (dashboard, admin), dialogs and the MFA step were not scanned.
- The script is not kept in the repo (it borrows playwright-core, which is not a project dependency).

| page | nodes failing contrast (ar / en) |
|---|---|
| `/` | 18 / 18 |
| `/models` | 54 / 57 |
| `/docs` | 13 / 13 |
| `/status` | 1 / 5 |
| `/playground` | 2 / 2 |
| `/pricing`, `/login`, `/register`, `/privacy`, `/support` | 1 / 1 each |

The 1 on every page is the small text in the header logo, brand orange `#ee6439` on `#fbfaf7` (3.08:1).

Main colours that fail (AA needs 4.5:1 for small text):

| colour | on | ratio | where |
|---|---|---|---|
| `#abb1aa` | white | 2.18 | `/`, `/models` small labels (`em`) |
| `#ee6439` | `#fbfaf7` | 3.08 | header logo small text |
| `#429676` green | white or pale green | 3.1 to 3.6 | docs, free tag, active pill |
| `#888d89`, `#9ea59e` greys | white | 2.5 to 3.4 | home numbers |
| `#969895` grey | `#fbfaf7` | 2.78 | models labels |
| `#d07754` | `#fce7dd` | 2.73 | models selected tab count |
| `#15957f` | white | 3.72 | status "ready" |
| `#a36e1b` amber | white | 4.37 | status "pending" |
| `#5bb8a8` teal | white | 2.36 | playground link |

## Follow-up (queued, not in this PR)

- FX-09b: fix these colours in `app/globals.css` after PR 66 (FX-09, orange) merges, because both edit that file. Then re-run axe, including the dark theme.
