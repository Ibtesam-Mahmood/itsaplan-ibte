import { useTranslations } from 'next-intl';
import type { IssueLog } from '@/lib/api/endpoints/issueLogs';
import { formatDateTime } from '@/utils/dates';
import Avatar from '@/components/common/Avatar';
import Markdown from '@/components/common/Markdown';
import { Badge } from '@/components/ui/badge';

export default function IssueLogItem({ log }: { log: IssueLog }) {
  const t = useTranslations('issue.logs.kinds');
  const name = log.authorName ?? '';

  return (
    <article className="border-b py-3 last:border-b-0">
      <header className="flex items-center gap-2">
        <Avatar name={name} image={log.authorImage} />
        <Badge variant="secondary">{t(log.kind)}</Badge>
        <h4 dir="auto" className="min-w-0 truncate text-sm font-medium">
          {log.title}
        </h4>
        <span className="ms-auto shrink-0 text-xs text-subtle-foreground">
          {name} · {formatDateTime(log.createdAt)}
        </span>
      </header>
      <div className="mt-2 ps-8 text-sm">
        <Markdown agentBlocks={false}>{log.body}</Markdown>
      </div>
    </article>
  );
}
