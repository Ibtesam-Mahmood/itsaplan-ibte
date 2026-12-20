# Brief: /litask-dev all (started 2026-12-20)

The prompt that started this run, verbatim.

```
/litask-dev all (stack on #1)

Build every task in ibte-docs/tasks/ in the README's order, except task 00 (P0 backups), which I do with you later. First read ibte-docs/GOAL.md, ibte-docs/tasks/README.md, every task file, and the root AGENTS.md; they apply except where this says otherwise.

1. Start the progress loop first. Keep the status table in ibte-docs/tasks/README.md current on every task change.
2. Settle every open question in the task files up front with the recommended option. Don't ask me or use the question tool. Log each in ibte-docs/DECISIONS.md. Anything only I can do goes in ibte-docs/WAITING-ON-YOU.md and never blocks the build.
3. PRs: one PR per task, branches ibte/litask-NN-<slug>, stacked with av in table order; the bottom PR targets ibte/litask (#1). Every gh command uses --repo Ibtesam-Mahmood/itsaplan-ibte, never croffasia/itsaplan. If #1 merges mid-run, retarget the bottom PR and restack.
4. Build: up to 4 builders at once in worktrees, one per ready task, each using ponytail. The shared test database is used by one builder at a time. Merge each task into its branch as it's done. Every 2 merged tasks: one code review; fix Critical and High only and save the rest for the PR pass.
5. Per PR: open it, review it and fix it as soon as its task is built, in parallel with the builders. Run typecheck, lint, format:check and tests, then tidy, code-review and security-audit (security-audit is required on 03). Then up to 3 review passes. Each pass posts one review comment (Critical/High/Medium/Low/Nit, ids like P1-H2). Each fix pass fixes everything raised and posts one Addressed comment (15 words max per item). Don't start another pass when the last one raised only Low and Nit. Then, in stack order: restack onto the parent's final tip, rerun the checks and push before the next PR stacks on it.
6. Validate each task on the local stack on api 3100 and web 3101, per "Local ports" in the skill. Never use or touch ports 3000, 3001 or 3002. Drive the web steps in the browser and the MCP steps with a real agent API key, and keep the evidence in ibte-docs/runs/NN.md. Put the Try it yourself steps and the evidence in the PR body.
7. When a PR is done, mark it ready and tell me in a per-PR table.
8. Never merge PRs, use --no-verify or plain --force, write @ mentions, push to upstream, or run the live claude or codex CLI on the host. Never deploy the fork or anything from this run to Oracle, Cloudflare or Proxmox. The upstream-release deploy in ../litetask-deploy (branch ibte/deploy) is separate work in this session: keep it going, but never mix its files or branch with this run.
9. Bun isn't installed: install it with Homebrew (brew install oven-sh/bun/bun) before the preflight.
```

## Change from the user (2026-12-20)

In each PR description, include screenshots taken with Playwright, added through the gh CLI. How: D-10 in ibte-docs/DECISIONS.md.

## Run notes

- Each builder uses its own test database, `itsaplan_test_wtNN` (created from the migrated `itsaplan_test`): branches built in parallel carry different migrations, and Drizzle skips a migration older than the last one a database applied. Builders still run the database suites one at a time through the lock directory `/private/tmp/claude-501/-Users-ibte-Documents-Programming-Personal-litetask/15a78d2e-7d8e-4939-b127-f4e67260c752/scratchpad/test-db.lock` (`mkdir` to hold, `rmdir` to release).
- `av` is not on the lean-ctx allowlist, so the stack is plain git and `gh` (D-11).

## Change from the user (2026-12-20)

"Ensure it's not a stack and it's all just in this same PR." Every task is merged into `ibte/litask` and ships in PR #1. There are no per-task branches or PRs. Builders still work on `ibte/wt-NN` in worktrees; each finished task is rebased onto the tip of `ibte/litask` (its migration regenerated when another task's migration landed first) and fast-forwarded in, one commit per task. Validation, the review passes and the Addressed comments run on PR #1, and the PR body carries a section per task with its Try it yourself steps, evidence and screenshots.

## Change from the user (2026-12-20, MCP coverage)

"ensure that the features we added in are something that can be controlled via the mcp too (agentic CRUD, anything needed). show me in a table before you add a new task for it and ill approve before you add the task and impl as a part of this pr". The table was shown and the user approved ("Add task"): task 08 adds `set_artifact_state`, `set_document_properties` and `list_audit_events`. Then: "Do review pass post MCP too": after task 08 is merged, one more review pass runs on PR #1, with its fix and Addressed comment. The video comes after this.
