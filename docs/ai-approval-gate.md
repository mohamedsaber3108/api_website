# AI-03: approval gate before any new AI agent

Binding for api before an agent, a chat endpoint or a write tool is added (today: admin AI read tools only, behind `ADMIN_AI_ENABLED`, which stays off; gate items of ADM-AI-02 met in PR 47).

An agent or tool may be turned on only when every line below has an answer in its PR:

| question | where the answer lives |
|---|---|
| Who approved it, and when | the PR: owner or chat-3 ruling, with the date |
| What it may read | a list of tools in `lib/admin-ai/registry.ts`, each with a required permission |
| What it may write | none, unless a human approves each write (approval request, like `admin_requests`) |
| Who may call it | staff role from `ACTION_GUARDS` in `lib/admin-guards.ts` (passed to requireRole), plus an MFA-verified session (all staff, lib/server/auth.ts) and fresh MFA (assertRecentMfa, lib/server/mfa.ts) for any write |
| Limits | per-person rate limit and a daily cap (today 30 per 10 min and 200 per day) |
| Cost | token and cost tracking per call, shown in the admin Usage tab |
| Audit | every call and every refusal writes an audit row with source ai; no e-mail or secret in the row |
| Failure | a provider error returns a clear error, never a guess; no silent fallback to another provider (AI-05 is an owner decision) |
| Off switch | one env name or flag that turns it off at once |
| Tests | injection text stays data, tool errors are audited, refusals are audited |

Not allowed without a new owner decision: sending messages to customers, changing money or roles, or calling a paid provider beyond the approved budget.
