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

## P0: infrastructure, first

| # | Task | Priority | Size | Status |
|---|---|---|---|---|
| 00 | [Backups: Oracle → Proxmox, and Proxmox's own backups](00-backups.md) | P0 | 🟡 1–2 days | todo |

Task 00 needs access to Oracle, Proxmox and Tailscale, so it is done in an ops session, not by `/litask-dev` (which never deploys). It must be `done` before real data goes into the deployed instance. It does not block the code tasks below.

## Gaps, in build order

Status is the source of truth for `/litask-dev`: `todo`, `doing`, `review` or `done`.

| # | Task | GOAL.md need | Size | Depends on | Status |
|---|---|---|---|---|---|
| 01 | [Typed agent work logs](01-agent-work-logs.md) | 5 Must | 🟡 days | — | review |
| 02 | [Agent board](02-agent-board.md) | 7 Must | 🟠 1–2 weeks | 01 | review |
| 03 | [HTML+JS artifacts with saved state](03-artifacts.md) | 3 Must | 🟠 2–3 weeks | — | review |
| 04 | [Doc kinds and properties](04-doc-kinds-properties.md) | 8, 9 Should | 🟡 days | 03 | review |
| 05 | [Tags across entities](05-cross-entity-tags.md) | 11 Should | 🟡 days | 01, 03 | review |
| 06 | [Audit log](06-audit-log.md) | 13 Should | 🟡 days | — | review |
| 07 | [Unified search](07-unified-search.md) | 13 Should | 🟡 days | 01, 02, 03 | review |
| 08 | [MCP coverage for the new features](08-mcp-coverage.md) | 1 Must | 🟢 hours | 01–07 | review |

01 goes first: it is the smallest Must and 02 links to it. 01, 03 and 06 have no dependencies and can be built at the same time. Every task ships in PR #1 (`ibte/litask`), one commit per task.
