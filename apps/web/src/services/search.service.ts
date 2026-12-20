import { useQuery } from '@tanstack/react-query';
import { searchWorkspace } from '@/lib/api/endpoints/search';
import { qk } from '@/services/queryKeys';

export function useWorkspaceSearchQuery(workspaceId: number | null, q: string) {
  const term = q.trim();
  return useQuery({
    queryKey: qk.workspaceSearch(workspaceId ?? 0, term),
    queryFn: () => searchWorkspace(workspaceId!, term),
    enabled: workspaceId !== null && term.length > 0,
  });
}
