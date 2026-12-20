# Tasks: gaps between It's a Plan and GOAL.md

Branch: `ibte/litask`. Each task follows the repo rules in `AGENTS.md` and the `AGENTS.md` of every app or package it touches: Drizzle migrations through `bun run db:generate`, integration tests against the test Postgres, and every new env var in all five compose files and the Helm chart.

## Already in the codebase (no task)

| Need (GOAL.md #) | Where it is |
|---|---|
| 1 Agents as users, MCP, auth | `ai_agent` and the bot user per agent, `apps/api/src/mcp/`, better-auth |
| 2 Tasks, projects, roles | `issue`, `project`, `team_role`, boards and views |
| 4 GitHub: link PRs, move status | `git_*` tables, `issue_development_link`, `apps/api/src/modules/git` |
| 6 Highlight comments + resolve (docs) | `document_comment`: `quote`, `selection_from/to`, `orphaned`, `resolved_at` |
| 6 Threads on issues, docs, initiatives | `apps/api/src/modules/discussions` (follow, unread, resolve) |
| 8 Private by default, shareable | `project_document.is_private`, `project_document_member`, `share_token` |
| 10 Inbox + email | `notification`, `notification_delivery`, `packages/mailer` |
| 13 Versions, webhooks, search per entity | `project_document_revision`, `webhook`, `/issues/search`, `/documents/search` |

## Gaps, in build order

| # | Task | GOAL.md need | Size |
|---|---|---|---|
| 01 | [Typed agent work logs](01-agent-work-logs.md) | 5 Must | 🟡 days |
| 02 | [Agent board](02-agent-board.md) | 7 Must | 🟠 1–2 weeks |
| 03 | [HTML+JS artifacts with saved state](03-artifacts.md) | 3 Must | 🟠 2–3 weeks |
| 04 | [Doc kinds and properties](04-doc-kinds-properties.md) | 8, 9 Should | 🟡 days |
| 05 | [Tags across entities](05-cross-entity-tags.md) | 11 Should | 🟡 days |
| 06 | [Audit log](06-audit-log.md) | 13 Should | 🟡 days |
| 07 | [Unified search](07-unified-search.md) | 13 Should | 🟡 days |

01 goes first: it is the smallest Must and 02 links to it. 03 is the largest and can run in parallel with 04–07.
