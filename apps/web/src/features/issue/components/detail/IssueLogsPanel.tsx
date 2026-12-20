import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { IssueLogKind } from '@/lib/api/endpoints/issueLogs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useIssueLogsQuery } from '../../services/logs.service';
import IssueLogItem from './IssueLogItem';

const KINDS: IssueLogKind[] = ['dev', 'review', 'other'];

// The typed logs written on the issue, newest first, filtered by kind in the browser:
// the tab's count needs the whole list anyway.
export default function IssueLogsPanel({
  issueId,
  emptyText,
}: {
  issueId: number;
  emptyText: string;
}) {
  const t = useTranslations('issue.logs');
  const [kind, setKind] = useState<IssueLogKind | 'all'>('all');
  const logs = (useIssueLogsQuery(issueId).data ?? []).filter(
    (log) => kind === 'all' || log.kind === kind,
  );

  return (
    <section>
      <Select value={kind} onValueChange={(value) => setKind(value as IssueLogKind | 'all')}>
        <SelectTrigger size="sm" aria-label={t('kind')} className="w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t('allKinds')}</SelectItem>
          {KINDS.map((k) => (
            <SelectItem key={k} value={k}>
              {t(`kinds.${k}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {logs.length === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">{emptyText}</p>
      ) : (
        logs.map((log) => <IssueLogItem key={log.id} log={log} />)
      )}
    </section>
  );
}
