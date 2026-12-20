import { artifactState, db, projectDocument } from '@repo/db';
import { and, asc, eq, sql } from 'drizzle-orm';
import { HttpError, iso } from '#shared/lib';

type Executor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

// ponytail: one cap per artifact on its keys and JSON values together; a workspace quota if
// artifacts grow in number.
export const ARTIFACT_STATE_MAX_BYTES = 256 * 1024;
const STATE_TOO_LARGE = 'An artifact keeps at most 256 KB of saved state.';

// The guard has already checked that the caller sees the page. A write locks its row, so two
// writes to one artifact check the cap one after the other.
async function assertArtifact(executor: Executor, documentId: number, write = false) {
  const query = executor
    .select({ kind: projectDocument.kind, archivedAt: projectDocument.archivedAt })
    .from(projectDocument)
    .where(eq(projectDocument.id, documentId));
  const [row] = write ? await query.for('no key update') : await query;
  if (row?.kind !== 'artifact') throw new HttpError(404, 'Artifact not found');
  if (write && row.archivedAt)
    throw new HttpError(409, 'Restore this artifact before changing it.');
}

export async function assertArtifactPage(documentId: number): Promise<void> {
  await assertArtifact(db, documentId);
}

export async function listArtifactState(documentId: number) {
  await assertArtifact(db, documentId);
  const rows = await db
    .select()
    .from(artifactState)
    .where(eq(artifactState.documentId, documentId))
    .orderBy(asc(artifactState.key));
  return rows.map((row) => ({
    key: row.key,
    value: row.value,
    updatedByUserId: row.updatedByUserId,
    updatedAt: iso(row.updatedAt),
  }));
}

// A null value removes the key.
export async function setArtifactState(
  documentId: number,
  key: string,
  value: unknown,
  userId: string,
): Promise<void> {
  // Measured before the database, so a value far over the cap is never written. The total is
  // checked again below on the stored text.
  if (Buffer.byteLength(JSON.stringify(value) ?? '') > ARTIFACT_STATE_MAX_BYTES) {
    throw new HttpError(413, STATE_TOO_LARGE);
  }
  await db.transaction(async (tx) => {
    await assertArtifact(tx, documentId, true);
    const entry = and(eq(artifactState.documentId, documentId), eq(artifactState.key, key));
    if (value === null) {
      await tx.delete(artifactState).where(entry);
      return;
    }
    await tx
      .insert(artifactState)
      .values({ documentId, key, value, updatedByUserId: userId })
      .onConflictDoUpdate({
        target: [artifactState.documentId, artifactState.key],
        set: { value, updatedByUserId: userId, updatedAt: sql`now()` },
      });
    const [total] = await tx
      .select({
        bytes: sql<number>`coalesce(sum(octet_length(${artifactState.key}) + octet_length(${artifactState.value}::text)), 0)::int`,
      })
      .from(artifactState)
      .where(eq(artifactState.documentId, documentId));
    if (total!.bytes > ARTIFACT_STATE_MAX_BYTES) {
      throw new HttpError(413, STATE_TOO_LARGE);
    }
  });
}
