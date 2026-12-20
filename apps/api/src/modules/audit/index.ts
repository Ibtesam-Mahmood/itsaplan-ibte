import { Elysia } from 'elysia';
import { guards } from '#shared/guards';
import { authContext } from '#shared/auth-context';
import { instantParam } from '#shared/lib';
import { paginate } from '#shared/pagination';
import { accessErrors, commonErrors } from '#shared/responses';
import { mcpTool } from '#mcp/generate';
import { workspaceParams } from '#modules/workspaces/model';
import { AuditActorOptionsResponse, AuditEventPageResponse, auditEventsQuery } from './model';
import { listAuditActors, listAuditEvents } from './service';

// The audit log of a workspace: every change its people and agents made through the api.
// Its owner and its admins read it.
export const auditRoutes = new Elysia({ name: 'audit', detail: { tags: ['Audit log'] } })
  .use(authContext)
  .use(guards)
  .get(
    '/workspaces/:workspaceId/audit-events',
    ({ standing, query }) =>
      paginate(query, (window) =>
        listAuditEvents(
          standing.workspaceId,
          {
            actorUserId: query.actorUserId || undefined,
            agentOnly: query.agentOnly === 'true',
            target: query.target?.trim() || undefined,
            from: instantParam('from', query.from),
            to: instantParam('to', query.to),
          },
          window,
        ),
      ),
    {
      workspaceManager: true,
      params: workspaceParams,
      query: auditEventsQuery,
      response: { 200: AuditEventPageResponse, ...commonErrors },
      detail: {
        summary: "Page through a workspace's audit log",
        description:
          'The changes people and agents made in the workspace, its teams and its projects, ' +
          'newest first. Each names who made it, what it changed and whether it came from ' +
          'the web app, the API or an MCP tool call.',
        ...mcpTool('list_audit_events'),
      },
    },
  )
  .get(
    '/workspaces/:workspaceId/audit-events/actors/options',
    ({ standing }) => listAuditActors(standing.workspaceId),
    {
      workspaceManager: true,
      params: workspaceParams,
      response: { 200: AuditActorOptionsResponse, ...accessErrors },
      detail: {
        summary: "List the actors of a workspace's audit log",
        description: 'Everyone with an event in the audit log, for its filter.',
      },
    },
  );
