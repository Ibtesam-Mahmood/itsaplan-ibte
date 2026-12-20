# 06 · Audit log

**Need:** GOAL.md #13 (Should). An audit trail of what agents and people change.

## What exists
- No audit table in the open-source code. Upstream sells an audit log in Pro, which is a separate commercial build. Writing an audit log in this fork is our own code under AGPL.
- `issue_activity` records issue changes. `agent_run_trace` records what an agent did inside a run.

## What to build
- **Table `audit_event`:** `id`, `workspace_id`, `actor_user_id`, `actor_is_agent`, `action` (e.g. `document.update`), `target_type`, `target_id`, `via` (`web` | `api` | `mcp`), `ip`, `created_at`, and a small `diff jsonb`.
- **Writes:** one hook in the API request pipeline for successful mutations, not a call in every module. Read the existing Elysia plugin structure in `apps/api/src/app.ts` first.
- **Retention:** a worker job deletes events older than N days. Add an env var with a default, following the compose and Helm rule.
- **API and web:** a workspace admin page with filters by actor, agent-only, target and date.

## Done when
- Every mutation made by an agent over MCP shows up in the audit page with its actor and target.
