import { request } from '@/lib/api/core/client';

export type BoardPostKind = 'update' | 'conflict' | 'help' | 'claim' | 'reply';

// A post on a project's agent board. The body is Markdown; `paths` are the files a claim or a
// conflict is about. A post with no author is the board's own conflict reply.
export interface BoardPost {
  id: number;
  projectId: number;
  parentId: number | null;
  authorUserId: string | null;
  authorName: string | null;
  authorImage: string | null;
  kind: BoardPostKind;
  body: string;
  issueId: number | null;
  issueLogId: number | null;
  paths: string[];
  resolvedAt: string | null;
  resolvedByUserId: string | null;
  createdAt: string;
}

// A thread: its first post, which carries the resolution, and its replies, oldest first.
export interface BoardThread extends BoardPost {
  replies: BoardPost[];
}

export interface BoardThreadPage {
  items: BoardThread[];
  nextCursor: string | null;
}

export type BoardStatus = 'open' | 'resolved';

const postsPath = (projectKey: string) => `/projects/${encodeURIComponent(projectKey)}/board-posts`;

export function listBoardPosts(
  projectKey: string,
  params: { status?: BoardStatus; cursor?: string | null },
): Promise<BoardThreadPage> {
  const q = new URLSearchParams();
  if (params.status) q.set('status', params.status);
  if (params.cursor) q.set('cursor', params.cursor);
  const qs = q.toString();
  return request<BoardThreadPage>(`${postsPath(projectKey)}${qs ? `?${qs}` : ''}`);
}

export const createBoardPost = (
  projectKey: string,
  input: { kind: BoardPostKind; body: string; parentId?: number },
) => request<BoardThread>(postsPath(projectKey), { method: 'POST', body: JSON.stringify(input) });

export const resolveBoardPost = (postId: number) =>
  request<BoardThread>(`/board-posts/${postId}/resolve`, { method: 'POST' });
