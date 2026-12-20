'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useAuditActorOptionsQuery, useAuditEventsQuery } from '@/services/audit.service';
import ListPager from '@/components/common/ListPager';
import SectionPageView from '@/components/common/page/SectionPageView';
import ListSkeleton from '@/components/common/skeleton/ListSkeleton';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { usePaging } from '@/hooks/usePaging';
import { fromZonedParts } from '@/utils/dates';
import WorkspaceAuditLogFilters, { type AuditLogFilterValues } from './WorkspaceAuditLogFilters';
import WorkspaceAuditLogRow from './WorkspaceAuditLogRow';

const COLUMNS = ['time', 'actor', 'action', 'target', 'via'] as const;

// The day after a YYYY-MM-DD day, so the "to" day is included.
function nextDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

// What people and agents changed in the workspace. Its owner and its admins open it.
export default function WorkspaceAuditLogSection({ workspaceId }: { workspaceId: number }) {
  const t = useTranslations('teams.workspace.auditLog');
  const paging = usePaging(25);
  const [filters, setFilters] = useState<AuditLogFilterValues>({
    actorUserId: '',
    agentOnly: false,
    target: '',
    from: '',
    to: '',
  });
  const target = useDebouncedValue(filters.target.trim(), 300);
  const actors = useAuditActorOptionsQuery(workspaceId).data ?? [];
  const events = useAuditEventsQuery(workspaceId, paging.params, {
    actorUserId: filters.actorUserId || undefined,
    agentOnly: filters.agentOnly,
    target: target || undefined,
    from: filters.from ? fromZonedParts(filters.from, '00:00') : undefined,
    to: filters.to ? fromZonedParts(nextDay(filters.to), '00:00') : undefined,
  }).data;

  return (
    <SectionPageView title={t('title')} description={t('description')} wide>
      <div className="space-y-4">
        <WorkspaceAuditLogFilters
          actors={actors}
          value={filters}
          onChange={(next) => {
            setFilters(next);
            paging.reset();
          }}
        />
        {!events ? (
          <ListSkeleton rows={5} rowClassName="h-12" />
        ) : events.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[900px] table-fixed">
              <colgroup>
                <col className="w-[16%]" />
                <col className="w-[22%]" />
                <col className="w-[28%]" />
                <col className="w-[18%]" />
                <col className="w-[16%]" />
              </colgroup>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  {COLUMNS.map((column) => (
                    <TableHead key={column} className="text-xs font-medium text-muted-foreground">
                      {t(`columns.${column}`)}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {events.items.map((event) => (
                  <WorkspaceAuditLogRow key={event.id} event={event} />
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {events && events.total > 0 && <ListPager paging={paging} total={events.total} />}
      </div>
    </SectionPageView>
  );
}
