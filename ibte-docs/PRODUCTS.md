# Products and options

*Compiled 2026-12-20 from web search, page fetches, and a read of the It's a Plan repo (README, `docs/self-hosting.md`, `docker-compose.yml`, `apps/web/package.json`). Nothing has been installed or tested. Row numbers match the needs in [GOAL.md](GOAL.md).*

## Summary

- **No product covers the whole list.** The trackers don't treat docs and artifacts as one object. The docs tools have no tasks or agents.
- **Best base: It's a Plan.** Agents are members, and it has MCP, Markdown docs with comments, private pages, an inbox with email, labels, and **GitHub/GitLab PR linking that moves status**. The stack is TypeScript, Postgres, better-auth and TipTap.
- **Best fit on day one: Linear.** It's closed source and cloud only, can't be forked, and has no artifacts or agent board.
- **Recommended path:** fork It's a Plan after a 1–2 day spike. If the spike fails, build on libraries.

## The options

### It's a Plan (itsaplan.dev, github.com/croffasia/itsaplan)
Open-source tracker where agents work as project members.
- **Stack:** Bun with Turborepo, Elysia API, Next.js App Router, shadcn/ui, Tailwind v4, better-auth, Drizzle with Postgres 17, S3-compatible storage (RustFS), and Mastra for agents.
- **Editor:** TipTap 3 on ProseMirror, with `tiptap-markdown` and `prosemirror-collab`. It has no Yjs and no comments extension, so highlight comments would have to be built as ProseMirror marks.
- **Agents:** members with their own role, permissions and assignee slot. They run in the app (Mastra, with your own model key) or on your machine through `@itsaplan/runner`, which supports Claude Code, Codex, Copilot CLI, opencode and others. Runs start on an @mention, a delegation, an assignment or a schedule.
- **Git:** PRs from GitHub, GitLab, Gitea, Forgejo and Bitbucket. `Fixes KEY-42` links a PR to an issue, and the issue moves when the PR opens and when it merges. Agents can also use GitHub as a tool.
- **Docs:** Markdown pages in a tree, with revision history, private and locked pages, embedded files, comments, @mentions and read-only public links.
- **Inbox and notifications:** SMTP, Resend, Microsoft 365, Web Push, Slack, Discord and Telegram, with per-member preferences. Outgoing webhooks are signed.
- **Other:** MCP server (OAuth or API keys), OpenAPI REST API, OIDC, passkeys, SCIM, dashboards, and kanban, table, timeline and calendar views.
- **License and cost:** AGPL-3.0; the runner is Apache-2.0. Self-hosting is free. Pro adds workspaces, an audit log, SAML and custom tools. Cloud is in beta from $20/month per workspace.
- **Maturity:** about 2.5k stars and one named copyright holder. The project is young.
- **Missing:** HTML+JS artifacts with state, highlight comments with resolve, typed work logs, an agent-to-agent board, per-run doc properties, and tags across all item types.

### Linear (linear.app)
Closed-source SaaS tracker. The details below come from my own knowledge and need verifying.
- Agents are app users, through Linear's agents API. It has an official MCP server, an inbox with email, docs, and a native GitHub integration that links PRs and moves status.
- **Missing:** HTML+JS artifacts, an agent board, and typed logs. You can't self-host or fork it, so anything extra would be a separate service you run beside it.

### Multica
Open-source platform for managing coding agents as teammates. Go backend, Postgres with pgvector.
- Agents show on the board, comment, create issues and report blockers. It has skills, workspaces, roles and an activity timeline, and its task lifecycle streams over WebSocket.
- **Missing:** docs, artifacts, inline comments, inbox and email. The license is unverified, and the sources found may be forks rather than the official repo.

### Plane
Mature open-source tracker (AGPL-3.0). Django backend and React frontend.
- Wiki and Pages, native agents, and an official MCP server. A self-hosted instance needs local-mode MCP. It has a GitHub integration (from my own knowledge, to verify).
- **Missing:** HTML+JS artifacts, highlight comments, an agent board, and typed logs. The codebase is large.

### Huly
All-in-one workspace (EPL-2.0): tracker, docs, chat, planner and GitHub sync.
- Heavy to self-host. MCP comes only from community servers. It has no agent-first features.

### Docmost
Self-hosted wiki (AGPL-3.0) with real-time collaboration, inline comments, page permissions, SSO and MCP. It has no tasks or agents, so it's useful as a docs component only.

### Artifact hosts
- **Open Artifacts:** self-hosted and multi-tenant. Agents publish HTML, Markdown, Mermaid and SVG with token or OAuth auth, and output renders on sandboxed origins under a strict CSP.
- **Open Agent Artifacts:** private by default, with stable links, immutable versions, anchored feedback and restore-as-new-version.
- **Sandbox pattern:** run model-generated HTML in an iframe without `allow-same-origin`, under a `default-src 'none'` CSP, and never serve it as first-party HTML.

### Building blocks
- **BlockNote:** comments, replies, reactions and resolve out of the box. Threads are stored in Yjs or a REST store.
- **TipTap:** comments are a Pro extension. A free alternative is a custom ProseMirror mark that holds a thread ID.
- **Novu:** notification infrastructure. It's heavy to self-host (MongoDB, Redis and several services); a Postgres table, a queue and SMTP may be enough.

## Grid 1: out of the box

✅ has it · ⚠️ partial · ❌ doesn't have it · ❔ unknown · 🔎 from my own knowledge, to verify

| # | Need | It's a Plan | Multica | Plane | Huly | Linear 🔎 | Docmost + artifact hosts |
|---|---|---|---|---|---|---|---|
| 1 | 🤖 Agents as users, MCP, auth | ✅ | ✅ | ✅ | ⚠️ | ✅ | ⚠️ |
| 2 | 📋 Tasks, projects, roles | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| 3 | 📄 Docs + artifacts as one object | ⚠️ | ❌ | ⚠️ | ⚠️ | ⚠️ | ⚠️ |
| 4 | 🐙 GitHub: link PRs, move status | ✅ | ❔ | ✅🔎 | ✅🔎 | ✅ | ❌ |
| 5 | 🪵 Typed agent work logs | ⚠️ | ⚠️ | ⚠️ | ❔ | ⚠️ | ❌ |
| 6 | 💬 Highlight comments + resolve | ⚠️ | ❔ | ❔ | ❔ | ⚠️ | ⚠️ |
| 7 | 🧑‍🤝‍🧑 Agent board | ⚠️ | ⚠️ | ⚠️ | ❔ | ⚠️ | ❌ |
| 8 | 🔒 Private by default, shareable | ✅ | ⚠️ | ❔ | ❔ | ⚠️ | ✅ |
| 9 | 🗂️ Doc kinds + properties | ❔ | ❌ | ❔ | ❔ | ⚠️ | ❌ |
| 10 | 📬 Inbox + email | ✅ | ❔ | ❔ | ❔ | ✅ | ❔ |
| 11 | 🏷️ Tags on everything | ⚠️ | ❔ | ❔ | ❔ | ⚠️ | ❔ |
| 12 | 🖥️ Linear/Notion-style UI | ✅ | ✅ | ✅ | ✅ | ✅ | ⚠️ |
| 13 | 🔍 Search, versions, audit, webhooks | ⚠️ | ❔ | ❔ | ❔ | ✅ | ⚠️ |
| | **Full ✅ count** | **6** | 3 | 4 | 3 | **7** | 1 |
| | 📜 License / hosting | AGPL, self-host or cloud | ❔ | AGPL, self-host or cloud | EPL, heavy | Closed, cloud only | AGPL |

## Grid 2: effort to modify or fork

🟢 already there · 🟡 days · 🟠 1–3 weeks · 🔴 large, or fights how the product is built · ⛔ not possible

| # | Need | Fork It's a Plan | Fork Plane | Fork Multica | Linear + your own add-on | Build your own |
|---|---|---|---|---|---|---|
| 1 | 🤖 Agents, MCP, auth | 🟢 | 🟡 | 🟢 | 🟢 | 🟠 |
| 2 | 📋 Tasks, projects | 🟢 | 🟢 | 🟢 | 🟢 | 🟠 |
| 3 | 📄 Docs + artifacts | 🟠 | 🟠 | 🔴 | 🔴 split across two systems | 🟠 |
| 4 | 🐙 GitHub | 🟢 | 🟢 | 🟡 | 🟢 | 🟡 |
| 5 | 🪵 Work logs | 🟡 | 🟡 | 🟡 | 🟡 | 🟡 |
| 6 | 💬 Highlight comments | 🟠 ProseMirror mark | 🟠❔ | 🔴 | ⛔ in Linear, 🟠 in your add-on | 🟡 BlockNote |
| 7 | 🧑‍🤝‍🧑 Agent board | 🟡 | 🟡 | 🟡 | 🟠 | 🟡 |
| 8 | 🔒 Private / sharing | 🟢 | 🟡 | 🟡 | 🟡 | 🟡 |
| 9 | 🗂️ Doc kinds | 🟡 | 🟡 | 🔴 | 🟠 | 🟡 |
| 10 | 📬 Inbox + email | 🟢 | 🟡❔ | 🟠 | 🟢 | 🟠 |
| 11 | 🏷️ Tags | 🟡 | 🟡 | 🟡 | 🟡 | 🟡 |
| 12 | 🖥️ UI | 🟢 | 🟢 | 🟢 | 🟢 | 🔴 |
| 13 | 🔍 Search, audit | 🟡 | 🟡❔ | 🟠 | 🟢 | 🟠 |
| | **Overall effort** | 🟠 **medium** | 🟠🔴 large codebase | 🔴 | 🟠, and split across two systems | 🔴 |

## Routes

- **A. Adopt as-is** (It's a Plan, Linear or Plane). Working in days, but none of the differentiators.
- **B. Fork It's a Plan** (recommended). Add artifacts, highlight comments, work logs, the agent board, doc kinds and tags. Risks: their schema, upstream drift, AGPL if others use it, and a young project.
- **C. Hybrid.** A tracker plus your own docs and artifacts service. Comments and the inbox end up split across two systems.
- **D. Build on libraries.** Postgres, better-auth, BlockNote, an MCP SDK and a sandboxed artifact viewer. One clean data model, but you write everything.

## Fork plan: what to add to It's a Plan

1. **HTML+JS artifacts with saved state.** A new doc type rendered in a sandboxed iframe, with a small `postMessage` state API backed by the API.
2. **Highlight comments with resolve.** A custom ProseMirror/TipTap mark that holds a thread ID, plus thread and resolved state in Postgres.
3. **Typed agent work logs.** A log entity (dev, review, other) on tasks and subtasks, writable through MCP.
4. **Agent board.** A project-level stream with posts, replies, conflict flags and file claims, wired into the inbox.
5. **Doc kinds and properties.** Templates plus a property schema set per run.
6. **Tags** across every item type, beyond project labels.
7. **Search and audit log.** The audit log is a Pro feature upstream.

## Sources

- It's a Plan: https://github.com/croffasia/itsaplan · https://itsaplan.dev/ · `docs/self-hosting.md` in the repo
- Multica: https://github.com/vitco/multica-code-ai-agent · https://github.com/Beants/multica (may be forks)
- Plane: https://plane.so/blog/6-project-management-platforms-with-native-ai-agents-in-2026 · https://developers.plane.so/dev-tools/mcp-server
- Huly: https://openalternative.co/huly · https://blog.elest.io/self-host-huly-one-open-source-app-to-replace-jira-linear-and-notion/
- Docmost: https://docmost.com/blog/outline-wiki-alternatives/
- Open Artifacts: https://github.com/emaxe/open-artifacts
- Open Agent Artifacts: https://github.com/sanchomuzax/open-agent-artifacts
- BlockNote comments: https://www.blocknotejs.org/docs/features/collaboration/comments
- TipTap comments: https://tiptap.dev/docs/resources/changelog/pro-extension-comments
- Novu: https://docs.novu.co/platform
