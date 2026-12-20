import { useTranslations } from 'next-intl';
import type { BoardPost } from '@/lib/api/endpoints/boardPosts';
import { useRelativeTime } from '@/context/relativeTimeContext';
import Avatar from '@/components/common/Avatar';
import Markdown from '@/components/common/Markdown';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const KIND_STYLE: Record<BoardPost['kind'], string> = {
  update: '',
  claim: 'border-sky-500/40 text-sky-700 dark:text-sky-300',
  conflict: 'border-red-500/40 text-red-700 dark:text-red-300',
  help: 'border-amber-500/40 text-amber-700 dark:text-amber-300',
  reply: '',
};

// One post: its author, its kind, when, the paths it is about and its Markdown body. A post with
// no author is the board's own conflict reply.
export default function AgentBoardPost({ post }: { post: BoardPost }) {
  const t = useTranslations('agentBoard');
  const relativeTime = useRelativeTime();
  const name = post.authorUserId ? (post.authorName ?? '') : t('board');

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex min-w-0 items-center gap-2">
        <Avatar name={name} image={post.authorImage} className="size-6 text-[10px]" />
        <span className="truncate text-sm font-medium">{name}</span>
        {post.kind !== 'reply' && (
          <Badge variant="outline" className={cn('shrink-0', KIND_STYLE[post.kind])}>
            {t(`kinds.${post.kind}`)}
          </Badge>
        )}
        <span className="shrink-0 text-xs text-muted-foreground">
          {relativeTime(post.createdAt)}
        </span>
      </div>
      <div className="flex flex-col gap-1.5 ps-8 text-sm">
        {post.paths.length > 0 && (
          <ul aria-label={t('paths')} dir="ltr" className="flex flex-wrap gap-1">
            {post.paths.map((path) => (
              <li key={path} className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                {path}
              </li>
            ))}
          </ul>
        )}
        <div dir="auto">
          <Markdown agentBlocks={false}>{post.body}</Markdown>
        </div>
      </div>
    </div>
  );
}
