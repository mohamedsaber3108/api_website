# api website (Wasl AI) verify commands

Paste one block at a time. No secret values appear here. `<user>`, `<host>` are the server login and the public host. The owner must fill them in. The public host is not recorded anywhere. Do not use `api.usamif.com`: it is the Career API.

## 1. On a laptop: what is in GitHub

```bash
git clone https://github.com/mohamedsaber3108/api_website.git api_check
git -C api_check fetch --all --prune
git -C api_check rev-parse origin/main
```

You should see: `2377bb9ccb3c917adf376cb9a63c3a5a0746b9ac` (PR 75, docs only). The last code merge is `93745a08820c90271365c32d5f496ae4a90f8b47`. Check with `git -C api_check diff --stat 93745a0 origin/main`: only `docs/closeout/` files.

```bash
git -C api_check branch -r --no-merged origin/main
```

You should see 13 branches: `origin/api/docs-perf-baseline`, `docs-shared-standards`, `feat-account-data-export`, `feat-model-badges`, `feat-palette-contrast`, `feat-route-titles`, `feat-security-alert-rules`, `fix-ssr-route-404`, `fix-usage-margin-unpriced`, `fix-usage-summary-provider-cost`, `sec-csp-enforce`, `test-a11y-lint`, `test-admin-scenarios` (all under `origin/api/`).

If the count changed, someone merged or pushed after 2026-12-05. Compare with `docs/closeout/CHECKLIST.md`.

## 2. On the server: what is deployed

```bash
ssh <user>@<host> "cat /opt/wasl/current/REVISION"
```

You should see: `93745a08820c90271365c32d5f496ae4a90f8b47` (the last code merge; main is one docs-only commit ahead).

```bash
ssh <user>@<host> "sudo systemctl is-active wasl"
```

You should see: `active`.

```bash
ssh <user>@<host> "curl -fsS http://127.0.0.1:8787/api/v1/health"
```

You should see: `"status":"ok"`, `"database":"available"`, `"version":"93745a08820c"`. Inference, billing and email show `not_configured` by design.

Compare with the last code merge `93745a0`: if REVISION differs, live is behind or ahead. Send both to chat-3.

## 3. Public checks (replace `<host>` and the scheme)

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://<host>/api/v1/health
```

You should see: `200`. (Use `http://` if the site has no HTTPS yet.)

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://<host>/
```

You should see: `200`.

```bash
curl -s -o /dev/null -w "%{http_code}\n" "https://<host>/privacy?v=2026-10-01"
```

You should see: `200`.

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://<host>/admin/usage
```

You should see: `200` for the page shell, or a redirect or login screen. Admin data needs a signed-in super admin.

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://<host>/api/account/usage
```

You should see: `401` when not signed in.

Browser check for the PR 61 fix (not curl): sign in as a customer, open `https://<host>/api/account/usage`, press Ctrl+F and search `providerCost`. It must NOT be found. `requests` and `costMicroUsd` still show.

Not checked by anyone yet: every row above. The Verified live column in `CHECKLIST.md` stays ❓ until you send the answers.

## 4. Build and test (laptop or build machine)

From the repo root. The CI file is `.github/workflows/`. Scripts come from `package.json`. The repo's `packageManager` field names the pnpm version.

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

You should see: no errors. `pnpm test` runs `vitest run` (about 600 tests per the matrix). Not run by this closeout.

## 5. Redeploy (live to main)

Live equals the last code on main (`93745a0`; main's newest commit `2377bb9` is docs only), so there is nothing to redeploy today. The newest sheet is `/home/ec2-user/projects/usam-ops-status/outputs/api/DEPLOY_NOW_93745a0.md`. It covers `bfb2530` to `93745a0`, which the owner reports as done. It does not cover PRs 62 to 74. If any of them merge, a new sheet is needed. The sheet's "Live now" line is stale: live is `93745a0` and `bfb2530` is only the undo target.

If you must re-run the same release, the steps are:

1. Backup first:

```bash
ssh <user>@<host> "sudo /etc/cron.daily/wasl-backup && ls -t /var/backups/wasl | head -3"
```

You should see: a backup file dated today.

2. Build the release file on your PC:

```bash
git clone https://github.com/mohamedsaber3108/api_website.git api_deploy_93745a0
git -C api_deploy_93745a0 checkout --detach 93745a08820c90271365c32d5f496ae4a90f8b47
git -C api_deploy_93745a0 archive --format=tar.gz -o wasl-93745a0.tar.gz 93745a08820c90271365c32d5f496ae4a90f8b47
```

3. Copy and release:

```bash
ssh <user>@<host> "mkdir -p /tmp/wasl-deploy/src-93745a0"
scp wasl-93745a0.tar.gz <user>@<host>:/tmp/wasl-deploy/release-93745a0.tar.gz
ssh <user>@<host> "cd /tmp/wasl-deploy && tar -xzf release-93745a0.tar.gz -C src-93745a0 deploy && sudo bash src-93745a0/deploy/release.sh /tmp/wasl-deploy/release-93745a0.tar.gz 93745a08820c90271365c32d5f496ae4a90f8b47"
```

You should see: release.sh ends with the health check passing. On a failed health check it restores the previous link by itself.

4. Undo (only if a step failed):

```bash
ssh <user>@<host> "sudo bash /opt/wasl/current/deploy/release.sh --rollback && cat /opt/wasl/current/REVISION && curl -fsS http://127.0.0.1:8787/api/v1/health"
```

You should see: the previous revision and `"status":"ok"`. The previous release is `bfb2530e9aa7adaa21008ac58b89166aaa992999`. It brings the provider-cost leak back, so tell chat-3 the same hour.

Env names: no new names. Keep `ADMIN_AI_ENABLED` unset. Payments stay as they are (`PAYMENT_PROVIDER` unchanged). No migration, no runtime bump.
