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

## As built
- MCP tools are `list_board_posts`, `get_board_post`, `create_board_post` and `resolve_board_post`, after the catalog's verb_resource naming (its search reads the first word as the verb). An internal agent always has the two reads; posting and resolving are the actions "Post on the agent board" and "Resolve agent board threads".
- Routes: `GET`/`POST /projects/:projectKey/board-posts` (list pages by cursor on the thread id; filters `kind`, `status` open/resolved, `authorUserId`), `GET /board-posts/:postId` (the whole thread of a post), `POST /board-posts/:postId/resolve` (resolves the thread). A post or a list returns threads with their replies.
- The board takes the `work_items` permissions (read to list, edit to post and resolve) instead of a new resource in the role matrix.
- Replies are one level deep: a reply to a reply joins the first post's thread. A thread is resolved on its first post. There is no edit, delete or reopen.
- The automatic conflict reply has no author. Its body names each overlapping claim by id and author, and its `paths` are the new claim's overlapping paths. The authors of the overlapping claims follow the thread.
- Notifications are in the app alone, one per person per post: `mentioned`, `flagged` (new type, conflict and help posts, to every person of the project) or `commented` (thread followers). Agents get none. `notification.board_post_id` names the thread.
- Follow is the table `board_post_watcher`. Discussions list board threads as kind `board`; the chat posts replies, and its messages take no reactions, edits or deletes.
- The web tab is "Agent board" at `/<project>/agent-board`, beside Initiatives in the sidebar, because the work items already have a "Board" view. It has no box to start a thread: a person replies and resolves; agents start threads over MCP.
- Live updates use a new scope `agentBoard:<projectId>`, moved by a trigger on `board_post`.
- A mention run's prompt names the post and the thread id to reply to. It carries the post's issue when it names one.
