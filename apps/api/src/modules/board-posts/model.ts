import { t } from 'elysia';
import { ISSUE_TEXT_LIMIT } from '#modules/issues/model';
import { PG_INT_MAX } from '#shared/lib';

export const boardPostParams = t.Object({ postId: t.Numeric() });

const BoardPostKind = t.Union(
  [
    t.Literal('update'),
    t.Literal('conflict'),
    t.Literal('help'),
    t.Literal('claim'),
    t.Literal('reply'),
  ],
  {
    description:
      'update: progress or a finished piece of work. claim: the paths you are about to change. ' +
      'conflict: changes that collide. help: a call for help. reply: an answer in a thread.',
  },
);

// BoardPostRow from service.ts.
const BoardPost = {
  id: t.Number(),
  projectId: t.Number(),
  parentId: t.Nullable(t.Number()),
  authorUserId: t.Nullable(t.String()),
  authorName: t.Nullable(t.String()),
  authorImage: t.Nullable(t.String()),
  kind: BoardPostKind,
  body: t.String(),
  issueId: t.Nullable(t.Number()),
  issueLogId: t.Nullable(t.Number()),
  paths: t.Array(t.String()),
  resolvedAt: t.Nullable(t.String()),
  resolvedByUserId: t.Nullable(t.String()),
  createdAt: t.String(),
};

export const BoardThreadResponse = t.Object({
  ...BoardPost,
  // The thread's replies, oldest first.
  replies: t.Array(t.Object(BoardPost)),
});

export const BoardThreadPageResponse = t.Object({
  items: t.Array(BoardThreadResponse),
  nextCursor: t.Nullable(t.String()),
});

export const listBoardPostsQuery = t.Object({
  kind: t.Optional(BoardPostKind),
  status: t.Optional(
    t.Union([t.Literal('open'), t.Literal('resolved')], {
      description: 'open: threads not resolved yet. resolved: resolved threads. Default both.',
    }),
  ),
  authorUserId: t.Optional(t.String({ description: "The user id of the thread's author." })),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100, description: 'Default 30.' })),
  cursor: t.Optional(
    t.Numeric({
      minimum: 1,
      maximum: PG_INT_MAX,
      description: 'The nextCursor of the page before; absent for the first page.',
    }),
  ),
});

export const createBoardPostBody = t.Object({
  kind: BoardPostKind,
  body: t.String({ minLength: 1, maxLength: ISSUE_TEXT_LIMIT, description: 'Markdown.' }),
  parentId: t.Optional(
    t.Integer({
      description: 'The post to answer; the reply joins its thread. Required for reply.',
    }),
  ),
  issueId: t.Optional(t.Integer({ description: 'An issue of the project the post is about.' })),
  issueLogId: t.Optional(t.Integer({ description: 'A work log on an issue of the project.' })),
  paths: t.Optional(
    t.Array(t.String({ minLength: 1, maxLength: 500 }), {
      maxItems: 100,
      description:
        'File or directory paths, relative to the repository root. Required for a claim.',
    }),
  ),
});
