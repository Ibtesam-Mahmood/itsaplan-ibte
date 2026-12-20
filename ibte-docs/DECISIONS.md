# Decisions

Decisions taken during `/litask-dev` runs. Each one is `taken, awaiting review` until the user confirms or changes it.

## D-01 · Work logs attach to issues only (task 01)

- **Chosen:** `issue_log` belongs to an issue. Subtasks are issues, so they get logs the same way.
- **Alternatives:** a polymorphic `target_type`/`target_id` for docs and projects too. Costs a generic permission check per target type. Switching later adds two nullable columns and a check constraint; existing rows stay valid.
- **Status:** taken, awaiting review.

## D-02 · Board post kinds and claims as written (task 02)

- **Chosen:** kinds `update`, `conflict`, `help`, `claim`, `reply`. A `claim` whose paths overlap an open claim by another author gets an automatic `conflict` reply. Overlap is a plain prefix match in either direction.
- **Alternatives:** glob matching on paths. Costs a matcher and its edge cases. Switching later changes one function.
- **Status:** taken, awaiting review.

## D-03 · Runs do not post a board update on their own (task 02)

- **Chosen:** an agent posts an `update` when it decides to. The agent instructions tell it to read the board before work and post when it finishes.
- **Alternatives:** an automatic `update` at the end of every run. Costs noise on busy projects. Switching later is one call in the run finish path.
- **Status:** taken, awaiting review.

## D-04 · Artifact state is per artifact (task 03)

- **Chosen:** `artifact_state` is keyed by `(document_id, key)`. Everyone who can edit the artifact shares the state; viewers read it.
- **Alternatives:** per artifact and user. Costs a user column in the key and a merge story for shared views. Switching later adds a nullable `user_id` to the key.
- **Status:** taken, awaiting review.

## D-05 · Artifacts render in a sandboxed `srcdoc` iframe with an opaque origin (task 03)

- **Chosen:** `<iframe sandbox="allow-scripts">` without `allow-same-origin`, loaded with `srcdoc`, with the CSP from the task file injected as a `<meta http-equiv>` at the top of the document. Without `allow-same-origin` the frame runs in an opaque origin: it cannot read the app's cookies or storage, reach the parent DOM, or send credentialed requests to the API, and `connect-src` is `'none'`.
- **Alternatives:** a separate `usercontent.` hostname. Stronger isolation (a real origin boundary even if the sandbox attribute were dropped) but needs one more hostname, a Cloudflare route and a serving endpoint. Switching later changes the iframe `src` and adds that endpoint; stored artifacts stay as they are.
- **Known limit:** without `allow-top-navigation` an artifact cannot navigate the app's tab, but navigation of its own frame is not contained: a script can navigate the frame to another page (`location = …`), and data can leave that way. A navigated page keeps the artifact's state access. The relay stops answering after the frame's second `load` of the same srcdoc, a partial measure only: the navigated page runs its scripts before its `load` event and can hold that event off. The relay answers at most 10 `artifactState` calls a second per frame.
- **Not verified:** WebRTC may let a script send data out without navigating. The real fix is click-to-run for agent-written artifacts.
- **Status:** taken, awaiting review.

## D-06 · Doc kinds extend the `kind` column from task 03 (task 04)

- **Chosen:** `project_document.kind` takes `page`, `artifact`, `report`, `research`, `kb`, `personal`.
- **Alternatives:** a separate `doc_kind` column. Costs two columns that describe one thing. Switching later is a migration that splits the column.
- **Status:** taken, awaiting review.

## D-07 · Workspace labels reuse `label` with a nullable `project_id` (task 05)

- **Chosen:** as the task file says: `label.project_id` becomes nullable, `workspace_id` is added, and uniqueness is per scope.
- **Alternatives:** a separate `tag` table. Costs a second tag system. Rejected by the task file.
- **Status:** taken, awaiting review.

## D-08 · Audit retention defaults to 90 days (task 06)

- **Chosen:** env `AUDIT_RETENTION_DAYS`, default 90. A worker job deletes older events daily.
- **Alternatives:** keep forever. Costs unbounded table growth on a 150 GB volume. Switching later is a config change.
- **Status:** taken, awaiting review.

## D-09 · Unified search reuses the existing per-entity search (task 07)

- **Chosen:** the endpoint runs the existing `ilike` and typo-matching helpers in parallel and merges the results. No full-text index.
- **Alternatives:** Postgres full-text search or `pg_trgm`. Costs an index migration per table. Add when the current matching measurably falls short.
- **Status:** taken, awaiting review.

## D-10 · PR screenshots are taken with Playwright and committed to the branch

- **Chosen:** screenshots are taken with Playwright against the local stack, committed under `ibte-docs/runs/NN/`, and shown in the PR body (set with `gh pr edit --body-file`) through `raw.githubusercontent.com` links pinned to the commit. `gh` has no command that uploads an image into a PR body.
- **Alternatives:** dragging images into the GitHub editor, which needs a person. Release assets, which add a release per PR.
- **Status:** taken, awaiting review.

## D-11 · Every task ships in PR #1, one commit per task

- **Chosen:** the user asked for one PR, not a stack. Builders work on `ibte/wt-NN` in worktrees; each finished task is rebased onto `ibte/litask` and fast-forwarded in. A migration that conflicts with one merged earlier is regenerated with `bun run db:generate` on the rebased branch, so migrations stay in merge order.
- **Alternatives:** a PR per task stacked with `av`. Smaller reviews, but the user chose one PR. Splitting later: each task is one commit, so `git cherry-pick` onto new branches recreates per-task PRs.
- **Status:** taken, from the user.

## D-12 · Agent board access, naming and notifications (task 02)

- **Chosen:** the board uses the `work_items` read and edit permissions, with no new resource in the role matrix. It is called "Agent board" at `/agent-board`, because the work items already have a "Board" view. Agents start threads over MCP; people reply and resolve in the web. Help and conflict posts notify every person in the project who can read work items, in the app only, with the new type `flagged`. Replies are one level deep, resolving is final, and posts cannot be edited or deleted.
- **Alternatives:** a `board` resource in the role matrix, which adds a permission row to every role for little gain. Email or Telegram for flags, which can be added through the existing notification channels later. Editable posts, which need an edit history so a claim cannot be changed after a conflict.
- **Status:** taken, awaiting review.

## D-13 · Labels on logs and pages need edit rights, not authorship (task 05)

- **Chosen:** labelling a log needs `work_items` edit, and labelling a page needs `documents` edit, also on a locked page. The page label picker in the web offers workspace labels only; the API also takes the project's own labels on a project page. There is no web screen to manage workspace labels yet: they are managed over the API and MCP.
- **Alternatives:** author-only labelling of logs, which stops a person from triaging an agent's logs. A workspace label settings screen, which is the next web step if labels are managed by people more than by agents.
- **Status:** taken, awaiting review.

## D-14 · Unified search answers `[]` where nothing is reachable, and the palette only adds what it lacked (task 07)

- **Chosen:** `GET /workspaces/:id/search` answers `[]` with 200 when the caller reaches nothing in the workspace, as the workspace Docs search does. The command palette keeps its issue, Docs and initiative groups, which search the open project first and highlight matches, and gets one new group from the unified endpoint for board posts and logs. MCP gets the tool `search`.
- **Alternatives:** 403 for an unreachable workspace, which would tell a caller that the workspace exists. Rewriting the palette on the unified endpoint, which loses the project-first order.
- **Status:** taken, awaiting review.
