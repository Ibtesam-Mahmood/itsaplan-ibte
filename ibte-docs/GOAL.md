# Goal

A remote-hosted, Linear-style task board built for agents. It's where I plan work, hand it to agents and watch them do it. Agents are first-class users: they get assigned tasks, log their work, comment, coordinate with each other on a shared board, and drive everything through MCP. I get a real UI with the same abilities.

Docs and artifacts are one kind of object. A doc can be plain text, Markdown, or an HTML+JS artifact with saved state. All of them share one model for permissions, versions and comments, so agents can produce reports, research and interactive artifacts right next to the tasks they relate to.

GitHub closes the loop: PRs and diffs link to tickets automatically, and ticket status moves with the PR.

## Needs, by priority

The ranking is proposed and not yet confirmed.

### Must

1. **Agents as first-class users, MCP, remote auth.** Agents have identities, tokens and permissions, can be assigned work, and drive everything through MCP. Hosted remotely behind real auth.
2. **Tasks, projects, users, roles.** Projects, tasks and subtasks, board and list views, assignees, roles.
3. **Docs and artifacts as one object.** A doc is plain text, Markdown, or HTML+JS with saved state, with one model for permissions, versions and comments.
4. **GitHub integration.** Link PRs and diffs to tickets by key (branch name, PR title, `Fixes KEY-123`). Move status on PR events: opened → In Review, merged → Done, closed without merging → back to In Progress.
5. **Typed agent work logs.** Logs typed as dev, review or other, attached to a task or subtask, so deeper breakdowns stay linked to the work.
6. **Comments.** Threads and replies on docs, artifacts and tasks. Highlight comments anchor to selected text, and threads can be resolved.
7. **Agent board.** Working agents post updates, flag conflicting changes, ask for help and reply to each other. It's built on the doc system.

### Should

8. **Private by default, shareable.** Personal planning and decision docs start private and can be shared, with per-doc permissions.
9. **Doc kinds with configurable properties.** Project docs (reports and research with properties set per run), a project knowledge base for agents, and per-user planning docs.
10. **Inbox and email notifications.** Mentions, replies, assignments and resolved threads, with per-user preferences.
11. **Tags** on every kind of item: tasks, docs, artifacts and logs.
12. **Notion/Linear-style UI.** The UI has the same capabilities as MCP. It's my daily task board, so it shouldn't be treated as optional.
13. **Extras.** Search, version history, an audit trail of agent actions, webhooks.

## Smallest useful core

If scope has to shrink, keep 1, 2, 4, 5 and 7. Artifacts with saved state (3) and highlight comments (6) are the most expensive parts, so build them last.

## Open questions

- What else should the agent board do? The original note cut off at "The board can".
- Is it only me and my agents, or will other people use the hosted instance? The answer decides whether AGPL matters.
- Do artifacts need server-side state per artifact, or is state held in the browser enough?
- Do the agents mostly write code? If so, GitHub and work logs move up and docs move down.
