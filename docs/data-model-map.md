# SC-17: shared data model map for api (Wasl AI)

Maps every table in `db/schema.ts` to the shared ecosystem concept it stands for, so a shared service (order 019 sections 10 and 11) can join without a second copy of the same data. No table here duplicates another one. Written 2026-11-30 from `db/schema.ts` on main.

| table | what it holds | shared concept | note |
|---|---|---|---|
| `accounts` | Users: customers and staff (role, status, e-mail, preferences, terms version) | person / account | one row per person; staff roles support, admin, super_admin |
| `sessions` | Signed-in sessions (cookie wasl_session), MFA verified time | session |  |
| `mfa_credentials, mfa_recovery_codes` | Staff MFA secret (sealed) and recovery codes | security credential | never leaves the server |
| `auth_tokens` | E-mail verify and password reset tokens | security token |  |
| `api_keys` | Customer API keys (hash and prefix only) | API credential | api-specific |
| `usage_events` | One row per API call: model, tokens, billed cost, provider cost, status | usage event | provider cost is staff-only (PR 61, 65) |
| `credit_ledger, credit_holds` | Prepaid balance (micro-USD) and holds for running calls | wallet ledger | order 019 section 10 wallet; money stays separate from points |
| `payments, payment_webhook_events, invoices` | Top-up payments, provider webhook events, invoices | payment record | provider stubbed; PAYMENTS stays off |
| `price_points` | Credit packages per currency | package and price | order 019 central packages: api-local today |
| `support_tickets, ticket_messages` | Support tickets | support ticket |  |
| `audit_logs` | Hash-chained audit trail | audit event | one chain per site |
| `admin_requests` | Second-approver requests (credit, role, flag) | approval request |  |
| `feature_flags` | Admin feature switches | feature flag |  |
| `model_configs, saved_models` | Model settings and customer favourites | catalog setting | api-specific |
| `rate_limit_buckets` | Rate-limit counters | infrastructure |  |
| `incidents` | Public status incidents | incident |  |
| `engine_outbox` | Durable engine events (mail, security alerts) | event outbox |  |

Rules:
1. A shared service (wallet, points, packages, identity) reads or replaces one of these concepts; it never adds a parallel table in api.
2. Points and rewards are not in api (order 019 O19-10d: default taken, owner may change). If added, they get their own table, never mixed with `credit_ledger`.
3. Personal data lives in `accounts`, `sessions`, `support_tickets` and `ticket_messages` only. Payloads in `engine_outbox` and `audit_logs` meta carry ids, not e-mails (audit meta scrubbed, PR 47 and PR 64).
