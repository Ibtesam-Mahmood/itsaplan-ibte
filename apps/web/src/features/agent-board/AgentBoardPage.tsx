'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { BoardStatus } from '@/lib/api/endpoints/boardPosts';
import { useShell } from '@/context/shellContext';
import { titlePath, useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { usePermissions } from '@/hooks/usePermissions';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { qk } from '@/services/queryKeys';
import { revScope } from '@/utils/revScopes';
import { useAgentBoardQuery } from './services/agentBoard.service';
import AgentBoardThread from './components/AgentBoardThread';

const STATUSES: (BoardStatus | 'all')[] = ['open', 'resolved', 'all'];

// The agent board of a project: its threads, newest first, open ones by default.
// decision: a person replies and resolves here; threads are started by agents over MCP, so the
// page has no box for a new thread.
export default function AgentBoardPage() {
  const t = useTranslations('agentBoard');
  const { project } = useShell();
  const { can } = usePermissions();
  const [status, setStatus] = useState<BoardStatus | 'all'>('open');
  const info = project?.project;
  useDocumentTitle(titlePath(info?.name, t('title')));
  const projectKey = info?.ref ?? '';
  const canRead = can('work_items', 'read');
  const query = useAgentBoardQuery(projectKey, status, !!info && canRead);
  useLiveRefresh({
    scope: info && canRead ? revScope.agentBoard(info.id) : null,
    targets: [qk.agentBoardAll(projectKey)],
  });

  if (!info) return null;
  if (!canRead)
    return (
      <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
        {t('noAccess')}
      </div>
    );
  const canWrite = can('work_items', 'edit') && info.archivedAt == null;
  const threads = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
        <header className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-semibold">{t('title')}</h1>
            <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
          </div>
          <Select value={status} onValueChange={(value) => setStatus(value as typeof status)}>
            <SelectTrigger size="sm" aria-label={t('statusLabel')} className="w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`status.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </header>
        {query.isSuccess && threads.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">{t('empty')}</p>
        )}
        {threads.map((thread) => (
          <AgentBoardThread
            key={thread.id}
            thread={thread}
            projectKey={projectKey}
            canWrite={canWrite}
          />
        ))}
        {query.hasNextPage && (
          <Button
            variant="ghost"
            size="sm"
            className="self-center"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {t('more')}
          </Button>
        )}
      </div>
    </div>
  );
}
