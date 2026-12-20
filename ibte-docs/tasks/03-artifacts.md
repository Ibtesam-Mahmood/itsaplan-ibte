# 03 · HTML+JS artifacts with saved state

**Need:** GOAL.md #3 (Must). A doc can be an HTML+JS artifact with saved state, under the same permissions, versions and comments as other docs.

## What exists
- `project_document` has Markdown and ProseMirror content (`content`, `content_json`), revisions, private pages, members, share links and comments.
- `document_asset` and the storage package hold files.
- The only sandboxed iframe is the admin email preview (`GodEmailFrame.tsx`).

## What to build
- **Doc type:** a `kind` column on `project_document` (`page` | `artifact`, default `page`). An artifact stores its HTML in `content` and keeps revisions, privacy, members, sharing and tree position from the existing code.
- **Rendering (security boundary):** render the artifact in an `<iframe sandbox="allow-scripts">` without `allow-same-origin`, from a separate origin or a `blob:` URL, under a CSP of `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:`. Never serve artifact HTML from the app or API origin. Run the `security-audit` skill on this part.
- **Saved state:** table `artifact_state` (`document_id`, `key`, `value jsonb`, `updated_by`, `updated_at`), with a per-artifact size cap. The parent page relays `postMessage` calls `state.get`, `state.set` and `state.list` to the API, using the viewer's session. Viewers who can't edit get read-only state.
- **MCP:** `artifact_create`, `artifact_update` and `artifact_state_get`, so agents publish and read artifacts.
- **Comments:** reuse `document_comment`. Comments on an artifact are whole-document threads at first. Anchoring comments to elements inside the iframe is a later step.
- **Web:** a "New artifact" item in the Docs tree, a code view and a rendered view, and the existing comment sidebar.

## Done when
- An agent creates an artifact over MCP. A person opens it, interacts with it, reloads, and the state is still there.
- A script in the artifact can't read cookies, call the API directly or reach the parent DOM. A test proves this.

## Open questions
- State per artifact, or per artifact and user? Start per artifact.
- Separate origin (a `usercontent.` subdomain via Cloudflare) or `blob:`? A separate origin is stronger but needs one more hostname.

## As built
- `project_document.kind` is `text` with the check `project_document_kind_check`. Task 04 adds values by replacing that check in one migration.
- API: `POST /projects/:projectKey/artifacts` (MCP `artifact_create`), `PATCH /documents/:documentId/artifact` (MCP `artifact_update`), `GET /documents/:documentId/state` (MCP `artifact_state_get`) and `PUT /documents/:documentId/state` with `{ key, value }` (no MCP tool; `null` removes the key). The key is in the body so an artifact cannot change the route through it. The Docs create routes also take `kind`.
- The state of one artifact is capped at 256 KB (keys plus JSON values), checked in the write's transaction; over the cap the write returns 413.
- In the frame, scripts call `artifactState.get(key)`, `artifactState.set(key, value)` and `artifactState.list()`. The bridge script is injected after the CSP meta.
- Web: "New artifact" is a button in the header of a project's Docs rail. Team and workspace Docs create artifacts through the API only.
- Comments use the existing "comment on the whole page" box of the comments panel.
- A public share link of an artifact shows its HTML as text, not the running page.
