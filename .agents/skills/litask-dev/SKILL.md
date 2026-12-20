---
name: litask-dev
description: Build the litask gap tasks in ibte-docs/tasks/ on the It's a Plan fork. Implement one task (01), several (01-03), all of them (all) or the next one (next), validate each, and push each as a pull request stacked on ibte/litask. Also shows the stack's status. Run as /litask-dev <target>.
disable-model-invocation: true
---

# litask-dev: implement, validate and stack the gap tasks

```
/litask-dev 01 [02 …]   one or more tasks, each its own branch and PR
/litask-dev 01-03       a range, each stacked on the one before
/litask-dev all         every task not done, in build order
/litask-dev next        the first task not done
/litask-dev status      the stack: task statuses, branches and PRs
  --plan                show what would be built and the open decisions, then stop
  --local               commit, but don't push or open PRs
```

## Where things are

- **Repo:** the fork `Ibtesam-Mahmood/itsaplan-ibte`, checked out at the repo root. `origin` is the fork. `upstream` is `croffasia/itsaplan` (read-only for us).
- **Tasks:** `ibte-docs/tasks/NN-*.md` (Need, What exists, What to build, Done when, Open questions). `ibte-docs/tasks/README.md` holds the build order and the status table: the source of truth for status (`todo`, `doing`, `review`, `done`).
- **Goal and context:** `ibte-docs/GOAL.md` and `ibte-docs/PRODUCTS.md`.
- **Run files**, all under `ibte-docs/`: `runs/goal-<target>-brief.md` (the prompt that started the run, plus "Change from the user (date)" sections), `runs/<task>.md` (validation report), `DECISIONS.md`, `WAITING-ON-YOU.md`.
- **Repo rules:** root `AGENTS.md` and the `AGENTS.md` of every app or package a task touches. They win over this skill, except for one rule. This skill is the user's request to commit and push, so commit and push as described here.
- **Repo skills to use:** `tidy`, `code-review`, `security-audit` and `tech-docs` in `.claude/skills/`.
- **ibte-docs/ is committed.** It travels with the stack. Change a task's status row and its file in the same commit as the work, so a restack conflict is mechanical.

## 0. The progress loop

At the start of a building run (not `status` or `--plan`), `CronCreate` with cron `7,22,37,52 * * * *` and prompt `litask-dev progress tick: <target>`. Write the job id in `ibte-docs/runs/loop.md`, and reuse an existing job (`CronList`).

Each tick:
1. Reconcile the status table with git: a task whose `NN:` commit is on its branch is `review`, or `done` once its PR is open and its review passes are finished; a task with a `ibte/wt-NN` worktree or a running builder is `doing`.
2. Show the user one table, from the bottom of the stack up: task, status, branch, PR, review pass. Add one line on what the builders are doing and what's next.

Stop the job (`CronDelete`) after one last tick when the run's goal is done or the user ends the run, and note it in `runs/loop.md`.

## 1. Resolve and read

1. Pick the tasks: the target, in the order of `ibte-docs/tasks/README.md`. **Task 00 (P0 backups) is never built here, not even for `all` or `next`:** it needs the user and live Oracle, Proxmox and Tailscale access. Build and validate everything locally, push the PRs, and leave deploying the fork to the user. A task whose dependencies (named in its file and the README) aren't built yet goes after them. If the run doesn't include them, stop and say which come first.
2. Read the whole task file, GOAL.md's line for its need, and the code its "What exists" names. Read the `AGENTS.md` of each app or package it touches.
3. **Open questions and undecided choices: don't ask, take the recommended option.** Log each in `ibte-docs/DECISIONS.md` as `D-NN`: what was chosen and why, each alternative with its cost and what switching later would rework, and status `taken, awaiting review`. Name the id in the commit body and in the PR's "Decisions" list.
4. Anything only the user can do (accounts, secrets, real third-party apps) goes in `ibte-docs/WAITING-ON-YOU.md` and never blocks the build.
5. With `--plan`, show the tasks, branches, order and the decisions you would take, then stop.

## 2. Preflight

- `git status --porcelain` shows no tracked changes. If it does, stop and ask. Never stash or discard the user's work.
- `git fetch origin`. `ibte/litask` exists on origin.
- `gh auth status` passes, and `gh repo set-default Ibtesam-Mahmood/itsaplan-ibte` is set. **Every `gh pr` command targets the fork, never `croffasia/itsaplan`.**
- `av` is installed for the stack (the `av-cli:av-cli` skill has the commands).
- The local stack can run: Docker is up, `bun install` is done, and `bun run setup` has prepared `.env`, `.env.test` and the test database (`docs/development.md`). If setup asks for ports, answer 3100 (api) and 3101 (web).

### Local ports

Ports 3000, 3001 and 3002 are in use by the user's other apps. Never bind or kill anything on them. The local stack uses **api 3100 and web 3101**:

- Root `.env`: `API_PORT=3100`, `API_URL=http://localhost:3100`, `APP_URL=http://localhost:3101`. `apps/web/.env`: `API_URL=http://localhost:3100`.
- `apps/web` hardcodes `next dev -p 3001`, so don't use plain `bun run dev`. Start api, worker and bot with `bunx turbo run dev --filter='!web'`, and web with `cd apps/web && bunx next dev -p 3101`. Don't edit the web `dev` script, which is upstream's.
- Before starting, `lsof -iTCP:3100-3101 -sTCP:LISTEN` must show nothing. If something is there, stop and report it; never kill it.
- One local stack at a time. Builders run tests, not the stack.

## 3. Branch: one per task, stacked

- Branch `ibte/litask-NN-<slug>`. The first task's branch stacks on `ibte/litask` (PR #1). Each next task stacks on the one before.
- Create it with `av branch` from its parent, so `av` tracks the stack. If it exists, switch to it and `av restack` if its parent moved.
- Set the task's row to `doing`.

## 4. Build, with subagents

You orchestrate: you resolve, decide, branch, merge, validate, push and review. Builders write the code.

- Up to **4 builders at once**, one per ready task, each spawned with `isolation: "worktree"`. A builder's first step is `git switch -c ibte/wt-NN <task branch>`. It commits there and never pushes, merges, opens PRs or touches another branch.
- Brief each builder fully, because it knows only what you give it:
  - its task file and the decisions already taken
  - **its first action is to invoke the `ponytail:ponytail` skill**
  - the repo rules (`AGENTS.md` files, Bun only, migrations through `bun run db:generate`, new env vars in the five compose files and the Helm chart, integration tests against the test Postgres)
  - that the api, bot, worker and `@repo/db` test suites share one test database and run one at a time: two builders must not run them in parallel. Builders take turns through `ibte-docs/runs/test-db.lock` (`mkdir` it to hold, `rmdir` to release).
  - for a new product question: take the recommended option, mark it in the code with a `decision:` comment and report it
  - to report back: the commits, the evidence for each "Done when" item, and anything it couldn't do
- **Per task, the builder:**
  1. Builds "What to build" so every "Done when" item is true, and stays inside the task.
  2. Adds the smallest tests that would fail if the logic broke.
  3. Runs `bun run typecheck`, `bun run lint`, `bun run format:check` and the test suites the task touched.
  4. Updates `docs/` through the `tech-docs` skill where the task changed how the system works, and adds an `## As built` section to the task file when the result differs from it.
  5. Commits once: subject `NN: <task title>` in the repo's `type(scope): summary` form, e.g. `feat(api): 01 typed agent work logs`. The body says what changed and how each "Done when" item was checked. It ends with the session's attribution lines.
- **Merge each task as it's done:** read the diff, rerun one "Done when" item, have the builder rebase onto the task branch's tip, `git merge --ff-only ibte/wt-NN` into the task branch, then remove the worktree. Set the row to `review`.
- Every 2 merged tasks: one `code-review` pass at medium effort over them. Fix Critical and High now. Save the rest for the PR pass.

If a "Done when" item still fails after three honest attempts, stop that task and report it with the output. Never weaken a test to get past it.

## 5. Validate the task

1. The full checks: `bun run typecheck && bun run lint && bun run format:check && bun run test`.
2. Run the feature for real on the local stack, on the ports in "Local ports" below. Drive the web steps with the browser tools against localhost, and the MCP steps with a real MCP call using an agent's API key. Keep the evidence: commands and output lines, and screenshots in `ibte-docs/runs/NN/`.
3. Run the repo's finishing skills on the new code, in this order: `tidy`, `code-review`, `security-audit` (security-audit is required for task 03).
4. Write `ibte-docs/runs/NN.md`: the date and commit, each "Done when" item passed or failed with evidence, and what is left for the user.

## 6. Push, PR and review passes

Skip with `--local`.

1. Push with `av` (or `git push -u origin <branch>`; after a rebase `--force-with-lease`, never plain `--force`). Never `--no-verify`.
2. Open the PR with `av pr` or `gh pr create --repo Ibtesam-Mahmood/itsaplan-ibte --base <parent branch>`. Title: the commit subject. Body: the task's need, "Stacked on #N", Done when with evidence, "Try it yourself" steps, Decisions (D-NN), Validation, and the session's PR attribution line. Draft if anything failed or is left for the user, otherwise ready.
3. **Review passes, up to 3,** started as soon as the PR is up, in parallel with the builders:
   - A reviewer subagent with no stake in the code gets the PR number, `gh pr diff`, the task file and the repo rules, not your conclusions. It posts **one** review comment with findings ranked Critical, High, Medium, Low and Nit, with ids like `P1-H2` (pass 1, second High).
   - Fix everything raised, push, and post one "Addressed" comment: one line per id, 15 words at most.
   - Don't start another pass when the last one raised only Low and Nit.
4. Then, bottom of the stack first: `av restack` onto the parent's final tip, rerun the checks, push, and only then let the next PR stack on it.
5. Set the task's row to `done` when its passes are finished.
6. Write no `@` mentions in PRs or comments. Never merge a PR: merging is the user's call.

## 7. Report

Per task: branch, PR link, review passes and what they raised, validation result, the steps left for the user as a numbered list, and the decisions taken. Then the status table.

## status

Read the status table, run `gh pr list --repo Ibtesam-Mahmood/itsaplan-ibte --state all --json number,headRefName,baseRefName,state,isDraft,url` and `av tree`, and show the stack from the bottom up with what's next.
