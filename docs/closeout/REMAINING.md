# api website (Wasl AI) remaining work, 2026-12-05

Nothing here was built or deleted in this closeout. main is `2377bb9` (PR 75, docs only). Last code on main and live: `93745a0` (live is the owner's report only, not read from the server).
Size: S under 1h, M a few hours, L a day or more.

## Not merged (13 pushed branches, PRs 62 to 74)

All wait for judge verdicts (`JUDGES_QUEUE.md`: none received). Keep every branch.

| Item | Kind | Priority | Size | What it needs |
|---|---|---|---|---|
| PR 65 `api/fix-usage-summary-provider-cost` `a2c2c03` | not merged | P1 | S | 1 judge. Removes the provider-cost leak at the source. Live has only the route-level strip |
| PR 70 `api/sec-csp-enforce` `b27e53c` | not merged | P1 | M | 3 judges, then a browser check that no page breaks under enforced CSP |
| PR 69 `api/feat-account-data-export` `32a061f` | not merged | P1 | M | 3 judges (personal data) |
| PR 64 `api/feat-security-alert-rules` `526779a` | not merged | P2 | M | 3 judges |
| PR 72 `api/fix-ssr-route-404` `a13249b` | not merged | P2 | S | 1 judge |
| PR 62 `api/fix-usage-margin-unpriced` `13d0465` | not merged | P2 | S | 1 judge |
| PR 63 `api/feat-route-titles` `9957f4a` | not merged | P2 | S | 1 judge |
| PR 66 `api/feat-palette-contrast` `92c9650` | not merged | P2 | S | 1 judge |
| PR 67 `api/feat-model-badges` `35bec7a` | not merged | P3 | S | 1 judge |
| PR 73 `api/test-admin-scenarios` `5959b9a` | not merged | P3 | S | 1 judge (tests only) |
| PR 74 `api/test-a11y-lint` `9a5c26d` | not merged | P3 | S | 1 judge (tests only) |
| PR 68 `api/docs-shared-standards` `67b15bb` | not merged | P3 | S | 1 judge (docs) |
| PR 71 `api/docs-perf-baseline` `fe385f1` | not merged | P3 | S | 1 judge (docs) |

After any merge: update each branch with main first, run a fresh CI/test run, then merge one PR at a time. Then write a new deploy sheet. `DEPLOY_NOW_93745a0.md` covers no sha after 93745a0.

## Not deployed / not verified

| Item | Kind | Priority | Size | What it needs |
|---|---|---|---|---|
| Live check of PR 61: no `providerCost` in `/api/account/usage` | not deployed (unverified) | P1 | S | Owner runs step 5 of `DEPLOY_NOW_93745a0.md` and sends the result |
| Live check of PR 53 to 60 admin pages | not deployed (unverified) | P2 | S | Owner opens `/admin/quality`, `/admin/prices`, `/admin/roles`, `/admin/payments`, `/admin/usage` |
| Confirm live sha from the server | not deployed (unverified) | P1 | S | Owner runs `cat /opt/wasl/current/REVISION` |
| Public host and health URL | blocked | P1 | S | Owner names the host. `api.usamif.com` is the Career API, not Wasl |

## Not built (from `REQUIREMENTS_MATRIX*.md`)

| Item | Kind | Priority | Size | What it needs |
|---|---|---|---|---|
| Payments: webhook events, exceptions, refunds (AD-10 rest) | not built | P2 | M | Build on read-only list (PR 58) |
| Admin notification inbox (AD-15) | not built | P2 | M | After PR 64 (alert rules) |
| Customer dashboard redesign (FX-14) | not built | P2 | L | After PR 69 |
| 360 px and 1280 px pass (FX-17) | not built | P2 | L | Browser access (TE-13) |
| Browser journeys (TE-09) | not built | P2 | L | Allow local origin for the browser tool |
| Cmd+K palette and admin tour (AD-04, AD-05) | not built | P3 | M | none |
| Idle-user list (AD-17) | not built | P3 | M | none |
| Scheduled CSV reports (AD-14) | not built | P3 | M | none |
| Bulk-action pattern (AD-23) | not built | P3 | M | none |
| Toast component AR and EN (SC-04) | not built | P3 | S | none |
| Date and number formatter rest (SC-06) | not built | P3 | S | none |
| Event catalogue, audit request id (SC-07, SC-18) | not built | P3 | M | Additive migration |
| Page transitions and first-call moment (FX-05 rest) | not built | P3 | M | none |
| Type scale, Arabic font pairing (FX-12) | not built | P3 | M | Font licence check |
| Team accounts (NF-15) | not built | P3 | L | Migration, owner scope |
| Finance Viewer, Growth Analyst roles (AD-07) | not built | P3 | M | Read how roles are stored first |
| Dependency highs: 28 high, 38 moderate (O19-13f) | not built | P2 | M | Tell owner before any runtime bump (order 019) |
| Admin price edit form (O19-10e, O19-11e) | not built | P2 | M | API exists (PR 36); tab is read-only (PR 55) |
| Admin latency and error-rate view (O19-11h) | not built | P3 | M | none |
| Fix stale docs: status `PRS.md`, `CHANGELOG_SINCE_START.md` PR 61 wording, `REQUIREMENTS_MATRIX.md` O19-14c, `DEPLOY_BATCH.md:156`, live-now line in `DEPLOY_NOW_93745a0.md` | not built | P3 | S | Docs only |

## Owner decisions

| Item | Kind | Priority | Size | What it needs |
|---|---|---|---|---|
| Public host for the site | owner decision | P1 | S | Name it. Also needed for HTTPS (SE-19) |
| Real payment provider (NF-07) | owner decision | P2 | L | Merchant account. `PAYMENTS_ENABLED` stays off |
| Real EGP and SAR prices (NF-08) | owner decision | P2 | S | Owner enters values |
| Right to resell model access (NF-16, OD-12) | owner decision | P1 | S | Written right or stay off. Inference stays off |
| Branch protection on main (SE-18, OD-15) | owner decision | P2 | S | GitHub permission |
| Off-box backup and restore drill (SE-20) | owner decision | P2 | M | Server access, storage account |
| External alert channels, watchdog (SE-21) | owner decision | P3 | M | Host and cost |
| Turn on admin AI (`ADMIN_AI_ENABLED`) | owner decision | P3 | S | Owner decides when |
| Coupons, win-back, VAT invoices (NF-09, NF-10, NF-17) | owner decision | P3 | L | Money and legal |
| Organisation payments, points, shared bundles (O19-10c, d, f) | owner decision | P3 | L | Does api sell to organisations |
| Failover model provider (O19-13h) | owner decision | P3 | M | Owner names the provider. Inference stays off |
| Remaining advisories: vinext, zod (SE-23) | owner decision | P3 | M | Runtime bump approval |

Open question for the owner: what is the public address of the api website, and what did `/api/v1/health` return after the 2026-11-30 deploy?

## Frozen work in flight (owner freeze)

Read from GitHub (read-only) when this section was written. Main is `d255c09` for code. The tables above predate it: PRs 62 to 74 are no longer open.

- PR 77 `api/fix-a11y-inline` (TE-08b, accessibility allowances inline on the exact lines): open, not draft, head `ba08977`, 5 files, CI check green, mergeable, no review decision. The api Lead was reviewing it at the freeze. Left: finish the review, update from main, then merge.
- PR 79 `api/fix-contrast-rest` (FX-09b, text colours pass AA in both themes): open, not draft, head `444e4bf`, 3 files, CI check green, mergeable, no review decision. The api Lead was reviewing it at the freeze. Left: finish the review (colour contrast in both themes), update from main, then merge.
- Other open PRs: none. Other unmerged branches with real work: none (only the two branches above are not merged into main).
- Not started, no branch: the "Not built" rows in the table above.
