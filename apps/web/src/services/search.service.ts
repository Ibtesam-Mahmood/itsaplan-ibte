import { useQuery } from '@tanstack/react-query';
import { searchWorkspace, type SearchHitType } from '@/lib/api/endpoints/search';
import { qk } from '@/services/queryKeys';

export function useWorkspaceSearchQuery(
  workspaceId: number | null,
  q: string,
  types?: SearchHitType[],
) {
  const term = q.trim();
  return useQuery({
    queryKey: qk.workspaceSearch(workspaceId ?? 0, term, types?.join(',') ?? ''),
    queryFn: () => searchWorkspace(workspaceId!, term, types),
    enabled: workspaceId !== null && term.length > 0,
  });
}
