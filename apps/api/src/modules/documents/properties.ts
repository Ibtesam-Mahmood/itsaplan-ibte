import { db, documentProperty, issue, projectDocument } from '@repo/db';
import { and, asc, eq } from 'drizzle-orm';
import { HttpError } from '#shared/lib';
import { isSpaceMember } from './access';
import type { DocumentSpace } from './space';

type Executor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];
type DocumentKind = (typeof projectDocument.$inferSelect)['kind'];
type Property = typeof documentProperty.$inferSelect;
type PropertyInput = Pick<Property, 'key' | 'label' | 'type'> & { options?: string[] };

const EXPECTED: Record<Property['type'], string> = {
  text: 'a string',
  number: 'a number',
  date: 'a date as YYYY-MM-DD',
  select: 'one of its options',
  user: 'the id of a member of the project',
  issue: 'the id of an issue of the project',
};

function dto({ projectId: _projectId, ...row }: Property) {
  return row;
}

export async function listDocumentProperties(projectId: number, kind?: DocumentKind) {
  const rows = await db
    .select()
    .from(documentProperty)
    .where(
      and(
        eq(documentProperty.projectId, projectId),
        kind ? eq(documentProperty.kind, kind) : undefined,
      ),
    )
    .orderBy(asc(documentProperty.kind), asc(documentProperty.position), asc(documentProperty.id));
  return rows.map(dto);
}

// Replaces every property of one kind. Values already stored on pages stay until a page is saved.
export async function replaceDocumentProperties(
  projectId: number,
  kind: DocumentKind,
  properties: PropertyInput[],
) {
  if (new Set(properties.map((property) => property.key)).size !== properties.length) {
    throw new HttpError(400, 'Each property needs its own key.');
  }
  for (const property of properties) {
    if (property.type === 'select' && !property.options?.length) {
      throw new HttpError(400, `The select property "${property.key}" needs options.`);
    }
  }
  await db.transaction(async (tx) => {
    await tx
      .delete(documentProperty)
      .where(and(eq(documentProperty.projectId, projectId), eq(documentProperty.kind, kind)));
    if (properties.length === 0) return;
    await tx.insert(documentProperty).values(
      properties.map((property, position) => ({
        projectId,
        kind,
        key: property.key,
        label: property.label,
        type: property.type,
        options: property.type === 'select' ? [...new Set(property.options)] : [],
        position,
      })),
    );
  });
  return listDocumentProperties(projectId, kind);
}

async function validValue(
  executor: Executor,
  space: DocumentSpace,
  property: Property,
  value: unknown,
): Promise<boolean> {
  switch (property.type) {
    case 'text':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'date':
      return (
        typeof value === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        !Number.isNaN(Date.parse(value)) &&
        new Date(value).toISOString().startsWith(value)
      );
    case 'select':
      return typeof value === 'string' && property.options.includes(value);
    case 'user':
      return typeof value === 'string' && isSpaceMember(executor, space, value);
    case 'issue': {
      if (!Number.isInteger(value) || (value as number) < 1 || space.projectId === null) {
        return false;
      }
      const [row] = await executor
        .select({ id: issue.id })
        .from(issue)
        .where(and(eq(issue.id, value as number), eq(issue.projectId, space.projectId)));
      return row !== undefined;
    }
  }
}

// Each key must be a property of the page's kind in its project; a null value clears it. Pages
// outside a project have no properties. A value equal to the stored one is not checked again: a
// removed option, a member who left or a deleted issue must not refuse every later edit.
async function assertValidProperties(
  executor: Executor,
  space: DocumentSpace,
  kind: DocumentKind,
  properties: unknown,
  stored: unknown,
): Promise<void> {
  if (typeof properties !== 'object' || properties === null || Array.isArray(properties)) {
    throw new HttpError(400, 'properties must be an object.');
  }
  const schema =
    space.projectId === null
      ? []
      : await executor
          .select()
          .from(documentProperty)
          .where(
            and(eq(documentProperty.projectId, space.projectId), eq(documentProperty.kind, kind)),
          );
  const before = (typeof stored === 'object' && stored !== null ? stored : {}) as Record<
    string,
    unknown
  >;
  for (const [key, value] of Object.entries(properties)) {
    if (key in before && before[key] === value) continue;
    const property = schema.find((one) => one.key === key);
    if (!property) {
      throw new HttpError(
        400,
        `"${key}" is not a property of ${kind} pages here. The project's document properties list them.`,
      );
    }
    if (value !== null && !(await validValue(executor, space, property, value))) {
      throw new HttpError(400, `The property "${key}" takes ${EXPECTED[property.type]}.`);
    }
  }
}

// The metadata a write stores: `properties`, when given, replaces `metadata.properties`, and the
// result's properties are checked against the kind.
export async function metadataWithProperties(
  executor: Executor,
  space: DocumentSpace,
  kind: DocumentKind,
  input: { metadata?: Record<string, unknown>; properties?: Record<string, unknown> },
  current: Record<string, unknown> = {},
): Promise<Record<string, unknown> | undefined> {
  const metadata =
    input.properties === undefined
      ? input.metadata
      : { ...(input.metadata ?? current), properties: input.properties };
  if (metadata?.properties !== undefined) {
    await assertValidProperties(executor, space, kind, metadata.properties, current.properties);
  }
  return metadata;
}
