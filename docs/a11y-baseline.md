# Accessibility baseline (TE-08)

Two checks, measured 2026-12-03 on main `93745a0` plus this PR's lint change.

## 1. Lint: jsx-a11y rules (runs with `pnpm lint`)

- `eslint.a11y.mjs` turns on the 31 rules that eslint-plugin-jsx-a11y 6.10.2 has on in its recommended set, all as errors. The plugin already comes with eslint-config-next, so there is no new dependency.
- One change from upstream: `no-noninteractive-tabindex` also allows `role="region"`, so a scrolling table can be reached by keyboard.
- Vendored shadcn files in `components/ui` are left out, like the other strict rules.
- Allowed on purpose, with the reason next to each:
  - tablists in catalog, dashboard and discovery handle arrow keys for the tab buttons inside them;
  - a catalog card click is a mouse shortcut; the title button opens it by keyboard;
  - the dialog backdrop click is a mouse shortcut; Escape closes it;
  - the sign-in MFA code field takes focus, because it is the only thing to do on that step.
- Result: 0 errors. `tests/a11y-lint.test.ts` checks that the rules are on and catch an image without alt and a clickable div.

## 2. axe-core 4.11.4 in a browser (local, not in CI)

- Built worker on local wrangler, headless Chromium, 1280 x 800, reduced motion on, WCAG 2.0 and 2.1 A and AA rules.
- 10 signed-out pages, Arabic and English. The dark theme was not reached (the app reads it from local storage, not the system setting), so these are light theme only.
- Only one rule fails: `color-contrast`. No missing names, labels, landmarks or lang.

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
| `#888d89`, `#969895`, `#9ea59e` greys | white | 2.5 to 3.4 | home and models numbers |
| `#a36e1b` amber | white | 4.37 | status "pending" |
| `#5bb8a8` teal | white | 2.36 | playground link |

## Follow-up (queued, not in this PR)

- FX-09b: fix these colours in `app/globals.css` after PR 66 (FX-09, orange) merges, because both edit that file. Then re-run axe, including the dark theme.
