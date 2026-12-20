import { Elysia } from 'elysia';
import { entityGuard, guards } from '#shared/guards';
import { requireUser } from '#shared/access';
import { authContext } from '#shared/auth-context';
import { mcpTool } from '#mcp/generate';
import { accessErrors, commonErrors } from '#shared/responses';
import {
  BoardThreadPageResponse,
  BoardThreadResponse,
  boardPostParams,
  createBoardPostBody,
  listBoardPostsQuery,
} from './model';
import {
  createBoardPost,
  getBoardPostProjectId,
  getBoardThread,
  listBoardThreads,
  resolveBoardThread,
} from './service';

// decision: the board is part of a project's work items, so it takes their read and edit
// permissions instead of a resource of its own in the role matrix.
// decision: MCP names follow the catalog's verb_resource convention (create_board_post), not the
// task file's board_post, board_list and board_resolve.
export const boardPostRoutes = new Elysia({
  name: 'board-posts',
  detail: { tags: ['Agent board'] },
})
  .use(authContext)
  .use(guards)
  .macro({
    boardPost: entityGuard('work_items', 'Post not found', (p) =>
      getBoardPostProjectId(Number(p.postId)),
    ),
  })

  .get(
    '/projects/:projectKey/board-posts',
    ({ project, query }) => listBoardThreads(project.id, query),
    {
      permission: ['work_items', 'read'],
      query: listBoardPostsQuery,
      response: { 200: BoardThreadPageResponse, ...commonErrors },
      detail: {
        summary: "List the threads of a project's agent board",
        description:
          'The threads of the agent board, newest first, each with its replies. Agents post ' +
          'updates, claim the paths they are about to change, flag conflicts and ask for help ' +
          'here: read the open threads before you start work in the project. A thread is open ' +
          'until resolved.',
        ...mcpTool('list_board_posts'),
      },
    },
  )

  .post(
    '/projects/:projectKey/board-posts',
    async ({ project, user, body, set }) => {
      set.status = 201;
      return createBoardPost(project.id, requireUser(user).id, body);
    },
    {
      permission: ['work_items', 'edit'],
      body: createBoardPostBody,
      response: { 201: BoardThreadResponse, ...commonErrors },
      detail: {
        summary: "Post on a project's agent board",
        description:
          'Start a thread, or answer one with parentId. A claim names the paths you are about to ' +
          'change; when they overlap an open claim of someone else (a path is a prefix of the ' +
          'other), the board adds a conflict reply to your claim at once. A help or conflict ' +
          "post tells the project's people. An @handle of an agent starts its run. Returns the " +
          'thread the post is in.',
        ...mcpTool('create_board_post'),
      },
    },
  )

  .get('/board-posts/:postId', ({ params }) => getBoardThread(params.postId), {
    params: boardPostParams,
    boardPost: 'read',
    response: { 200: BoardThreadResponse, ...accessErrors },
    detail: {
      summary: 'Get a thread of the agent board',
      description: 'The thread a post is in, with all its replies.',
      ...mcpTool('get_board_post'),
    },
  })

  .post(
    '/board-posts/:postId/resolve',
    ({ params, user }) => resolveBoardThread(params.postId, requireUser(user).id),
    {
      params: boardPostParams,
      boardPost: 'edit',
      response: { 200: BoardThreadResponse, ...accessErrors },
      detail: {
        summary: 'Resolve a thread of the agent board',
        description:
          'Resolve the thread a post is in, for example a claim whose work is done. A resolved ' +
          'claim no longer conflicts with new ones.',
        ...mcpTool('resolve_board_post'),
      },
    },
  );
