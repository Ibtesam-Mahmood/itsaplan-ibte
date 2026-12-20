import { and, count, desc, eq, gte, ilike, lt, or } from 'drizzle-orm';
import { auditEvent, db, user } from '@repo/db';
import { iso, likePattern } from '#shared/lib';

export interface AuditFilters {
  actorUserId?: string;
  agentOnly?: boolean;
  target?: string;
  from?: Date;
  to?: Date;
}

// One page of the workspace's events, newest first.
export async function listAuditEvents(
  workspaceId: number,
  filters: AuditFilters,
  window: { limit: number; offset: number },
) {
  const pattern = filters.target ? likePattern(filters.target) : null;
  const where = and(
    eq(auditEvent.workspaceId, workspaceId),
    filters.actorUserId ? eq(auditEvent.actorUserId, filters.actorUserId) : undefined,
    filters.agentOnly ? eq(auditEvent.actorIsAgent, true) : undefined,
    pattern
      ? or(
          ilike(auditEvent.action, pattern),
          ilike(auditEvent.targetType, pattern),
          ilike(auditEvent.targetId, pattern),
        )
      : undefined,
    filters.from ? gte(auditEvent.createdAt, filters.from) : undefined,
    filters.to ? lt(auditEvent.createdAt, filters.to) : undefined,
  );
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({ event: auditEvent, name: user.name, image: user.image })
      .from(auditEvent)
      .leftJoin(user, eq(user.id, auditEvent.actorUserId))
      .where(where)
      .orderBy(desc(auditEvent.createdAt), desc(auditEvent.id))
      .limit(window.limit)
      .offset(window.offset),
    db.select({ total: count() }).from(auditEvent).where(where),
  ]);
  return {
    total,
    items: rows.map(({ event, name, image }) => ({
      id: event.id,
      actor: event.actorUserId && name != null ? { id: event.actorUserId, name, image } : null,
      actorIsAgent: event.actorIsAgent,
      action: event.action,
      targetType: event.targetType,
      targetId: event.targetId,
      via: event.via as 'web' | 'api' | 'mcp',
      ip: event.ip,
      diff: event.diff,
      createdAt: iso(event.createdAt),
    })),
  };
}

// Everyone with an event in the workspace, for the actor filter.
export function listAuditActors(workspaceId: number) {
  return db
    .selectDistinct({ id: user.id, name: user.name, image: user.image })
    .from(auditEvent)
    .innerJoin(user, eq(user.id, auditEvent.actorUserId))
    .where(eq(auditEvent.workspaceId, workspaceId))
    .orderBy(user.name, user.id);
}
