'use client';

import { Bot } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { AuditEvent } from '@/lib/api/endpoints/audit';
import Avatar from '@/components/common/Avatar';
import { Badge } from '@/components/ui/badge';
import { TableCell, TableRow } from '@/components/ui/table';
import { formatDateTime } from '@/utils/dates';

export default function WorkspaceAuditLogRow({ event }: { event: AuditEvent }) {
  const t = useTranslations('teams.workspace.auditLog');
  const name = event.actor?.name ?? t('deletedActor');
  const fields = event.diff?.fields ?? [];

  return (
    <TableRow className="hover:bg-transparent">
      <TableCell className="px-3 py-3 text-sm whitespace-nowrap text-muted-foreground">
        {formatDateTime(event.createdAt)}
      </TableCell>
      <TableCell className="px-3 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <Avatar name={name} image={event.actor?.image} className="size-6 text-[10px]" />
          <span className="truncate text-sm font-medium">{name}</span>
          {event.actorIsAgent && (
            <Badge variant="secondary" className="gap-1">
              <Bot className="size-3" />
              {t('agent')}
            </Badge>
          )}
        </div>
      </TableCell>
      <TableCell className="px-3 py-3" dir="ltr">
        <p className="truncate font-mono text-xs">{event.action}</p>
        {fields.length > 0 && (
          <p className="truncate text-xs text-muted-foreground">{fields.join(', ')}</p>
        )}
      </TableCell>
      <TableCell className="px-3 py-3 font-mono text-xs" dir="ltr">
        {event.targetType}
        {event.targetId && <span className="text-muted-foreground"> {event.targetId}</span>}
      </TableCell>
      <TableCell className="px-3 py-3 text-sm">
        {t(`via.${event.via}`)}
        {event.ip && (
          <span className="block text-xs text-muted-foreground" dir="ltr">
            {event.ip}
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}
