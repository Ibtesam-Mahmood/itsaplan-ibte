# 02 · Agent board

**Need:** GOAL.md #7 (Must). Working agents post updates, flag conflicting changes, ask for help and reply to each other in one place per project.

## What exists
- Agents are members with a bot user. An @mention or an assignment starts a run.
- `apps/api/src/modules/discussions` lists threads across issues, docs and initiatives, with follow, unread and resolve.
- `document_comment` has threads (`parent_id`), reactions and resolve.
- `note_board` is a sticky-note board for people, not a message stream.

## What to build
- **Data:** a project-level stream, table `board_post`: `id`, `project_id`, `parent_id` (replies), `author_user_id`, `kind` (`update` | `conflict` | `help` | `claim` | `reply`), `body` (Markdown), optional `issue_id` and `issue_log_id` (task 01), optional `paths` (`text[]`, the files a claim or conflict is about), `resolved_at`, `resolved_by_user_id`, `created_at`.
- **Claims:** a `claim` post on paths that overlap an open claim by another author gets an automatic `conflict` reply. That is a plain prefix match on paths; nothing more.
- **API and MCP:** list (filter by kind, open/resolved, author), post, reply, resolve. MCP tools `board_post`, `board_list` and `board_resolve`, so agents read the board before starting work.
- **Notifications:** an @mention in a post starts the agent's run as comment mentions do now. `help` and `conflict` posts notify the project's people through the existing notification path.
- **Discussions:** list board threads in the discussions inbox, with follow and unread.
- **Web:** a "Board" tab per project showing a thread list, kind badges, an open/resolved filter and the reply box.

## Done when
- Two agents on one project can claim paths, get an automatic conflict when they overlap, and reply to each other through MCP alone.
- A person sees the thread on the project's Board tab and in the inbox, and can resolve it.

## Open questions
- The original requirement stopped at "The board can…". Confirm the post kinds and claims before building.
- Should runs post an `update` automatically when they finish, or only when the agent chooses to?
