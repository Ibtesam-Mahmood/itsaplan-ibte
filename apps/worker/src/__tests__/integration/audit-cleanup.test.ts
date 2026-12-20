import { describe, it, expect } from 'bun:test';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, auditEvent, workspace } from '@repo/db';
import { cleanupOldAuditEvents } from '../../store';
import { auditRetentionDays } from '../../worker';

describe('audit retention', () => {
  it('reads the window as whole days, 90 when it is not a positive number', async () => {
    expect([undefined, '', 'x', '0', '-3', '0.5', '30', '30.5'].map(auditRetentionDays)).toEqual([
      90, 90, 90, 90, 90, 90, 30, 30,
    ]);
    // The cleanup runs with what it reads.
    expect(await cleanupOldAuditEvents(auditRetentionDays('30.5'))).toBeGreaterThanOrEqual(0);
  });

  it('deletes the events older than the retention window only', async () => {
    const [ws] = await db
      .insert(workspace)
      .values({ name: 'Audit', slug: `audit-${randomUUID().slice(0, 8)}` })
      .returning({ id: workspace.id });
    const day = 24 * 60 * 60_000;
    const event = (createdAt: Date) => ({
      workspaceId: ws!.id,
      action: 'issues.update',
      via: 'web',
      createdAt,
    });
    await db
      .insert(auditEvent)
      .values([event(new Date(Date.now() - 91 * day)), event(new Date(Date.now() - 89 * day))]);

    expect(await cleanupOldAuditEvents(90)).toBeGreaterThanOrEqual(1);
    const left = await db
      .select({ createdAt: auditEvent.createdAt })
      .from(auditEvent)
      .where(eq(auditEvent.workspaceId, ws!.id));
    expect(left).toHaveLength(1);
    expect(left[0]!.createdAt.getTime()).toBeGreaterThan(Date.now() - 90 * day);
  });
});
