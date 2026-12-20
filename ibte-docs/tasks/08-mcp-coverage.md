# 08 · MCP coverage for the new features

**Need:** GOAL.md #1 (Must). Agents manage everything tasks 01–07 added through MCP alone, with no step that only the web can do.

## What exists
- Every route tasks 01–07 added has an MCP tool, except three:
  - `PUT /documents/:documentId/state` (write an artifact's saved state; `value: null` deletes the key)
  - `PUT /projects/:projectKey/document-properties/:kind` (define a doc kind's property schema)
  - `GET /workspaces/:workspaceId/audit-events` (read the audit log)
- The MCP catalog is `apps/api/src/mcp/catalog.ts`; tool names are verb-first.
- Kept out on purpose:
  - Editing, deleting or reopening board posts (D-12).
  - The audit log's person picker route, which only feeds a web dropdown.
  - Following a board thread, because agents get no notifications.
  - Changing a page's kind after creation (task 04).

## What to build
- `set_artifact_state {documentId, key, value}`. A `null` value deletes the key. It has the same rights and 256 KB cap as the route: document edit, and archived pages refused.
- `set_document_properties {projectKey, kind, properties: [{key, name, type, options?}]}`. It replaces the kind's schema and needs `custom_fields` edit, like the route.
- `list_audit_events {workspaceId, actorUserId?, agentsOnly?, q?, from?, to?, cursor?}`. It is read only and limited to workspace managers, like the page.
- Internal agents get the two write tools only as opt-in actions, as with the other writes. The read tool follows the catalog's rule for reads.
- Update the MCP instructions where they describe artifacts, doc kinds or the audit log.

## Done when
- An agent over MCP seeds an artifact's state, and a person who opens the artifact sees the seeded value.
- An agent over MCP defines a report schema, then creates a report with those properties, and the properties show on the page.
- A person connected over MCP with a workspace manager's key lists the audit events and filters them to agents. A non-manager gets an error.
- Integration tests cover each tool's happy path, its permission check and one invalid input.

## As built
- The tools take the arguments of their routes:
  - `set_document_properties` items are `{key, label, type, options?}`.
  - `list_audit_events` takes `agentOnly` (`"true"` or `"false"`), `target` (text in the action, the target type or the target id), `from`, `to`, and pages by `page` and `pageSize`.
- A non-manager gets a 404 error from `list_audit_events`, as from the route.
- Internal agents get two opt-in actions in the documents group:
  - "Save artifact state" (`set_artifact_state`), which also gives `get_artifact_state`.
  - "Define document properties" (`set_document_properties`).
- Internal agents have no action that creates or updates an artifact.
