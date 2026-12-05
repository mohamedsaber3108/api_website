# api website (Wasl AI) closeout checklist

| Item | Value |
|---|---|
| Date | 2026-12-05 |
| origin/main | `2377bb9ccb3c917adf376cb9a63c3a5a0746b9ac` (merge of PR 75, docs only: these closeout files). Last code merge: `93745a08820c90271365c32d5f496ae4a90f8b47` (PR 61) |
| Live sha | `93745a08820c90271365c32d5f496ae4a90f8b47` |
| Evidence for live | The owner's report only (`.usam-ops/plan/DEPLOY_BATCH.md:7`: release.sh run 2026-11-30, REVISION right, service active, `/` 200). No server was read. No public check was run. |
| Public host and health URL | NOT KNOWN. `api.usamif.com` is the Career API and answered 502, so it is the wrong host. Health path is `/api/v1/health`. |
| Rollback target | `bfb2530e9aa7adaa21008ac58b89166aaa992999` |

Marks: ✅ proven, ❌ not done, ❓ unclear (reason in Notes).
"Deployed" is ✅ when the PR is in main and live = main (`git merge-base --is-ancestor` is true for every merge when live equals main). That rests on the owner's report.
"Verified live" is ❓ for every row: no one has recorded a live check. Owner question: what is the public host, and what did `/api/v1/health` and `/api/account/usage` return?
NEW = requested or built since 2026-11-27.

## A. Merged and deployed (34 rows)

| Feature | Requested | Built | Merged to main | Deployed | Verified live | Notes |
|---|---|---|---|---|---|---|
| Admin MFA and recovery codes | ✅ | ✅ | ✅ | ✅ | ❓ | PR 2 `7e3623b` |
| Second approver for credit changes | ✅ | ✅ | ✅ | ✅ | ❓ | PR 6 `5f98b96` |
| Credit holds, balance minus holds | ✅ | ✅ | ✅ | ✅ | ❓ | PR 5 `dc53b68`, PR 12 `4029b37` |
| Public rate limits, hardening, log redaction | ✅ | ✅ | ✅ | ✅ | ❓ | PR 4 `d97d6f5`, PR 9 `a9bd5e9` |
| Audit hash chain, verifier, signed export | ✅ | ✅ | ✅ | ✅ | ❓ | PR 7 `dc4492d`, PR 11 `2560dd8`, PR 17 `ae7159a` |
| Dependency fixes (next, sharp, react, pin) | ✅ | ✅ | ✅ | ✅ | ❓ | PR 3 `d517fa3`, PR 8 `7179e95`, PR 15 `3f85684` |
| Self-hosted fonts, CSP report-only | ✅ | ✅ | ✅ | ✅ | ❓ | PR 14 `592e712`. CSP is NOT enforced (see PR 70 below) |
| Checkout refused while paid inference is off | ✅ | ✅ | ✅ | ✅ | ❓ | PR 10 `d9b9459` |
| Staff session limits | ✅ | ✅ | ✅ | ✅ | ❓ | PR 18 `8e3ab44` |
| Settings and feature flags | ✅ | ✅ | ✅ | ✅ | ❓ | PR 19 `93a7a18` |
| Usage, spend limits, usage CSV | ✅ | ✅ | ✅ | ✅ | ❓ | PR 20 `b593631`, PR 22 `74fdc61` |
| Status page, notifications, mail | ✅ | ✅ | ✅ | ✅ | ❓ | PR 21 `033607e`, PR 23 `9ec4b4d` |
| Payment provider interface, stub, webhook state machine | ✅ | ✅ | ✅ | ✅ | ❓ | PR 1 `eafd4a2`, PR 27 `88628cc`, PR 29 `32421d4`. Payments stay stubbed |
| Hardened systemd unit, backup, release script | ✅ | ✅ | ✅ | ✅ | ❓ | PR 30 `e0fa2a7`, PR 31 `42b28d3` |
| Minimal CI | ✅ | ✅ | ✅ | ✅ | ❓ | PR 16 `339a1c7`. Actions disabled per matrix, tests run by tester chat |
| Gateway baseline, flaky test fix | ✅ | ✅ | ✅ | ✅ | ❓ | PR 28 `a7bec76`, PR 32 `e7d49ce` |
| Docs page, OpenAPI, onboarding | ✅ | ✅ | ✅ | ✅ | ❓ | PR 33 `dc45bef`, PR 34 `bf6e530`, PR 37 `86f78f2` |
| UX accessibility: contrast, motion, focus, lang, forms | ✅ | ✅ | ✅ | ✅ | ❓ | PR 13 `04dcd16`, PR 24 `a826ca1`, PR 25 `8ffab00`, PR 26 `b9fa5fb` |
| Legal pages with versions | ✅ | ✅ | ✅ | ✅ | ❓ | PR 35 `e33ea5c` |
| NEW Prices per currency | ✅ | ✅ | ✅ | ✅ | ❓ | PR 36 `e15d5ed`. Real EGP/SAR values are an owner decision |
| NEW Amount formatting | ✅ | ✅ | ✅ | ✅ | ❓ | PR 39 `b00ce46`. PR 38 was closed and replaced by 39 |
| NEW Admin shell with nav | ✅ | ✅ | ✅ | ✅ | ❓ | PR 40 `7803b86` |
| NEW Admin state views | ✅ | ✅ | ✅ | ✅ | ❓ | PR 41 `035b527` |
| NEW Browser Back and Forward fix | ✅ | ✅ | ✅ | ✅ | ❓ | PR 42 `6e53b3e`. Never tried in a browser, matrix says cause not reproduced |
| NEW Logo and motion tokens | ✅ | ✅ | ✅ | ✅ | ❓ | PR 43 `905ed4e` |
| NEW Engines layer and engine notifications | ✅ | ✅ | ✅ | ✅ | ❓ | PR 44 `8fe124c`, PR 46 `402a11d` |
| NEW Admin AI read tools (flag off) | ✅ | ✅ | ✅ | ✅ | ❓ | PR 45 `8a28f1d`, PR 47 `2577529`. `ADMIN_AI_ENABLED` stays unset |
| NEW Health shows deployed sha | ✅ | ✅ | ✅ | ✅ | ❓ | PR 49 `a2a1a43` |
| NEW Admin overview KPIs | ✅ | ✅ | ✅ | ✅ | ❓ | PR 48 `9f21609`. Charts not built |
| NEW Hero backdrop, card entrance, intro | ✅ | ✅ | ✅ | ✅ | ❓ | PR 50 `07811bb`, PR 51 `bd7468c`, PR 52 `bfb2530` |
| NEW Frozen privacy archive | ✅ | ✅ | ✅ | ✅ | ❓ | PR 53 `ee4e3dd` |
| NEW Admin Quality page | ✅ | ✅ | ✅ | ✅ | ❓ | PR 54 `3b1db36` |
| NEW Admin Prices, Roles, Payments, Usage pages (read only) | ✅ | ✅ | ✅ | ✅ | ❓ | PR 55 `27a3d6e`, 56 `5f62b7f`, 57 `bae160a`, 58 `44e7b14`, 59 `47304c7`, 60 `559b043` |
| NEW Hide provider cost from customers (route level) | ✅ | ✅ | ✅ | ✅ | ❓ | PR 61 `93745a0`. `DEPLOY_BATCH.md:5`: owner live check still to do |

## B. Built, pushed, not merged (13 rows)

All 13 are non-draft, pushed, heads match `JUDGES_QUEUE.md`. No judge verdicts received. None is in main or live.

| Feature | Requested | Built | Merged to main | Deployed | Verified live | Notes |
|---|---|---|---|---|---|---|
| NEW Usage tab note for calls with no provider cost | ✅ | ✅ | ❌ | ❌ | ❌ | PR 62 `13d0465` |
| NEW Page titles, heading focus, skip link | ✅ | ✅ | ❌ | ❌ | ❌ | PR 63 `9957f4a` |
| NEW Security alert rules (SE-16) | ✅ | ✅ | ❌ | ❌ | ❌ | PR 64 `526779a`, 3 judges |
| NEW Provider cost dropped at the source | ✅ | ✅ | ❌ | ❌ | ❌ | PR 65 `a2c2c03`. Live only has the route-level strip |
| NEW Orange buttons pass AA | ✅ | ✅ | ❌ | ❌ | ❌ | PR 66 `92c9650` |
| NEW Model capability badges | ✅ | ✅ | ❌ | ❌ | ❌ | PR 67 `35bec7a` |
| NEW Docs: PR template, data map, AI gate, bilya memo | ✅ | ✅ | ❌ | ❌ | ❌ | PR 68 `67b15bb` |
| NEW Customer data export | ✅ | ✅ | ❌ | ❌ | ❌ | PR 69 `32a061f`, personal data, 3 judges |
| NEW CSP enforced with nonce | ✅ | ✅ | ❌ | ❌ | ❌ | PR 70 `b27e53c`, 3 judges |
| NEW Web vitals baseline (doc) | ✅ | ✅ | ❌ | ❌ | ❌ | PR 71 `fe385f1` |
| NEW Real 404 for unknown paths | ✅ | ✅ | ❌ | ❌ | ❌ | PR 72 `a13249b` |
| NEW Admin scenario tests | ✅ | ✅ | ❌ | ❌ | ❌ | PR 73 `5959b9a` |
| NEW a11y lint and axe baseline | ✅ | ✅ | ❌ | ❌ | ❌ | PR 74 `9a5c26d` |

## C. Requested, not built (18 rows)

| Feature | Requested | Built | Merged to main | Deployed | Verified live | Notes |
|---|---|---|---|---|---|---|
| Cmd+K palette and admin tour | ✅ | ❌ | ❌ | ❌ | ❌ | AD-04, AD-05 |
| Admin notification inbox | ✅ | ❌ | ❌ | ❌ | ❌ | AD-15. PR 62 is not this |
| Idle-user list (segments) | ✅ | ❌ | ❌ | ❌ | ❌ | AD-17 |
| Scheduled CSV reports | ✅ | ❌ | ❌ | ❌ | ❌ | AD-14. Usage CSV export is done (PR 20) |
| Bulk-action pattern | ✅ | ❌ | ❌ | ❌ | ❌ | AD-23 |
| One toast component, AR and EN | ✅ | ❌ | ❌ | ❌ | ❌ | SC-04 |
| One date and number formatter (rest) | ✅ | ❌ | ❌ | ❌ | ❌ | SC-06, amounts done in PR 39 |
| Event catalogue, audit request id | ✅ | ❌ | ❌ | ❌ | ❌ | SC-07, SC-18 |
| Page transitions, first-call moment | ✅ | ❌ | ❌ | ❌ | ❌ | FX-05 rest |
| Type scale and Arabic font pairing | ✅ | ❌ | ❌ | ❌ | ❌ | FX-12 |
| Customer dashboard redesign | ✅ | ❌ | ❌ | ❌ | ❌ | FX-14 |
| 360 px and 1280 px pass on all pages | ✅ | ❌ | ❌ | ❌ | ❌ | FX-17 |
| Team accounts | ✅ | ❌ | ❌ | ❌ | ❌ | NF-15 |
| Browser journeys (e2e) | ✅ | ❌ | ❌ | ❌ | ❌ | TE-09. Blocked: browser tool refused 127.0.0.1 (TE-13) |
| Finance Viewer and Growth Analyst roles | ✅ | ❌ | ❌ | ❌ | ❌ | AD-07, read-only catalogue done (PR 56) |
| Payments: webhook events, exceptions, refunds | ✅ | ❌ | ❌ | ❌ | ❌ | AD-10 rest, read-only list done (PR 58). No admin refund screen (O19-10b) |
| Admin price edit form | ✅ | ❌ | ❌ | ❌ | ❌ | O19-10e, O19-11e. API exists (PR 36), tab is read-only (PR 55) |
| Admin latency and error-rate view | ✅ | ❌ | ❌ | ❌ | ❌ | O19-11h. Quality tab has no chart (PR 54) |

## D. Waiting on the owner (11 rows)

| Feature | Requested | Built | Merged to main | Deployed | Verified live | Notes |
|---|---|---|---|---|---|---|
| Real payment provider | ✅ | ❌ | ❌ | ❌ | ❓ | NF-07. Needs merchant account. `PAYMENTS_ENABLED` stays off |
| Real EGP and SAR prices | ✅ | ❓ | ❓ | ❓ | ❓ | NF-08. Admin price screen is read-only (PR 55) |
| Right to resell model access | ✅ | ❌ | ❌ | ❌ | ❓ | NF-16, OD-12. Inference stays off |
| HTTPS on a domain | ✅ | ❌ | ❌ | ❌ | ❓ | SE-19. Domain unknown, same gap as the health URL |
| Branch protection on main | ✅ | ❌ | ❌ | ❌ | ❓ | SE-18. Needs GitHub permission |
| Off-box backup and restore drill | ✅ | ❓ | ✅ | ❓ | ❓ | SE-20. Script merged (PR 30), off by default, no drill run |
| External alert channels, watchdog | ✅ | ❌ | ❌ | ❌ | ❓ | SE-21. Needs host and cost |
| Turn on admin AI | ✅ | ✅ | ✅ | ✅ | ❓ | Code live but flag off. Owner decides when |
| Coupons, win-back, VAT invoices | ✅ | ❌ | ❌ | ❌ | ❓ | NF-09, NF-10, NF-17. Money and legal |
| Organisation payments, points, shared bundles | ✅ | ❌ | ❌ | ❌ | ❓ | O19-10c, 10d, 10f. Needs decision |
| Failover model provider | ✅ | ❌ | ❌ | ❌ | ❓ | O19-13h. Owner names the provider. Inference stays off |

## Row counts

| Mark | Rows |
|---|---|
| ✅ deployed and verified live | 0 |
| ❌ (not built, or built and not merged) | 31 (sections B and C) |
| ❓ (merged and deployed but not verified live, or owner decision) | 45 (sections A and D) |
| Total | 76 |

Rejected on purpose (not counted, reasons in `REQUIREMENTS_MATRIX*.md`): 36 rows, such as Keycloak, LangChain, Lottie, subscriptions, saved cards.

## Branches

All 13 remote branches not merged into origin/main. Source: `git branch -r --no-merged origin/main`, `git log --no-walk`. Status "complete" means the PR was built to its scope and passed its own Reviewer round; it awaits judges. No branch is a duplicate or unfinished. Related pair: PR 65 does at the source what PR 61 does at the route; keep both.

| Branch | PR | Last commit | Date | Subject | Status |
|---|---|---|---|---|---|
| `origin/api/fix-usage-margin-unpriced` | 62 | `13d0465` | 2026-11-30 | PR 62 review: Arabic wording, count in bdi; tests | complete |
| `origin/api/feat-route-titles` | 63 | `9957f4a` | 2026-11-30 | FX-02 review r1: focus on screen change, id=main, focus rings | complete |
| `origin/api/feat-security-alert-rules` | 64 | `526779a` | 2026-11-30 | SE-16 review r1: login-failure limit 6, alerts kick delivery | complete |
| `origin/api/fix-usage-summary-provider-cost` | 65 | `a2c2c03` | 2026-11-30 | usageSummary drops providerCostMicroUsd at the source | complete |
| `origin/api/feat-palette-contrast` | 66 | `92c9650` | 2026-11-30 | FX-09 review r1: CTA text passes AA | complete |
| `origin/api/feat-model-badges` | 67 | `35bec7a` | 2026-11-30 | AI-04 review r1: JSON hint, Arabic vision word | complete |
| `origin/api/docs-shared-standards` | 68 | `67b15bb` | 2026-11-30 | AI-14: bilya.ai competitor memo | complete (docs) |
| `origin/api/feat-account-data-export` | 69 | `32a061f` | 2026-12-02 | PR 69 review r1: Sec-Fetch-Site, nosniff, 5 tests | complete |
| `origin/api/sec-csp-enforce` | 70 | `b27e53c` | 2026-12-02 | PR 70 review r1: strip client CSP request headers | complete |
| `origin/api/docs-perf-baseline` | 71 | `fe385f1` | 2026-12-02 | PR 71 review r1: wording and re-run steps | complete (docs) |
| `origin/api/fix-ssr-route-404` | 72 | `a13249b` | 2026-12-02 | PR 72 review r1: test every page, admin section | complete |
| `origin/api/test-admin-scenarios` | 73 | `5959b9a` | 2026-12-03 | PR 73 review r1: exact route list, owner controls | complete (tests) |
| `origin/api/test-a11y-lint` | 74 | `9a5c26d` | 2026-12-03 | PR 74 review r1: test against recommended set | complete (tests) |

Not read (GitHub open/closed state of PRs 62 to 74, no network). Sibling worktrees `/home/ec2-user/projects/api_website-*` were checked by the 2026-12-04 audit: each head is a branch above or already in main. Uncommitted files inside them were not checked.

## Pass 2 (2026-12-05): 89 rows checked, 5 fixed

Checked from scratch by a second reader: 73 feature rows (as pass 1 counted them), 13 branch rows, and 3 command spot-checks against `DEPLOY_NOW_93745a0.md`.

Found correct:
- `git branch -r --no-merged origin/main` lists exactly the 13 branches. Every last commit sha and date matches.
- All 60 cited merge shas (PRs 1 to 61 except 38) exist on the first-parent line of origin/main with the PR number named in the row (read from `git log --first-parent`). Since live `93745a0` is on that line, each one is an ancestor of the live sha. PR 38 is not in main (closed, replaced by 39), as stated.
- Deployed marks rest on the owner's report only (`DEPLOY_BATCH.md:7`: release.sh run, REVISION right, service active, `/` 200). They are kept as ✅ with that source named in the header. If chat-3 wants a strict reading (live not read from the server), change the Deployed column in section A to ❓.
- Verified live is ❓ everywhere. No row cites a check by chat-3 or the owner that reads a feature.
- VERIFY_COMMANDS paths match `DEPLOY_NOW_93745a0.md` for: `/opt/wasl/current/REVISION`, backup `/etc/cron.daily/wasl-backup`, health `http://127.0.0.1:8787/api/v1/health`, `release.sh` and `--rollback`.

Fixes:
1. Header: origin/main is now `2377bb9` (PR 75, docs only), not `93745a0`. Last code merge stays `93745a0`.
2. VERIFY_COMMANDS step 1 expected `93745a0` for `rev-parse origin/main`. It now says `2377bb9`, with a diff check that only `docs/closeout/` changed.
3. VERIFY_COMMANDS step 2 and 5 wording: live is compared with the last code merge, not with main.
4. Missing rows added from `REQUIREMENTS_MATRIX.md`: admin price edit form (O19-10e, O19-11e) and admin latency and error-rate view (O19-11h) in section C; failover model provider (O19-13h) in section D. The same three were added to REMAINING. Totals are now 76 rows (31 ❌, 45 ❓).
5. REMAINING intro: main sha and live sha stated separately.

Not checked: GitHub PR state, any live server, tests, and `PRS.md` in the sibling worktrees (the matrix was used instead).
