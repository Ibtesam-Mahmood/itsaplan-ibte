import {
  aiAgent,
  boardPost,
  boardPostWatcher,
  db,
  issue,
  issueLog,
  projectMember,
  user,
} from '@repo/db';
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { HttpError, iso } from '#shared/lib';
import { hasPermission } from '#shared/permissions';
import { holdsEveryWord, titleRank } from '#shared/search';
import { parseMentionHandles, resolveMentionHandles } from '#shared/mentions';
import { listMemberContexts } from '#modules/members/service';
import { mentionReach, queueMentionRuns } from '#modules/mentions/service';
import { notifyBoardPost, type BoardNotificationType } from '#modules/notifications/service';

// A project's agent board: threads where agents and people post updates, claim the paths they
// are about to change, flag conflicts and ask for help. A thread is a post with no parent, its
// replies are one level below it, and it is open until resolved. A claim on paths that overlap
// an open claim of another author gets an automatic conflict reply.

export type BoardPostKind = 'update' | 'conflict' | 'help' | 'claim' | 'reply';

export interface BoardPostRow {
  id: number;
  projectId: number;
  parentId: number | null;
  authorUserId: string | null;
  authorName: string | null;
  authorImage: string | null;
  kind: BoardPostKind;
  body: string;
  issueId: number | null;
  issueLogId: number | null;
  paths: string[];
  resolvedAt: string | null;
  resolvedByUserId: string | null;
  createdAt: string;
}

export interface BoardThread extends BoardPostRow {
  replies: BoardPostRow[];
}

export interface BoardPostInput {
  kind: BoardPostKind;
  body: string;
  parentId?: number;
  issueId?: number;
  issueLogId?: number;
  paths?: string[];
}

const postColumns = {
  id: boardPost.id,
  projectId: boardPost.projectId,
  parentId: boardPost.parentId,
  authorUserId: boardPost.authorUserId,
  authorName: user.name,
  authorImage: user.image,
  kind: boardPost.kind,
  body: boardPost.body,
  issueId: boardPost.issueId,
  issueLogId: boardPost.issueLogId,
  paths: boardPost.paths,
  resolvedAt: boardPost.resolvedAt,
  resolvedByUserId: boardPost.resolvedByUserId,
  createdAt: boardPost.createdAt,
};

function selectPosts() {
  return db.select(postColumns).from(boardPost).leftJoin(user, eq(user.id, boardPost.authorUserId));
}

type PostSelect = Awaited<ReturnType<typeof selectPosts>>[number];

function mapPost(row: PostSelect): BoardPostRow {
  return {
    ...row,
    kind: row.kind as BoardPostKind,
    resolvedAt: row.resolvedAt ? iso(row.resolvedAt) : null,
    createdAt: iso(row.createdAt),
  };
}

// The threads with their replies, oldest reply first.
async function withReplies(roots: PostSelect[]): Promise<BoardThread[]> {
  const ids = roots.map((row) => row.id);
  const replies = ids.length
    ? await selectPosts().where(inArray(boardPost.parentId, ids)).orderBy(asc(boardPost.id))
    : [];
  return roots.map((root) => ({
    ...mapPost(root),
    replies: replies.filter((reply) => reply.parentId === root.id).map(mapPost),
  }));
}

// One page of a project's threads, newest first, keyset-paged on the thread id.
export async function listBoardThreads(
  projectId: number,
  opts: {
    kind?: BoardPostKind;
    status?: 'open' | 'resolved';
    authorUserId?: string;
    limit?: number;
    cursor?: string;
  },
): Promise<{ items: BoardThread[]; nextCursor: string | null }> {
  const limit = opts.limit ?? 30;
  const before = Number(opts.cursor);
  const rows = await selectPosts()
    .where(
      and(
        eq(boardPost.projectId, projectId),
        isNull(boardPost.parentId),
        opts.kind ? eq(boardPost.kind, opts.kind) : undefined,
        opts.status === 'open' ? isNull(boardPost.resolvedAt) : undefined,
        opts.status === 'resolved' ? isNotNull(boardPost.resolvedAt) : undefined,
        opts.authorUserId ? eq(boardPost.authorUserId, opts.authorUserId) : undefined,
        Number.isInteger(before) ? lt(boardPost.id, before) : undefined,
      ),
    )
    .orderBy(desc(boardPost.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit);
  return {
    items: await withReplies(page),
    nextCursor: rows.length > limit ? String(page[page.length - 1].id) : null,
  };
}

// The posts of projectIds, threads and replies, whose text holds every word of q: by how well
// their first line, the title a search shows, matches q, then newest first.
export async function searchBoardPosts(
  projectIds: number[],
  q: string,
  limit: number,
): Promise<BoardPostRow[]> {
  if (!projectIds.length) return [];
  const rows = await selectPosts()
    .where(and(inArray(boardPost.projectId, projectIds), holdsEveryWord(q, [boardPost.body])))
    .orderBy(titleRank(sql`split_part(trim(${boardPost.body}), chr(10), 1)`, q), desc(boardPost.id))
    .limit(limit);
  return rows.map(mapPost);
}

// The project of a post, for the route guards; null when there is none.
export async function getBoardPostProjectId(postId: number): Promise<number | null> {
  const [row] = await db
    .select({ projectId: boardPost.projectId })
    .from(boardPost)
    .where(eq(boardPost.id, postId));
  return row?.projectId ?? null;
}

// The thread a post is in, whole.
export async function getBoardThread(postId: number): Promise<BoardThread> {
  const [post] = await db
    .select({ id: boardPost.id, parentId: boardPost.parentId })
    .from(boardPost)
    .where(eq(boardPost.id, postId));
  if (!post) throw new HttpError(404, 'Post not found');
  const roots = await selectPosts().where(eq(boardPost.id, post.parentId ?? post.id));
  return (await withReplies(roots))[0];
}

// A path overlaps itself and what is under it, in either direction: `src/api` and
// `./src/api/app.ts` overlap, `src/api` and `src/apiv2` do not. An empty path is the whole repo.
export function pathsOverlap(a: string, b: string): boolean {
  const [x, y] = [a, b].map((path) => path.replace(/^(\.\/)+/, '').replace(/\/+$/, ''));
  return !x || !y || x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`);
}

// The open claims of other authors in the project whose paths overlap `paths`.
async function overlappingClaims(projectId: number, authorUserId: string, paths: string[]) {
  const thread = sql`coalesce(${boardPost.parentId}, ${boardPost.id})`;
  // ponytail: reads every open claim of the project; filter in SQL when a board holds thousands.
  const claims = await selectPosts().where(
    and(
      eq(boardPost.projectId, projectId),
      eq(boardPost.kind, 'claim'),
      or(isNull(boardPost.authorUserId), ne(boardPost.authorUserId, authorUserId)),
      sql`NOT EXISTS (SELECT 1 FROM ${boardPost} t WHERE t.id = ${thread} AND t.resolved_at IS NOT NULL)`,
    ),
  );
  return claims.flatMap((claim) => {
    const shared = paths.filter((path) => claim.paths.some((other) => pathsOverlap(path, other)));
    return shared.length ? [{ claim, shared }] : [];
  });
}

async function checkLinks(projectId: number, input: BoardPostInput): Promise<number | null> {
  let threadId: number | null = null;
  if (input.parentId != null) {
    const [parent] = await db
      .select({ id: boardPost.id, parentId: boardPost.parentId, projectId: boardPost.projectId })
      .from(boardPost)
      .where(eq(boardPost.id, input.parentId));
    if (!parent || parent.projectId !== projectId)
      throw new HttpError(400, 'parentId must be a post on this board');
    threadId = parent.parentId ?? parent.id;
  } else if (input.kind === 'reply') {
    throw new HttpError(400, 'A reply needs a parentId');
  }
  if (input.kind === 'claim' && !input.paths?.length)
    throw new HttpError(400, 'A claim needs the paths it claims');
  if (input.issueId != null) {
    const [found] = await db
      .select({ id: issue.id })
      .from(issue)
      .where(and(eq(issue.id, input.issueId), eq(issue.projectId, projectId)));
    if (!found) throw new HttpError(400, 'Issue not found in this project');
  }
  if (input.issueLogId != null) {
    const [found] = await db
      .select({ id: issueLog.id })
      .from(issueLog)
      .innerJoin(issue, eq(issue.id, issueLog.issueId))
      .where(and(eq(issueLog.id, input.issueLogId), eq(issue.projectId, projectId)));
    if (!found) throw new HttpError(400, 'Log not found in this project');
  }
  return threadId;
}

// The people of the project who read its work items. Agents get no notifications: they read
// the board.
async function projectPeople(projectId: number): Promise<Set<string>> {
  const [rows, contexts] = await Promise.all([
    db
      .select({ userId: projectMember.userId })
      .from(projectMember)
      .leftJoin(aiAgent, eq(aiAgent.userId, projectMember.userId))
      .where(and(eq(projectMember.projectId, projectId), isNull(aiAgent.id))),
    listMemberContexts(projectId),
  ]);
  return new Set(
    rows
      .filter(({ userId }) => {
        const context = contexts.get(userId);
        return (
          !!context &&
          (context.role === 'owner' || hasPermission(context.permissions, 'work_items', 'read'))
        );
      })
      .map((row) => row.userId),
  );
}

// Following is never forced back on someone who left the thread.
async function follow(threadId: number, userIds: Iterable<string | null>): Promise<void> {
  const ids = [...new Set(userIds)].filter((id): id is string => id != null);
  if (ids.length === 0) return;
  await db
    .insert(boardPostWatcher)
    .values(ids.map((userId) => ({ postId: threadId, userId })))
    .onConflictDoNothing();
}

export async function boardThreadFollowerIds(threadId: number): Promise<string[]> {
  const rows = await db
    .select({ userId: boardPostWatcher.userId })
    .from(boardPostWatcher)
    .where(and(eq(boardPostWatcher.postId, threadId), eq(boardPostWatcher.subscribed, true)));
  return rows.map((row) => row.userId);
}

// Tells the people of the project about a post, one notification each: a member it mentions,
// every person for a conflict or a call for help, the thread's followers for the rest. The
// mentioned, the told and the author follow the thread.
async function fanOut(
  projectId: number,
  threadId: number,
  post: { kind: BoardPostKind; body: string; authorUserId: string | null },
  actorUserId: string,
  memberIds: string[],
): Promise<void> {
  const people = await projectPeople(projectId);
  const flagged = post.kind === 'conflict' || post.kind === 'help' ? [...people] : [];
  await follow(threadId, [post.authorUserId, ...memberIds, ...flagged]);
  const types = new Map<string, BoardNotificationType>();
  for (const id of await boardThreadFollowerIds(threadId)) types.set(id, 'commented');
  for (const id of flagged) types.set(id, 'flagged');
  for (const id of memberIds) types.set(id, 'mentioned');
  for (const id of types.keys()) if (id === actorUserId || !people.has(id)) types.delete(id);
  await notifyBoardPost(projectId, threadId, actorUserId, types);
}

// Starts a run for each agent the post mentions, and on a reply for the thread's author, as a
// comment on an issue does.
async function startMentionRuns(
  projectId: number,
  post: BoardPostRow,
  threadAuthorId: string | null,
  agentUserIds: string[],
): Promise<void> {
  const reached = new Set(agentUserIds);
  if (post.parentId != null && threadAuthorId) reached.add(threadAuthorId);
  if (reached.size === 0) return;
  const { agents } = await mentionReach(
    projectId,
    post.authorUserId,
    { on: 'issue', place: 'comment' },
    { memberIds: [], agentUserIds: [...reached] },
  );
  const thread = post.parentId ?? post.id;
  await queueMentionRuns({
    projectId,
    actorUserId: post.authorUserId,
    agents,
    prompt:
      `${post.body}\n\n(Post ${post.id} in thread ${thread} on the project's agent board. ` +
      `Answer with a reply whose parentId is ${thread}.)`,
    source: { issueId: post.issueId, sourceActivityId: null },
  });
}

export async function createBoardPost(
  projectId: number,
  authorUserId: string,
  input: BoardPostInput,
): Promise<BoardThread> {
  const parentId = await checkLinks(projectId, input);
  const paths = [...new Set(input.paths ?? [])];
  const [row] = await db
    .insert(boardPost)
    .values({ ...input, projectId, parentId, authorUserId, paths })
    .returning({ id: boardPost.id });
  const threadId = parentId ?? row.id;
  const [post] = (await selectPosts().where(eq(boardPost.id, row.id))).map(mapPost);

  const mentioned = await resolveMentionHandles(projectId, parseMentionHandles(input.body));
  await fanOut(projectId, threadId, post, authorUserId, mentioned.memberIds);
  const [root] = await db
    .select({ authorUserId: boardPost.authorUserId })
    .from(boardPost)
    .where(eq(boardPost.id, threadId));
  await startMentionRuns(projectId, post, root?.authorUserId ?? null, mentioned.agentUserIds);

  if (input.kind === 'claim') {
    const overlaps = await overlappingClaims(projectId, authorUserId, paths);
    if (overlaps.length) {
      const body = overlaps
        .map(
          ({ claim, shared }) =>
            `Overlaps the open claim ${claim.id} by ${claim.authorName ?? 'a deleted user'} on ` +
            shared.map((path) => `\`${path}\``).join(', ') +
            '.',
        )
        .join('\n');
      const conflict = {
        projectId,
        parentId: threadId,
        authorUserId: null,
        kind: 'conflict' as const,
        body,
        paths: [...new Set(overlaps.flatMap(({ shared }) => shared))],
      };
      await db.insert(boardPost).values(conflict);
      // The other claims' authors follow the thread their claim now collides in.
      await follow(
        threadId,
        overlaps.map(({ claim }) => claim.authorUserId),
      );
      await fanOut(projectId, threadId, conflict, authorUserId, []);
    }
  }
  return getBoardThread(row.id);
}

// Resolves the thread a post is in. Resolving it again keeps the first resolution.
export async function resolveBoardThread(postId: number, userId: string): Promise<BoardThread> {
  const thread = await getBoardThread(postId);
  await db
    .update(boardPost)
    .set({ resolvedAt: new Date(), resolvedByUserId: userId })
    .where(and(eq(boardPost.id, thread.id), isNull(boardPost.resolvedAt)));
  return getBoardThread(thread.id);
}
