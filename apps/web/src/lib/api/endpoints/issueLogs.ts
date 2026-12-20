import { request } from '@/lib/api/core/client';

export type IssueLogKind = 'dev' | 'review' | 'other';

// A typed write-up of work on an issue, by a member or an agent. The body is Markdown.
export interface IssueLog {
  id: number;
  issueId: number;
  authorUserId: string | null;
  authorName: string | null;
  authorImage: string | null;
  kind: IssueLogKind;
  title: string;
  body: string;
  agentRunId: number | null;
  labelIds: number[];
  createdAt: string;
}

export const listIssueLogs = (issueId: number) => request<IssueLog[]>(`/issues/${issueId}/logs`);
