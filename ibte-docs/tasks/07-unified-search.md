# 07 · Unified search

**Need:** GOAL.md #13 (Should). One search across everything, for people and agents.

## What exists
- Search per entity with typo matching: `/issues/search`, `/workspaces/:id/documents/search`, `/initiatives/search` and `/projects/search`, sharing helpers in `apps/api/src/shared/search`.
- Check first whether the web command palette already calls these together. If it does, this task shrinks to the MCP tool.

## What to build
- `GET /workspaces/:id/search?q=` calls the existing search functions in parallel and returns one ranked list with a `type` on each hit. It covers issues, docs (artifacts included after task 03), initiatives, board posts (task 02) and logs (task 01).
- MCP tool `search`, so an agent finds context before it starts work.
- Web: the command palette uses the unified endpoint.
- Use Postgres full-text search or `pg_trgm` only if the current `ilike` and typo matching measurably fall short.

## Done when
- One query returns matching issues, docs and board posts, and an agent can run the same query over MCP.
