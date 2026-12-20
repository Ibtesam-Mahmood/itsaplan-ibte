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
