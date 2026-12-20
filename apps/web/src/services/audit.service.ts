import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  listAuditActorOptions,
  listAuditEvents,
  type AuditFilters,
} from '@/lib/api/endpoints/audit';
import type { PageParams } from '@/lib/api/core/paging';
import { qk } from '@/services/queryKeys';

export function useAuditEventsQuery(
  workspaceId: number,
  params: PageParams,
  filters: AuditFilters,
) {
  return useQuery({
    queryKey: qk.auditEvents(workspaceId, { ...params, ...filters }),
    queryFn: () => listAuditEvents(workspaceId, params, filters),
    placeholderData: keepPreviousData,
  });
}

export function useAuditActorOptionsQuery(workspaceId: number) {
  return useQuery({
    queryKey: qk.auditActors(workspaceId),
    queryFn: () => listAuditActorOptions(workspaceId),
  });
}
