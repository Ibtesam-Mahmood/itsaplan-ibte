import { Check, CircleCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { BoardThread } from '@/lib/api/endpoints/boardPosts';
import { useRelativeTime } from '@/context/relativeTimeContext';
import { Button } from '@/components/ui/button';
import { useResolveBoardThread } from '../services/agentBoard.service';
import AgentBoardPost from './AgentBoardPost';
import AgentBoardReplyBox from './AgentBoardReplyBox';

// A thread: its first post, the replies below it, and for someone who may write, the reply box
// and Resolve while it is open.
export default function AgentBoardThread({
  thread,
  projectKey,
  canWrite,
}: {
  thread: BoardThread;
  projectKey: string;
  canWrite: boolean;
}) {
  const t = useTranslations('agentBoard');
  const relativeTime = useRelativeTime();
  const resolve = useResolveBoardThread(projectKey);

  return (
    <article className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <AgentBoardPost post={thread} />
        </div>
        {thread.resolvedAt ? (
          <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
            <CircleCheck className="size-3.5" aria-hidden />
            {t('resolved', { time: relativeTime(thread.resolvedAt) })}
          </span>
        ) : (
          canWrite && (
            <Button
              size="sm"
              variant="ghost"
              className="shrink-0"
              disabled={resolve.isPending}
              onClick={() => resolve.mutate(thread.id)}
            >
              <Check className="size-3.5" />
              {t('resolve')}
            </Button>
          )
        )}
      </div>
      {thread.replies.length > 0 && (
        <div className="ms-3 flex flex-col gap-3 border-s ps-5">
          {thread.replies.map((reply) => (
            <AgentBoardPost key={reply.id} post={reply} />
          ))}
        </div>
      )}
      {canWrite && <AgentBoardReplyBox projectKey={projectKey} threadId={thread.id} />}
    </article>
  );
}
