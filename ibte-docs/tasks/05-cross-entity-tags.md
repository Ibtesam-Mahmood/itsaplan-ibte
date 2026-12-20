# 05 · Tags across entities

**Need:** GOAL.md #11 (Should). Tags on tasks, docs, artifacts and logs.

## What exists
- `label` and `label_group` are per project (`project_id NOT NULL`). They attach to issues (`issue_label`) and initiatives (`initiative_label`).

## What to build
- Reuse `label`; don't add a second tag system. Add join tables `document_label` (covers artifacts, which are documents after task 03) and `issue_log_label` (after task 01).
- Workspace-wide labels: make `label.project_id` nullable and add `workspace_id`, so a label can belong to the whole workspace. The unique constraint becomes per scope.
- API and MCP: set labels on documents and logs, and filter document lists by label.
- Web: the existing label picker on the doc header, plus a label filter in the Docs tree.

## Done when
- One workspace label can be put on an issue, a doc and a log, and filtering by it finds all three.
