import { t } from 'elysia';
import { pageQueryFields, pageResponse } from '#shared/pagination';
import { instantQuery } from '#shared/schemas';

export const auditEventsQuery = t.Object({
  actorUserId: t.Optional(t.String({ description: 'Only the events of this account.' })),
  agentOnly: t.Optional(
    t.Union([t.Literal('true'), t.Literal('false')], {
      description: 'Only the events agents made.',
    }),
  ),
  target: t.Optional(
    t.String({
      maxLength: 200,
      description: 'Text in the action, the target type or the target id.',
    }),
  ),
  from: instantQuery('Only events at or after this time.'),
  to: instantQuery('Only events before this time.'),
  ...pageQueryFields,
});

const actor = t.Object({ id: t.String(), name: t.String(), image: t.Nullable(t.String()) });

export const AuditEventResponse = t.Object({
  id: t.Number(),
  actor: t.Nullable(actor, { description: 'Null once the account is deleted.' }),
  actorIsAgent: t.Boolean(),
  action: t.String({
    description: 'The MCP tool name for a tool call, otherwise `<target type>.<verb>`.',
  }),
  targetType: t.Nullable(t.String()),
  targetId: t.Nullable(t.String()),
  via: t.Union([t.Literal('web'), t.Literal('api'), t.Literal('mcp')]),
  ip: t.Nullable(t.String()),
  diff: t.Any({ description: 'The names of the fields the request sent, under `fields`.' }),
  createdAt: t.String(),
});

export const AuditEventPageResponse = pageResponse(AuditEventResponse);

export const AuditActorOptionsResponse = t.Array(actor);
