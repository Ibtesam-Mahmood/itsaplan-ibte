# DEV_PROMPT: the /goal and /litask-dev prompts

How a run starts: send the `/litask-dev` prompt first (only you can start that skill, `.claude/skills/litask-dev/SKILL.md`), then the `/goal` prompt. The full `/litask-dev` text is saved as the run's brief, `ibte-docs/runs/goal-<target>-brief.md`, so a resumed or compacted run can re-read it. Changes you make mid-run are appended to that brief under "Change from the user (date)".

This is adapted from lisa-code's `v2-dev` run. It has no board artifact, narrated demos, plan script or cluster lock: the status table in `ibte-docs/tasks/README.md` plus the PRs are the record, and validation runs on the local Docker stack.

## 1. The prompts for the gap tasks (01–07)

### /litask-dev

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

### /goal

```
/goal Implement tasks 01–07 in ibte-docs/tasks/ (not 00) with `/litask-dev all` as a PR stack on top of #1 (ibte/litask). Read ibte-docs/runs/goal-all-brief.md first and follow all of it. Done means: tasks 01–07 are built, validated on the local stack and set done in ibte-docs/tasks/README.md; each task's PR is open on the av stack above #1, with its review passes finished and Addressed comments posted, typecheck, lint, format:check and tests green, and marked ready; every decision taken is logged in ibte-docs/DECISIONS.md and everything left for me is in ibte-docs/WAITING-ON-YOU.md; the local stack is stopped; and the progress loop is stopped.
```

## 2. Template for a smaller run

Replace the `<…>` parts. Keep the rules you still want.

### /litask-dev

```
/litask-dev <NN | NN-MM | next> (stack on <#PR>)

Build <the tasks> the way the last run was built. First read ibte-docs/runs/goal-<last target>-brief.md, ibte-docs/tasks/README.md and the task files; they apply except where this says otherwise.

<rules 1–8 from section 1, changed where needed>
```

### /goal

```
/goal Implement <tasks> with `/litask-dev <target>` as a PR stack on top of <#PR> (<base branch>). Read ibte-docs/runs/goal-<target>-brief.md first and follow all of it. Done means: <tasks> are built, validated and set done; each PR is open on the av stack above <#PR>, reviewed with Addressed comments, checks green and marked ready; decisions are logged; the local stack is stopped; and the progress loop is stopped.
```
