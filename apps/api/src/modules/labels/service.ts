import { db, label, labelGroup, project, team, teamMember } from '@repo/db';
import { and, eq, inArray, or, type SQL } from 'drizzle-orm';
import { HttpError } from '#shared/lib';
import { getWorkspaceRole } from '#modules/workspaces/service';

// Data access for labels and label groups. A label belongs to one project or to a whole
// workspace; a group belongs to one project. A label has at most one group; deleting a group
// ungroups its labels (group_id → SET NULL). Deleting a label removes it from every issue,
// initiative, log and document that has it (ON DELETE CASCADE on the join tables).

// --- Labels --------------------------------------------------------------------

export interface LabelRow {
  id: number;
  projectId: number | null;
  workspaceId: number | null;
  groupId: number | null;
  name: string;
  color: string;
}

export function mapLabel(row: typeof label.$inferSelect): LabelRow {
  return {
    id: row.id,
    projectId: row.projectId ?? null,
    workspaceId: row.workspaceId ?? null,
    groupId: row.groupId ?? null,
    name: row.name,
    color: row.color,
  };
}

// The labels an issue or log of the project takes: the project's own and its workspace's.
export function labelInProject(projectId: number): SQL {
  return or(
    eq(label.projectId, projectId),
    inArray(
      label.workspaceId,
      db
        .select({ id: team.workspaceId })
        .from(project)
        .innerJoin(team, eq(team.id, project.teamId))
        .where(eq(project.id, projectId)),
    ),
  )!;
}

// The labels a Docs page takes: its workspace's, and its project's for a project page.
export function labelInSpace(space: { workspaceId: number; projectId: number | null }): SQL {
  return or(
    eq(label.workspaceId, space.workspaceId),
    space.projectId !== null ? eq(label.projectId, space.projectId) : undefined,
  )!;
}

// Every label must be in scope: the join tables' foreign keys only require it to exist
// somewhere. Throws 400 otherwise. Returns the ids without repeats.
export async function assertLabelsIn(scope: SQL, labelIds: number[] = []): Promise<number[]> {
  const ids = [...new Set(labelIds)];
  if (ids.length === 0) return ids;
  const rows = await db
    .select({ id: label.id })
    .from(label)
    .where(and(scope, inArray(label.id, ids)));
  if (rows.length !== ids.length) {
    throw new HttpError(400, 'Labels must belong to this project or its workspace');
  }
  return ids;
}

// The project's labels and its workspace's, by name.
export async function listLabels(projectId: number): Promise<LabelRow[]> {
  const rows = await db.select().from(label).where(labelInProject(projectId)).orderBy(label.name);
  return rows.map(mapLabel);
}

export async function listWorkspaceLabels(workspaceId: number): Promise<LabelRow[]> {
  const rows = await db
    .select()
    .from(label)
    .where(eq(label.workspaceId, workspaceId))
    .orderBy(label.name);
  return rows.map(mapLabel);
}

// Everyone in the workspace reads its labels: its owner and admins, and anyone in one of its
// teams. Anyone else gets the same 404 as for an unknown workspace.
export async function assertInWorkspace(workspaceId: number, userId: string): Promise<void> {
  if (await getWorkspaceRole(workspaceId, userId)) return;
  const [row] = await db
    .select({ one: teamMember.teamId })
    .from(teamMember)
    .innerJoin(team, eq(team.id, teamMember.teamId))
    .where(and(eq(team.workspaceId, workspaceId), eq(teamMember.userId, userId)))
    .limit(1);
  if (!row) throw new HttpError(404, 'Workspace not found');
}

export async function createWorkspaceLabel(
  workspaceId: number,
  input: { name: string; color?: string },
): Promise<LabelRow> {
  const [row] = await db
    .insert(label)
    .values({ workspaceId, name: input.name, color: input.color ?? '#6b7280' })
    .returning();
  return mapLabel(row);
}

// Scoped to the workspace's own labels, as updateLabel is to a project's.
export async function updateWorkspaceLabel(
  id: number,
  workspaceId: number,
  patch: { name?: string; color?: string },
): Promise<LabelRow | null> {
  const scope = and(eq(label.id, id), eq(label.workspaceId, workspaceId));
  if (patch.name === undefined && patch.color === undefined) {
    const rows = await db.select().from(label).where(scope);
    return rows[0] ? mapLabel(rows[0]) : null;
  }
  const [row] = await db
    .update(label)
    .set({ name: patch.name, color: patch.color })
    .where(scope)
    .returning();
  return row ? mapLabel(row) : null;
}

export async function deleteWorkspaceLabel(id: number, workspaceId: number): Promise<void> {
  await db.delete(label).where(and(eq(label.id, id), eq(label.workspaceId, workspaceId)));
}

// Enforces that the group belongs to the label's project — the label.group_id
// foreign key only requires the group to exist somewhere. Throws 400 otherwise.
async function assertLabelGroup(projectId: number, groupId?: number | null): Promise<void> {
  if (groupId == null) return;
  const rows = await db
    .select({ id: labelGroup.id })
    .from(labelGroup)
    .where(and(eq(labelGroup.id, groupId), eq(labelGroup.projectId, projectId)));
  if (rows.length === 0) throw new HttpError(400, 'Label group must belong to this project');
}

export async function createLabel(input: {
  projectId: number;
  name: string;
  color?: string;
  groupId?: number | null;
}): Promise<LabelRow> {
  await assertLabelGroup(input.projectId, input.groupId);
  const [row] = await db
    .insert(label)
    .values({
      projectId: input.projectId,
      name: input.name,
      color: input.color ?? '#6b7280',
      groupId: input.groupId ?? null,
    })
    .returning();
  return mapLabel(row);
}

// Scoped to projectId so an id from another project resolves to null (a 404 at
// the route), never a cross-project edit.
export async function updateLabel(
  id: number,
  projectId: number,
  patch: { name?: string; color?: string; groupId?: number | null },
): Promise<LabelRow | null> {
  await assertLabelGroup(projectId, patch.groupId);
  const scope = and(eq(label.id, id), eq(label.projectId, projectId));
  const set: Partial<typeof label.$inferInsert> = {};
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.color !== undefined) set.color = patch.color;
  if (patch.groupId !== undefined) set.groupId = patch.groupId;
  if (Object.keys(set).length === 0) {
    const rows = await db.select().from(label).where(scope);
    return rows[0] ? mapLabel(rows[0]) : null;
  }
  const [row] = await db.update(label).set(set).where(scope).returning();
  return row ? mapLabel(row) : null;
}

// Scoped to projectId: an id outside the project deletes nothing.
export async function deleteLabel(id: number, projectId: number): Promise<void> {
  await db.delete(label).where(and(eq(label.id, id), eq(label.projectId, projectId)));
}

// --- Label groups --------------------------------------------------------------

export interface LabelGroupRow {
  id: number;
  projectId: number;
  name: string;
  color: string;
}

export function mapLabelGroup(row: typeof labelGroup.$inferSelect): LabelGroupRow {
  return { id: row.id, projectId: row.projectId, name: row.name, color: row.color };
}

export async function listLabelGroups(projectId: number): Promise<LabelGroupRow[]> {
  const rows = await db
    .select()
    .from(labelGroup)
    .where(eq(labelGroup.projectId, projectId))
    .orderBy(labelGroup.name);
  return rows.map(mapLabelGroup);
}

export async function createLabelGroup(input: {
  projectId: number;
  name: string;
  color?: string;
}): Promise<LabelGroupRow> {
  const [row] = await db
    .insert(labelGroup)
    .values({ projectId: input.projectId, name: input.name, color: input.color ?? '#6b7280' })
    .returning();
  return mapLabelGroup(row);
}

// Scoped to projectId so an id from another project resolves to null (a 404 at
// the route), never a cross-project edit.
export async function updateLabelGroup(
  id: number,
  projectId: number,
  patch: { name?: string; color?: string },
): Promise<LabelGroupRow | null> {
  const scope = and(eq(labelGroup.id, id), eq(labelGroup.projectId, projectId));
  const set: Partial<typeof labelGroup.$inferInsert> = {};
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.color !== undefined) set.color = patch.color;
  if (Object.keys(set).length === 0) {
    const rows = await db.select().from(labelGroup).where(scope);
    return rows[0] ? mapLabelGroup(rows[0]) : null;
  }
  const [row] = await db.update(labelGroup).set(set).where(scope).returning();
  return row ? mapLabelGroup(row) : null;
}

// Scoped to projectId: an id outside the project deletes nothing.
export async function deleteLabelGroup(id: number, projectId: number): Promise<void> {
  await db
    .delete(labelGroup)
    .where(and(eq(labelGroup.id, id), eq(labelGroup.projectId, projectId)));
}
