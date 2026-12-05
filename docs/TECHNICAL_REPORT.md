# Wasl AI: Technical Report

Wasl AI is an Arabic and English website and API that lets developers browse AI models, compare prices, and (when switched on) buy metered access to them through one OpenAI-compatible endpoint. This report describes what is built and running in production, and says plainly what is built but not switched on.

## Executive Summary

Wasl AI gives a developer one account, one API key and one prepaid balance for many AI models. The product has three parts:

- A public catalog of models with live prices, five display currencies, comparison and favourites.
- A customer area: sign-up with email verification, API keys, usage and spend limits, billing history, support tickets, data export.
- An admin console with 14 sections for staff, protected by multi-factor sign-in, a second-approver rule for sensitive actions, and a tamper-evident audit log.

What is live: the website, the catalog, accounts and sessions, API keys, the usage dashboard, the support desk, the admin console, the public status page and the health endpoint. The current main branch is deployed, the health endpoint answers "ok", the version it reports matches the deployed code, and the browser security policy (CSP) is enforced.

What is built but not switched on: paid model calls (the gateway), card payments, and the admin AI assistant. In production the health endpoint reports billing and inference as "not configured". They need business decisions first: a payment merchant account, and written permission to resell model access. The code for both is complete and tested against stubs, and each has an off switch.

The work was delivered in 76 merged pull requests (285 commits), 11 database migrations, 65 API route files with 80 endpoints, 42 screens, and a test suite of 71 test files with 619 test cases, plus a script-level test for the deploy tools. Two small pull requests (accessibility allowances and text contrast) are open and not yet merged; they are not counted as delivered.

## System Inventory

Every number below was counted from the code on the main branch.

| Measure | Count | How counted |
|---|---|---|
| Apps | 1 web application (pages and API in one worker) | One app folder; no separate mobile or desktop app |
| Screens and pages | 42 | Home page + 10 public pages + 5 account-entry pages + 4 legal pages + 6 dashboard tabs + 14 admin sections + the stub checkout page + the 404 page (the dashboard and admin shells are containers and are not counted) |
| API endpoints | 80 | Exported GET, POST, PUT, PATCH and DELETE handlers in route files: 37 GET, 31 POST, 4 PUT, 4 PATCH, 4 DELETE |
| API route files | 65 | Route files under the API folder |
| Endpoint groups | 8 | Account 16, Admin 26, Auth 17, Billing 5, Catalog 1, Exchange rates 1, Support 4, Public v1 API 10 |
| Backend modules | 25 server modules + 5 payment files + 7 engine files + 2 admin-AI files | Files under the server, payments, engines and admin-AI library folders |
| Frontend components | 22 feature components + 62 base UI components | Component folder, top level and UI sub-folder |
| Data tables | 23 | Table definitions in the schema file |
| Migrations | 11 | Numbered migration files |
| Integrations | 3 external services (Stripe, OpenRouter, Resend) + a payment stub + a stored exchange-rate snapshot | Provider code and configuration |
| Background jobs | 4 | 3 internal engines (usage, permissions, notifications) fed by an outbox, and the outbox delivery step |
| Scheduled tasks | 4 | Daily database backup (installed by the setup script); daily audit export, daily audit verification and off-box backup (timer files provided; enabling is a deploy step) |
| Automated CI checks | 5 in 1 job | Lint, type check, tests, build, deploy-script tests |
| Test files | 72 | 71 test-suite files + 1 deploy-script test |
| Test cases | 619 | Test and it blocks counted in the 71 suite files |
| Lines of code | 28,106 | Lines in code, style and script files in the app, components, lib, db, tests and scripts folders |
| Deploy and ops scripts | 16 files | Files in the deploy folder (scripts and example service and timer units) |

## Product Overview

**Problem.** Developers who want to use many AI models face many vendors, many keys, many invoices and unclear prices. Teams in the Arabic-speaking market also lack a local-language experience and local-currency pricing.

**Solution.** One place to see every model and its price, and one OpenAI-compatible API to call them, paid from one prepaid credit balance. Money is tracked in whole micro-dollars in an append-only ledger, so every charge can be explained.

**Target users.**
- Developers and small teams who call AI models from code.
- Evaluators who only want to compare models and prices.
- Staff (support, admin, super admin) who run the platform.

**Main journeys.**
1. *Explore:* open the catalog, filter and compare models, switch language (Arabic or English, right-to-left supported) and currency, save favourites.
2. *Join:* register, verify the email address, accept the current terms, land on the dashboard.
3. *Build:* create an API key with scopes, an expiry and a rate limit, copy a ready code sample from the docs page, call the API.
4. *Pay and monitor:* top up credit, watch the balance, held amount and available amount, set monthly spend limits, download usage as CSV.
5. *Get help:* open a support ticket and read staff replies; check the public status page for incidents.
6. *Operate (staff):* review users, approve sensitive changes with a second person, manage tickets, models, prices, flags and incidents, and inspect the audit log.

## Feature Catalog

### Catalog and discovery
- **Model catalog** from a stored snapshot of the provider's list, with live-style prices, filters, comparison and CSV export. *Value:* a developer sees what a model costs before writing code.
- **Capability badges** (for example vision, JSON output) with Arabic and English labels. *Value:* faster model choice.
- **Display currencies** (USD, EGP, SAR, AED, EUR) from a stored exchange-rate snapshot, with one amount formatter used across screens. *Value:* prices in the reader's own currency.
- **Favourites** saved per account. *Value:* quick return to chosen models.
- **Live try (bring your own key)** endpoint for a short test with the visitor's own provider key. *Value:* test before paying.

### Accounts and sessions
- **Registration, email verification, password reset** with single-use, hashed tokens. *Value:* verified, recoverable accounts.
- **Session management**: list and end sessions; session cookie is HttpOnly and only its hash is stored. *Value:* a stolen database does not give working sessions.
- **Account deletion and data export**: a download of the customer's own data, limited to 3 per hour, each one recorded in the audit log. *Value:* privacy rights handled in the product.
- **Terms versioning**: customers accept the current version of the terms and are asked again when it changes. *Value:* provable consent.
- **Sign-up credit** granted once per verified person (email aliases such as plus-tags and Gmail dots are folded to one address). *Value:* trial credit without easy abuse.

### API keys and the gateway
- **API keys** with scopes (chat, usage), expiry, per-key rate limit, rotation, and revoke. Only a hash of each key is stored. *Value:* safe keys with clear control.
- **Chat completions gateway** (`POST /api/v1/chat/completions`), OpenAI-compatible, with streaming. It reserves the worst-case cost first, calls the provider, then settles the real cost. A failed call costs nothing; a cut stream is still charged for what was delivered. *Value:* the balance cannot go below zero, and customers are not charged for failures. **Built, not switched on in production.**
- **Public API**: model list, model detail, price estimate, balance, usage, status, health, and an OpenAPI 3.1 description. *Value:* standard tooling works out of the box.
- **Docs page with code samples** that are tested by the suite. *Value:* samples that work.

### Billing and credit
- **Prepaid credit ledger** (append-only; balance is the sum of entries) with holds for running calls. *Value:* exact, auditable money.
- **Top-up checkout** through a payment provider interface with a Stripe implementation and a built-in stub; signed, replay-safe webhooks; refunds; invoices. *Value:* a path to real payments without rewriting code. **Built, not switched on: the payments flag is off and no merchant account is connected.**
- **Prices per package and currency**, set by hand by a super admin (not converted at checkout). *Value:* local prices that the business controls.
- **Usage and spend limits**: monthly limit per account and per key; usage table and CSV; a low-balance email. *Value:* no surprise bills.
- **Provider cost is hidden from customers** (stripped at the route and dropped at the source). *Value:* margin is not exposed.

### Support
- **Tickets** with replies for customers and a staff inbox with priority, assignee and status. *Value:* one place for customer questions.
- **Public status page** with live checks and incidents (open ones and those resolved recently). *Value:* trust during outages.

### Admin console (14 sections)
Overview, Users, Approvals, Tickets, Models and pricing, Settings (feature flags), Incidents, Engines, Quality and bugs, Usage, Payments, Roles and permissions, Packages and prices, Audit log. Each section has a minimum role (support, admin or super admin) that the server also enforces.
- **Users**: view, suspend, change role, adjust credit. *Value:* day-to-day account care.
- **Approvals**: credit adjustments and promotion to admin wait for a second person; the requester cannot approve their own request; requests expire. *Value:* no single person can move money or grant power alone.
- **Models and pricing**: per-model on/off switch and markup. *Value:* commercial control.
- **Settings and flags**: an emergency stop for inference and other switches. *Value:* a fast safety brake.
- **Audit log**: hash-chained, with a verifier and signed exports. *Value:* tampering can be detected.
- **Overview KPIs, Quality, Usage, Payments, Roles, Prices**: read-only views over real data. *Value:* visibility. (Editing prices and refund screens are on the roadmap.)
- **Security alerts**: rules that turn audit patterns (repeated login failures, role changes, locked MFA, repeated webhook events) into mail to admins. *Value:* early warning.
- **Engines page**: shows the three internal engines (usage, permissions, notifications), their health and events.
- **Admin AI assistant, read tools only**: 6 read-only tools (KPI summary, usage summary, recent errors, tickets, prices, audit search) with role checks, rate limits and secret scrubbing. **Built, not switched on: the flag is off.**

### Interface quality
- Arabic and English with right-to-left layout, self-hosted fonts, a shared motion system that respects the "reduce motion" setting, an official logo, a hero intro, card entrance effects, page titles and skip link, focus handling on screen changes, and colour-contrast fixes (a11y).
- A real 404 page for unknown paths, and state views (loading, empty, error) for admin screens.

### Legal
- Four legal pages (terms, privacy, refund, acceptable use) with versions and a frozen archive of older versions. The texts are drafts that still need lawyer review and the company name.

### Screens by area

- **Public (11 pages):** the home page, models, providers, rankings, pricing, playground (live try), docs, use-cases, support, trust, status.
- **Account entry (5 pages):** login, register, forgot password, reset password, verify email.
- **Legal (4 pages):** terms, privacy, refund, acceptable use.
- **Customer dashboard (6 tabs):** overview, keys, usage, billing, support, settings.
- **Admin console (14 sections):** listed under the admin console above.
- **Other (2):** the test checkout page of the payment stub, and the 404 page.

### Roles and what each can do

| Role | Can do |
|---|---|
| Visitor | Browse the catalog, compare, read docs, trust, legal and status pages, try a model with their own key. |
| Customer | Everything above, plus keys, usage, limits, billing, support tickets, favourites, data export, account deletion. |
| Support | Admin console sections Overview, Tickets, Incidents, Engines, Quality (MFA required). |
| Admin | Adds Users, Approvals, Models and pricing, Settings, Usage, Payments, Roles. |
| Super admin | Adds Packages and prices and the Audit log. |

### API endpoints by group (80 in total)

| Group | Count | What it covers |
|---|---|---|
| Public v1 API | 10 | Chat completions, models, model detail, price estimate, balance, usage, status, health, live try, OpenAPI description |
| Auth | 17 | Register, verify email, resend, login, logout, session, sessions, forgot and reset password, accept terms, MFA begin, confirm, verify, status and recovery |
| Account | 16 | Profile, password, keys (list, create, revoke, rotate), limits, saved models, usage and its CSV, playground, data export, account |
| Billing | 5 | Billing summary, checkout, invoice, webhook, stub pay |
| Support | 4 | Customer ticket list, create, ticket detail and reply |
| Admin | 26 | Users, credits, requests (approvals), tickets, models, settings, incidents, overview, payments, prices, usage, audit, engines, AI tools |
| Catalog and exchange rates | 2 | Catalog snapshot, exchange rates |

### Frontend structure

- **One single-page application** with its own route table (21 named pages), page titles, focus handling and Back/Forward support, rendered on the server for the first paint.
- **Components.** 22 feature components (catalog explorer, dashboard, admin, auth, MFA, customer center, status center, live try, docs samples, spend limits, legal, dialogs, data table, session timeout, terms banner, and others) on 62 base UI components in a shadcn-style design system with Tailwind CSS design tokens and a motion token file.
- **State.** React state and a small route-state module; no global state library. Server data is read through one client API helper.
- **Localization.** Arabic and English with right-to-left layout, mail templates in both languages, five display currencies.
- **Responsiveness.** Layouts are fluid. A formal pass at phone and wide-screen sizes has not been done; it is on the roadmap.

### Backend modules

Authentication and sessions, MFA, API keys, rate limits, credit ledger and holds, gateway, usage and limits, low-balance notice, bonus credit, catalog and prices, feature flags, approvals, audit chain, security alerts, security headers, redaction, email and mail templates, payments (interface, Stripe, stub, completion), health, and the three engines with their outbox. A small admin AI module holds the 6 read tools.

### Background work, notifications and files

- **Outbox and engines.** Events are written to the database outbox and delivered to three engines (usage, permissions, notifications). A staff-only endpoint can trigger delivery.
- **Notifications.** Email only: verification, password reset, receipts, support replies, low balance, security alerts and incident notices, in Arabic and English. In-app notices are banners and dialogs (terms banner, session timeout, confirm dialogs). There is no SMS and no push notification.
- **Files and media.** No file upload exists. Customers and staff download CSV files (usage, catalog) and a JSON data export. Fonts and the logo are served from the app itself.

## Development Journey

The work ran in five phases.

**1. Foundation.** A first full backend, dashboard, admin console and server deployment scripts existed as one drop. This phase added a test base for money and sign-in code, upgraded the web framework and runtime libraries to fixed versions, and added admin multi-factor sign-in.

**2. Core Product.** Hardened money flow: credit holds so a call cannot overspend, balance minus holds, a second approver for credit changes, refusal of checkout while paid inference is off, public rate limits, log redaction, a tamper-evident audit chain with a verifier and signed export, and a minimal CI definition.

**3. Expansion.** Settings and feature flags, usage and spend limits, status page and email notifications, a payment-provider interface with a stub and a webhook state machine, a docs page with an OpenAPI description, legal versioning, per-currency prices, accessibility passes, hardened service and backup scripts.

**4. Hardening and Visible Product.** An admin shell with navigation and state views, official logo and motion tokens, an engines layer with an outbox and notifications, admin AI read tools (off), a health endpoint that shows the deployed version, admin overview KPIs, hero and card animations, and read-only admin pages for Quality, Prices, Roles, Payments and Usage.

**5. Production.** Provider-cost hiding at the source, model badges, route titles and focus, customer data export, security alert rules, enforced CSP with a per-request nonce, a real 404, admin scenario tests, accessibility lint, performance baselines, and a deploy of the final main with live checks.

## Enhancements & Changes

**UX.** Right-to-left and Arabic contrast fixes; keyboard focus and tab handling; language semantics; one amount formatter; admin state views; hero backdrop, card entrance and intro motion with reduced-motion support; orange buttons raised to the AA contrast level; page titles; a Back/Forward navigation fix; a real 404.

**Performance.** A repeatable gateway-overhead measurement script (with a local stub provider), a web-vitals baseline document, and tested statistics helper. These measure; they do not set targets.

**Security.** Admin MFA with recovery codes; second approver; credit holds; rate limits on public routes; log redaction; hash-chained audit log with signed export; staff session limits; self-hosted fonts and an enforced CSP; HSTS on secure connections; security alerts; dependency upgrades; provider cost removed from customer responses.

**Data.** Eleven migrations, from the first schema to spend limits, price points and the engine outbox; a data-model map; per-currency price points; frozen legal archive; customer data export.

**Integrations.** A payment-provider interface (stub plus Stripe), signed webhooks, a mail sender, a model-provider connection through OpenRouter, an OpenAPI description.

**Ops.** A deploy script that records the deployed commit, a rollback script that checks migrations are additive before rolling back, a hardened service unit, daily database backups, a daily audit export and verification (timers provided), an optional off-box backup script (off by default), and a CI definition.

## Architecture

A single web application renders pages and serves the API from the same worker. A local SQLite-compatible database holds all data. A reverse proxy in front terminates connections, and the service manager keeps the process running.

```mermaid
flowchart LR
  Visitor[Visitor / Customer browser] --> Proxy[Reverse proxy]
  Dev[Developer client with API key] --> Proxy
  Staff[Staff browser with MFA] --> Proxy
  Proxy --> App[Web app and API worker]
  App --> Pages[Pages: catalog, dashboard, admin, docs, status]
  App --> API[API routes: auth, account, billing, support, admin, v1]
  API --> Guards[Role checks, rate limits, audit]
  API --> Ledger[Credit ledger and holds]
  API --> DB[(SQLite-compatible database, 23 tables)]
  Ledger --> DB
  Guards --> DB
  API --> Outbox[Engine outbox]
  Outbox --> Engines[Usage, permissions, notifications engines]
  Engines --> Mail[Mail provider]
  API -. switched off .-> Model[Model provider]
  API -. switched off .-> Pay[Payment provider]
  Backup[Daily backup and audit export timers] --> DB
```

Key design points:
- **One worker, one database.** Pages and API share code (roles, money rules, validation), so rules cannot drift.
- **Money in integers.** All balances are whole micro-dollars; each ledger row has a unique idempotency key.
- **Write-ahead audit.** Sensitive admin actions write an audit row before the change.
- **Outbox for events that must not be lost.** Mail and security alerts are queued in the database and delivered afterwards; a missed send stays queued.
- **Fail closed.** If a flag, role or setting is missing, the safer behaviour applies and the API answers "not configured".

## Technology Stack

| Technology | Why it fits |
|---|---|
| React 19 | Component UI with server rendering; large ecosystem. |
| Next.js API through Vinext (Next on Vite) | One codebase for pages and API; fast builds. Vinext is an early release, noted under risks. |
| Cloudflare Workers runtime (workerd) and Wrangler | Standard web APIs, the same runtime that suits a later move to the edge. |
| D1 / SQLite with Drizzle ORM | Small, transactional, easy to back up; typed queries and generated migrations. |
| Zod | Validates input at every boundary. |
| Tailwind CSS 4 and shadcn-style components | Consistent design system, right-to-left friendly. |
| TypeScript 5.9 | Type safety across server and client. |
| Vitest | Fast tests; the database runs as a real in-memory SQLite. |
| ESLint with an accessibility rule set | Automated checks for a11y regressions. |
| Node 22 and pnpm | Pinned toolchain with a lockfile. |
| Reverse proxy (Caddy) and systemd | Simple, well-known process and connection management. |
| Stripe, OpenRouter, Resend | Payments, model access and email, behind interfaces so they can be swapped. |

## Infrastructure & Deployment

- **Hosting model.** One Linux virtual machine on a major cloud provider. A reverse proxy faces the internet; the app runs as a service under systemd with memory, CPU and file limits in a hardened unit file.
- **Containers.** None. The app runs directly under the service manager.
- **Release.** A release script unpacks a numbered release folder, records the exact commit, restarts the service and checks health. The health endpoint returns the first 12 characters of the deployed commit, so a release can be compared with the expected one.
- **CI.** One workflow with one job (`check`) runs on every pull request and on main: install with a frozen lockfile, lint, type check, tests, build and the deploy-script tests. Permissions are read-only and a newer run cancels an older run on the same branch. In practice, review and test runs were also done locally by reviewers because hosted CI was not always available.
- **Environments.** Local development (with a development mode that is ignored in production) and production. There is no separate staging environment.
- **Backups.** A daily database backup kept for 14 days on the same machine; a daily signed audit export and verification (timers supplied); an off-box copy script that is off until a destination is chosen. No restore drill has been recorded.
- **Rollback.** One command flips back to the previous release. A second script checks that the database changes made since are additive before it does so, and takes a backup first.
- **Monitoring.** A health endpoint (database, catalog, inference, billing, email, version), a public status page, security-alert mail, and journal logs. There is no external alert channel or watchdog yet.
- **Transport.** HSTS is sent when the connection is secure. Moving the site fully behind HTTPS on a named domain was an owner decision still open in the closeout list.

## Data Model Overview

23 tables in 11 migrations.

| Group | Tables | Notes |
|---|---|---|
| People and access | accounts, sessions, auth_tokens, mfa_credentials, mfa_recovery_codes | Roles: customer, support, admin, super_admin. MFA secret stored encrypted; recovery codes stored as keyed hashes. |
| API access | api_keys | Only hash and prefix stored. |
| Money | credit_ledger, credit_holds, payments, payment_webhook_events, invoices, price_points | Ledger is append-only; holds are never deleted. |
| Usage | usage_events | One row per call: model, tokens, billed cost, provider cost (staff only), status, latency. |
| Support and status | support_tickets, ticket_messages, incidents | |
| Admin control | admin_requests, feature_flags, model_configs, audit_logs | Audit rows are hash-chained. |
| Platform | rate_limit_buckets, saved_models, engine_outbox | |

Relationships: an account has many sessions, keys, ledger rows, holds, payments, invoices, tickets and saved models. A payment may have one invoice. A usage event belongs to an account and (optionally) a key. Admin requests point to a target account and a requester.

## Integrations & Third-party Services

| Service | Role | State in production |
|---|---|---|
| Stripe | Card top-ups, signed webhooks, refunds | Built, not switched on (not configured) |
| Payment stub | Test checkout page and state machine | Available for tests |
| OpenRouter | Source of models and the paid inference calls | Catalog snapshot used; inference not configured |
| Resend | Email: verification, reset, receipts, replies, alerts | Built; delivery depends on configuration |
| Exchange-rate snapshot | Display currencies | Stored snapshot in the repo |
| Optional off-box backup targets (ssh, object storage, rclone) | Backup copy | Script present, off by default |

Each external service sits behind a small interface and answers "not configured" when its settings are missing.

## Security & Data Protection

- **Authentication.** Passwords hashed with PBKDF2-SHA256 at the maximum the runtime allows. Sessions use random tokens in HttpOnly, SameSite cookies; only the hash is stored. State-changing requests that use the cookie must come from the same origin.
- **Staff protection.** Staff sessions need MFA (TOTP with replay protection and recovery codes). Credit changes need MFA verified recently. Staff session limits apply.
- **Roles.** Four roles, enforced on the server for every admin route. Sensitive changes need a second person. A break-glass rule for the allow-list of admin emails is off by default and is audited when used.
- **Audit.** Hash-chained rows with before/after, reason and result; a verifier; signed exports; sensitive values scrubbed from audit text.
- **Data handling.** API keys, reset tokens and recovery codes are stored only as hashes. Customer personal data is kept in four tables. Event payloads hold ids, not emails. Logs are redacted. Provider cost is never sent to customers.
- **Web protections.** Enforced CSP with a per-request nonce for scripts, no eval, frame embedding denied, nosniff, referrer policy, HSTS on secure connections. Client-sent CSP headers are stripped.
- **Abuse limits.** Rate limits on sign-up, login (per email and per address), exports, API keys and public routes.
- **Payments.** Webhooks are signature-checked with a time window, and events are idempotent.
- **Scanning.** Dependencies were upgraded in several rounds. The last advisory count in the closeout list was 28 high and 38 moderate, tied to the framework runtime; remaining upgrades wait for owner approval. No automated secret scanner runs in CI; secrets are kept out of the repo by process and review.

## Performance & Scalability

- **Measured.** A script measures how much time Wasl adds around a chat call (health, invalid request, chat, stream) at set concurrency, with a local stub provider. A web-vitals baseline is documented. Both are for comparing runs on one machine, not for sizing production.
- **Design choices.** Money and holds are single conditional statements, so concurrent calls cannot overspend. Indexes cover the common lookups (user and time, request id, audit action). Catalog and exchange rates are stored snapshots, so pages do not wait on a third party.
- **Limits.** One process with a local database file runs on one machine. That suits the current load, not large growth. The code uses standard Workers and SQLite-compatible interfaces, which keeps a later move to a managed edge database possible. Remote database latency has not been measured.

## Quality & Engineering Practices

- **Tests.** 71 Vitest files with 619 test cases (counted statically), plus a shell test for the deploy scripts. Tests run against a real in-memory SQLite with all migrations applied; Stripe and the model provider are stubbed. Areas: sign-in, MFA, approvals, audit chain and export, ledger, holds and gateway, billing and webhooks, rate limits, redaction, security headers, admin roles and routes, accessibility CSS and lint, page titles, 404, data export, alerts.
- **Automated checks.** Lint, type check, tests, build and deploy-script tests, defined in one CI workflow; an accessibility lint set; a pull-request template.
- **Review.** Every change is a pull request with an independent reviewer. Changes touching users, admin, money or data go to three independent judges (security, engineering, product). The gate is CI green plus review; main is changed only by merge.
- **Practices.** Small single-purpose pull requests, one merge at a time after updating the branch from main, tests named after known defects, comments that record known shortcuts, an AI-agent approval gate document, and written deploy and verification steps.
- **Honest limit.** There are no automated browser journey tests yet, and branch protection on main depends on a permission the owner still has to grant.

## Scale of the Work

| Measure | Count |
|---|---|
| Merged pull requests | 76 |
| Commits | 285 |
| Lines in code, style and script files | 28,106 |
| Database migrations | 11 |
| Tables | 23 |
| API route files / endpoints | 65 / 80 |
| Screens | 42 |
| Admin sections | 14 |
| Test files | 71 (plus one deploy-script test) |
| Test cases | 619 |
| Internal engines | 3 |
| Admin AI read tools | 6 |

This is a substantial build. It is a complete product, not a prototype: money handling with holds and an append-only ledger, staff security with MFA and a second approver, a tamper-evident audit trail, an events outbox, a full admin console, bilingual right-to-left UI, and release, rollback and backup tooling. Each piece was reviewed and tested before merge.

## Key Facts at a Glance

| Fact | Value |
|---|---|
| Merged pull requests | 76 |
| Commits | 285 |
| Migrations | 11 |
| Tables | 23 |
| API route files / endpoints | 65 / 80 |
| Screens | 42 |
| Admin sections | 14 |
| Test files | 71 |
| Test cases | 619 |
| Languages | Arabic and English |
| Display currencies | 5 |
| Roles | 4 |
| Switched off in production | paid inference, card payments, admin AI |
| Health endpoint | ok, version matches deploy, CSP enforced |

## Current Status

**Production: live, with the commercial parts switched off.** The site, catalog, accounts, keys, usage, support, status and admin console run in production on the latest main. Billing and paid inference report "not configured", so customers cannot buy credit or make paid model calls yet. This is deliberate until a payment merchant account and resale permission exist. Two small pull requests (accessibility allowances and text contrast) are open with green checks and wait for review; new work is frozen by the owner.

## Roadmap

From the closeout list, grouped as next steps.

**Needs an owner decision first**
- Connect a real payment provider and set real EGP and SAR prices.
- Confirm the right to resell model access, then switch paid inference on.
- Put the site on HTTPS under its own domain; enable branch protection on main.
- Choose an off-box backup destination and run a restore drill; add external alerting and a watchdog.
- Decide when to turn on the admin AI assistant.
- Coupons, win-back offers, VAT invoices, organisation payments, points and shared bundles; a failover model provider.

**To build**
- Admin: payment events and refunds screen, price edit form, latency and error-rate view, notification inbox, command palette and tour, idle-user list, scheduled reports, bulk actions, Finance Viewer and Growth Analyst roles.
- Product: customer dashboard redesign, team accounts, page transitions, type scale and Arabic font pairing, a pass at phone and wide-screen sizes on all pages.
- Shared: one toast component, one date and number formatter, an event catalogue.
- Quality: browser journey tests; remaining dependency advisories after owner approval of runtime upgrades.

## Technical Risks & Debt

- **Single machine, local database.** One failure point; backups sit on the same disk until the off-box copy is configured. Rollback does not undo database changes.
- **Early-release framework.** The Next-on-Vite layer is a beta release; the app runs on the local development runtime of the platform tool, which is not its intended production mode. This should be reviewed when moving to a managed runtime.
- **Dependency advisories.** Some high and moderate advisories remain, tied to runtime packages whose upgrade needs approval.
- **No browser end-to-end tests,** and no staging environment.
- **Unproven paths.** Payments and paid inference are tested only against stubs. Real provider behaviour is not yet seen in production.
- **Legal texts are drafts.** They need review and the company details.
- **Monitoring is basic.** No external alert channel or independent watchdog.
- **Per-email login alert.** The login-failure alert groups by email, so an attacker who spreads tries across many emails is caught only by the per-address rate limit.
