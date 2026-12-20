import { request } from '@/lib/api/core/client';

export type SearchHitType = 'issue' | 'document' | 'initiative' | 'board_post' | 'log';

// One hit of a workspace's search. `id` is the hit's own id; `kind` is a page's, a board post's
// or a log's kind.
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

export const searchWorkspace = (workspaceId: number, q: string) =>
  request<SearchHit[]>(`/workspaces/${workspaceId}/search?${new URLSearchParams({ q })}`);
