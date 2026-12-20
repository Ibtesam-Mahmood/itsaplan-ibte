# 04 · Doc kinds and properties

**Need:** GOAL.md #8 and #9 (Should). Project docs (reports and research with properties set per run), a knowledge base for agents, and personal planning docs that start private.

## What exists
- `project_document.metadata` (jsonb, default `{}`) is free-form and has no schema.
- `is_private`, `project_document_member` and `owner_user_id` cover privacy and sharing.
- `custom_field` and `custom_field_option` give issues typed fields. Docs have nothing like them.
- Document blocks of kind `template` exist (`apps/api/src/modules/documents`).

## What to build
- **Doc kind:** extend the `kind` column from task 03 with `report`, `research`, `kb` and `personal` (or a separate `doc_kind` column if 03 hasn't landed). A `personal` doc is created with `is_private = true` and the creator as owner.
- **Property schema per project:** table `document_property` (`project_id`, `kind`, `key`, `label`, `type`: text | number | date | select | user | issue, `options`). Values are stored in `metadata.properties` and checked against the schema on write.
- **Per-run properties:** MCP `document_create` takes `kind` and `properties`, so an agent run fills them in.
- **Knowledge base:** the MCP doc tools take a `kind=kb` filter, and the agent instructions point agents at kb docs.
- **Web:** a property panel under the doc title, a kind filter in the Docs tree, and a "My docs" view of personal docs.

## Done when
- A project defines a `report` schema. An agent creates a report with those properties over MCP, and the properties show and filter in the UI.
- A new personal doc is private by default.

## As built
- `project_document.kind` takes `page`, `artifact`, `report`, `research`, `kb`, `personal` (check replaced in migration 0257). Only `artifact` runs in the sandboxed frame.
- `document_property` (`project_id`, `kind`, `key`, `label`, `type`, `options`, `position`), unique per project, kind and key. A `user` value is the id of a project member, an `issue` value the id of an issue of the same project. `null` clears a value.
- API: `GET /projects/:projectKey/document-properties` (MCP `list_document_properties`, Docs read) and `PUT /projects/:projectKey/document-properties/:kind` with `{ properties: [...] }`, which replaces the kind's list (no MCP tool; the `custom_fields` edit right).
- The Docs create and update routes take `properties`, which replaces `metadata.properties`. The values in `metadata.properties` are checked on every write that sets them, through `properties` or `metadata`, except a value equal to the stored one, so a removed option, a member who left or a deleted issue does not refuse the next edit. The MCP tools are the existing `create_document` and `list_documents`; `list_documents`, `list_team_documents` and `list_workspace_documents` take `kind`.
- The server instructions tell agents to read `kind=kb` documents before working in a project.
- Web: the kind and the properties show under the title and edit by type; the rail's sort and filter popover has a kind filter and, once a kind is chosen, a filter per select property; "My docs" in the rail filters to personal pages; a menu beside "+" creates a page of a kind (it holds "New artifact"). The settings live under the project's custom fields page.
- A project copy with documents copies the property definitions. A project template does not.
