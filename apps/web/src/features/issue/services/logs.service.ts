import { useQuery } from '@tanstack/react-query';
import { listIssueLogs } from '@/lib/api/endpoints/issueLogs';
import { qk } from '@/services/queryKeys';

export function useIssueLogsQuery(issueId: number) {
  return useQuery({ queryKey: qk.issueLogs(issueId), queryFn: () => listIssueLogs(issueId) });
}
