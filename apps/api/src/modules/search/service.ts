import { db, project, team } from '@repo/db';
import { eq } from 'drizzle-orm';
import { readableProjectIds, type AuthUser } from '#shared/access';
import { boundProjectIds, isMcpRequest, noteWorkedProjects } from '#shared/mcp-request';
import type { PermissionResource } from '#shared/permissions';
import { searchBoardPosts } from '#modules/board-posts/service';
import { homeSpaces, listDocuments } from '#modules/documents/service';
import { projectSpace, requireSpaceAccess } from '#modules/documents/space';
import { searchInitiatives } from '#modules/initiatives/service';
import { searchIssueLogs } from '#modules/issues/logs';
import { searchIssuesInProjects } from '#modules/issues/service';
import { projectRef } from '#modules/teams/ref';

export type SearchHitType = 'issue' | 'document' | 'initiative' | 'board_post' | 'log';

export interface SearchHit {
  type: SearchHitType;
  id: number;
  title: string;
  snippet: string | null;
  kind: string | null;
  projectId: number | null;
  projectRef: string | null;
  teamId: number | null;
  issueId: number | null;
  issueKey: string | null;
  sequenceNumber: number | null;
}

const PER_TYPE = 10;
const TOTAL = 30;

const blank = {
  snippet: null,
  kind: null,
  projectId: null,
  projectRef: null,
  teamId: null,
  issueId: null,
  issueKey: null,
  sequenceNumber: null,
};

// The projects of the workspace where the caller may read `resource`, as a route guard sees
// them: over MCP only the MCP-enabled ones, in an agent run only the run's projects.
async function readableIn(
  workspaceProjects: number[],
  userId: string,
  headers: Headers,
  resource: PermissionResource,
): Promise<number[]> {
  if (!workspaceProjects.length) return [];
  const ids = await readableProjectIds(userId, [[resource, 'read']], {
    mcpOnly: isMcpRequest(headers),
    projectIds: workspaceProjects,
  });
  const bound = boundProjectIds(headers);
  return bound == null ? ids : ids.filter((id) => bound.includes(id));
}

function titleRank(title: string, q: string): number {
  const text = title.trim().toLowerCase();
  const word = q.toLowerCase();
  if (text === word) return 0;
  if (text.startsWith(word)) return 1;
  return text.includes(word) ? 2 : 3;
}

const firstLine = (text: string, max: number) => text.trim().split('\n')[0]!.slice(0, max);

// Searches the workspace's issues, Docs pages, initiatives, agent board posts and work logs
// with each one's own search, and only where the caller may open the hit.
// Ranking: a title equal to q, then one starting with q, then one holding q, then the rest; within
// a rank the types come in the order above, each in its own search's order. PER_TYPE hits a type,
// TOTAL in all.
export async function searchWorkspace(
  workspaceId: number,
  user: AuthUser,
  rawQuery: string,
  request: Request,
): Promise<SearchHit[]> {
  const q = rawQuery.trim();
  if (!q) return [];
  const { headers } = request;
  const projects = await db
    .select({ id: project.id, key: project.key, teamId: team.id, teamSlug: team.slug })
    .from(project)
    .innerJoin(team, eq(team.id, project.teamId))
    .where(eq(team.workspaceId, workspaceId));
  const refOf = new Map(
    projects.map((p) => [p.id, projectRef({ id: p.teamId, slug: p.teamSlug }, p.key)]),
  );
  const keyOf = new Map(projects.map((p) => [p.id, p.key]));
  const ids = projects.map((p) => p.id);
  const [workItems, docProjects, initiativeProjects] = await Promise.all([
    readableIn(ids, user.id, headers, 'work_items'),
    readableIn(ids, user.id, headers, 'documents'),
    readableIn(ids, user.id, headers, 'initiatives'),
  ]);
  noteWorkedProjects(headers, workItems);

  const documents = async () => {
    const { others, projects: docSpaces } = await homeSpaces(workspaceId, user.id, docProjects);
    // A team's or the workspace's own Docs also follow the MCP switch and the run's projects.
    const reached = await Promise.all(
      others.map((access) =>
        requireSpaceAccess(access.space, user, 'read', request).then(
          () => access.space,
          () => null,
        ),
      ),
    );
    const spaces = [...reached.filter((space) => space !== null), ...docSpaces.map(projectSpace)];
    const pages = await listDocuments(spaces, user.id, { q });
    return pages.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, PER_TYPE);
  };

  const [issues, pages, initiatives, posts, logs] = await Promise.all([
    searchIssuesInProjects(workItems, q, {
      limit: PER_TYPE,
      perProjectLimit: PER_TYPE,
      scope: workItems,
    }),
    documents(),
    searchInitiatives(user.id, initiativeProjects, q, undefined, headers),
    searchBoardPosts(workItems, q, PER_TYPE),
    searchIssueLogs(workItems, q, PER_TYPE),
  ]);

  const hits: SearchHit[] = [
    ...issues.map((hit) => ({
      ...blank,
      type: 'issue' as const,
      id: hit.id,
      title: hit.title,
      snippet: hit.snippet,
      projectId: hit.projectId,
      projectRef: hit.projectRef,
      issueId: hit.id,
      issueKey: hit.identifier,
      sequenceNumber: hit.sequenceNumber,
    })),
    ...pages.map((page) => ({
      ...blank,
      type: 'document' as const,
      id: page.id,
      title: page.title,
      kind: page.kind,
      projectId: page.projectId,
      projectRef: page.projectId == null ? null : (refOf.get(page.projectId) ?? null),
      teamId: page.teamId,
    })),
    ...initiatives.slice(0, PER_TYPE).map((hit) => ({
      ...blank,
      type: 'initiative' as const,
      id: hit.id,
      title: hit.title,
      teamId: hit.teamId,
    })),
    ...posts.map((post) => ({
      ...blank,
      type: 'board_post' as const,
      id: post.id,
      title: firstLine(post.body, 120),
      kind: post.kind,
      projectId: post.projectId,
      projectRef: refOf.get(post.projectId) ?? null,
      issueId: post.issueId,
    })),
    ...logs.map((log) => ({
      ...blank,
      type: 'log' as const,
      id: log.id,
      title: log.title,
      snippet: log.body.slice(0, 200) || null,
      kind: log.kind,
      projectId: log.projectId,
      projectRef: refOf.get(log.projectId) ?? null,
      issueId: log.issueId,
      issueKey: `${keyOf.get(log.projectId)}-${log.sequenceNumber}`,
      sequenceNumber: log.sequenceNumber,
    })),
  ];
  return hits
    .map((hit) => ({ hit, rank: titleRank(hit.title, q) }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, TOTAL)
    .map(({ hit }) => hit);
}
