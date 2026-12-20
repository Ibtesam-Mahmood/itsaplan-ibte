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

## As built
- `action` is the MCP tool name for a tool call (`update_issue`), otherwise `<route segment>.<verb>` read from the route (`issues.update`, `issues.archive`, `teams.create`). Target types are the plural route segments.
- Writes come from the api's request tracker (`apps/api/src/modules/audit/track.ts`), set once in `app.ts`. The workspace is read from the route's `:workspaceId`/`:teamId`, else the project a guard resolved, else the answer's `workspaceId`, else the agent's team. A write with none is not recorded.
- Not recorded: sign-in, `POST /mcp` itself (its tool calls are), a page visit, the reject of an invite, and a runner's claim, heartbeat, events and trace posts. An invite's token is never stored as the target id. The event is written after the response, not awaited by it.
- `via`: `mcp` for a call through `POST /mcp`, `api` for an API key (internal agent runs included), `web` otherwise. `diff` is `{ fields: [...] }`, the names of the body fields only.
- The page is **Settings → Audit log** of a workspace (owner and admins); it replaces the Pro preview entry. Non-English locales reuse the translated preview strings and keep the rest in English.
