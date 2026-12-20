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

## As built

- `label` has `workspace_id`; exactly one of `project_id` and `workspace_id` is set (check
  `label_scope_check`). Names stay unique per project (`UNIQUE (project_id, name)`) and per
  workspace (`label_workspace_name_idx`). Join tables `document_label` and `issue_log_label`, with
  revision triggers on the documents and issue scopes. Migration `0258_cuddly_jack_murdock`.
- API and MCP: `list_workspace_labels` (anyone in the workspace), `create_workspace_label`,
  `update_workspace_label`, `delete_workspace_label` (workspace owner and admins),
  `set_document_labels` (`documents` `edit`), `set_issue_log_labels` (`work_items` `edit`, any
  author). Document summaries and logs carry `labelIds`. `labelId` filters the document lists
  (project, team, workspace, and the workspace Docs search) and `list_issue_logs`. Issues filter
  through the existing `labelIds`.
- An issue, a log and a template take the labels of their project and of its workspace. A Docs
  page takes its workspace's labels, and its project's on a project page. A project's view lists
  its workspace's labels after its own, so every issue label picker, board and filter shows them.
  An issue moved to another project of the workspace keeps its workspace labels; its logs drop the
  old project's labels, and so does a page moved to another space. A copied project's templates
  keep their workspace labels. An archived page's labels cannot change (409).
- Web: a label pill under the doc title (workspace labels), a Label filter in the Docs rail's sort
  and filter menu, workspace labels in the issue label picker. Project settings list only the
  project's own labels.

### Limitations

- The web has no screen to create workspace labels and no label picker on a log: the API and MCP
  do both.
- The doc pill offers workspace labels only; a project page's project labels are set over the API.
- A page moved to another space keeps labels that are out of scope there.
