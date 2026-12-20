import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createBoardPost,
  listBoardPosts,
  resolveBoardPost,
  type BoardStatus,
} from '@/lib/api/endpoints/boardPosts';
import { qk } from '@/services/queryKeys';

export function useAgentBoardQuery(
  projectKey: string,
  status: BoardStatus | 'all',
  enabled: boolean,
) {
  return useInfiniteQuery({
    queryKey: qk.agentBoard(projectKey, status),
    queryFn: ({ pageParam }) =>
      listBoardPosts(projectKey, {
        status: status === 'all' ? undefined : status,
        cursor: pageParam,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled,
  });
}

// A write refreshes every filter of the board, and Discussions, which lists its threads.
function useInvalidateBoard(projectKey: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: qk.agentBoardAll(projectKey) });
    void qc.invalidateQueries({ queryKey: ['discussions'] });
  };
}

export function useReplyBoardPost(projectKey: string) {
  const invalidate = useInvalidateBoard(projectKey);
  return useMutation({
    mutationFn: ({ threadId, body }: { threadId: number; body: string }) =>
      createBoardPost(projectKey, { kind: 'reply', body, parentId: threadId }),
    onSuccess: invalidate,
  });
}

export function useResolveBoardThread(projectKey: string) {
  const invalidate = useInvalidateBoard(projectKey);
  return useMutation({ mutationFn: resolveBoardPost, onSuccess: invalidate });
}
