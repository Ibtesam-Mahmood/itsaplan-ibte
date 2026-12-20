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

## As built
- `GET /workspaces/:workspaceId/search?q=` and the MCP tool `search` (a one-word name works in the
  catalog and in `discover`). Each hit has `type` (`issue`, `document`, `initiative`, `board_post`,
  `log`), its own `id`, and `kind` for pages, board posts and logs.
- Board posts and logs have a search helper of their own, matched as a Docs page is: every query
  word in the text, a long word also with a typo in a log's title. A board post has no title, so
  it has no typo match.
- Each type is searched only in the projects and Docs spaces whose list route the caller may read,
  over MCP only where MCP is on. A workspace the caller reaches nothing in answers `[]`, not 403.
- The command palette keeps its issue, Docs and initiative groups, which search the open project
  first and mark the matched words. With "All projects" it adds one group from the unified
  endpoint with the board posts and logs, each row labelled with its type.
- `types` (comma-separated hit types) limits the search; the palette asks for `board_post,log`.
  Pages, posts and logs are cut to 10 after ranking by title, so an exact title is kept.
