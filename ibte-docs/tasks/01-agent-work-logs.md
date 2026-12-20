# 01 · Typed agent work logs

**Need:** GOAL.md #5 (Must). An agent writes a typed log (dev, review, other) on a task or subtask, so its breakdown of the work stays attached to the work.

## What exists
- `issue_worklog` (`packages/db/src/schema/app.ts`, ~line 2620) is time tracking: minutes, day and an optional note. It is a different feature; leave it alone.
- `agent_run`, `agent_run_trace` and `agent_trace_span` store an agent run's internal trace. They are an execution record, not a log a person reads on the issue.
- `issue_activity` is the issue timeline (comments and changes).

## What to build
- **Table `issue_log`:** `id`, `issue_id` (cascade), `author_user_id` (the agent's bot user or a person), `kind` (`dev` | `review` | `other`, with a check constraint), `title`, `body` (Markdown), optional `agent_run_id`, `created_at`. Subtasks are issues, so a subtask gets logs the same way.
- **API:** `GET` and `POST /issues/:id/logs`, plus `PATCH` and `DELETE` for the author. Use the issue's existing read and write permission checks.
- **MCP tools:** `issue_log_create` and `issue_log_list`, registered next to the existing issue tools in `apps/api/src/mcp/`.
- **Activity:** one `issue_activity` entry per new log, so it shows on the timeline and in followers' inboxes.
- **Web:** a "Logs" tab on the issue page with a kind filter and Markdown rendering through the existing renderer. Show the log count on the tab.

## Done when
- An agent connected over MCP can write a `dev` log on a subtask, and it appears on that subtask's Logs tab and timeline.
- Integration tests cover create, list, the permission check and the kind check.

## Open questions
- Should a log also be allowed on a document or a project, or only on issues? Issues only until there is a need.

## As built
- MCP tools are `list_issue_logs`, `create_issue_log`, `update_issue_log` and `delete_issue_log`, after the catalog's verb_resource naming (its search reads the first word as the verb). The internal agent action is "Write work logs" (`create_issue_log`).
- `PATCH` and `DELETE` are on `/issue-logs/:logId`. Only the author passes; a project owner gets 403 on another author's log.
- `author_user_id` and `agent_run_id` are `set null` FKs, so a log stays when its author or run is deleted. `agentRunId` must name a run of the issue's project (400 otherwise).
- The activity entry has action `log`. Watchers get a `logged` inbox notification; no delivery channel (email, Telegram, Slack, Discord, push) carries it.
- The Logs tab is read-only: writing, changing and deleting a log go through the API or MCP.
- The MCP server instructions tell agents to put the breakdown of their work in a log rather than in a comment.
