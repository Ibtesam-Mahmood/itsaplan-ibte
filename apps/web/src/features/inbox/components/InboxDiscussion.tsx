'use client';

import type { DiscussionRef } from '@/lib/api/endpoints/discussions';
import DiscussionThread from '@/components/common/discussion/DiscussionThread';
import { useDiscussionQuery } from '@/services/discussions.service';

// A notification about a comment on an initiative, or about a thread of a project's agent board,
// opens that discussion.
export default function InboxDiscussion({
  discussionRef,
  workspaceId,
}: {
  discussionRef: DiscussionRef;
  workspaceId: number;
}) {
  const discussion = useDiscussionQuery(discussionRef).data;
  if (!discussion) return null;
  return <DiscussionThread discussion={discussion} workspaceId={workspaceId} />;
}
