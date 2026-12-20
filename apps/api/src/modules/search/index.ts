import { Elysia } from 'elysia';
import { requireUser } from '#shared/access';
import { authContext } from '#shared/auth-context';
import { requiresPermission } from '#shared/guards';
import { errors } from '#shared/responses';
import { mcpTool } from '#mcp/generate';
import { workspaceParams } from '#modules/workspaces/model';
import { SearchHitListResponse, searchQuery } from './model';
import { searchWorkspace, type SearchHitType } from './service';
import { valueList } from '#shared/schemas';

// decision: a workspace the caller reaches nothing in answers an empty list, as the Docs search
// of a workspace does, not 403. Each hit is filtered by the read permission of its own list route.
export const searchRoutes = new Elysia({ name: 'search', detail: { tags: ['Search'] } })
  .use(authContext)
  .get(
    '/workspaces/:workspaceId/search',
    ({ params, user, query, request }) =>
      searchWorkspace(
        params.workspaceId,
        requireUser(user),
        query.q,
        request,
        valueList(query.types) as SearchHitType[] | undefined,
      ),
    {
      params: workspaceParams,
      query: searchQuery,
      response: { 200: SearchHitListResponse, ...errors(400, 401) },
      detail: {
        summary: 'Search a workspace',
        description:
          'Search by text the issues, documents (artifacts included), initiatives, agent board ' +
          'posts and work logs of a workspace that you can open, in one ranked list. Each hit ' +
          'has a type. Use it to find context before you start work. A title equal to q comes ' +
          'first, then one starting with it, then one holding it; at most 10 hits a type, 30 in ' +
          'all.',
        ...requiresPermission(['work_items', 'read']),
        ...mcpTool('search'),
      },
    },
  );
