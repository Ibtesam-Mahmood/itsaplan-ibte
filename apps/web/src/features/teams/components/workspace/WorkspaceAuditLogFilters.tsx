'use client';

import { useTranslations } from 'next-intl';
import type { AuditActor } from '@/lib/api/endpoints/audit';
import SearchInput from '@/components/common/SearchInput';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';

export interface AuditLogFilterValues {
  actorUserId: string;
  agentOnly: boolean;
  target: string;
  // Days as YYYY-MM-DD, both included.
  from: string;
  to: string;
}

const ANYONE = 'anyone';

export default function WorkspaceAuditLogFilters({
  actors,
  value,
  onChange,
}: {
  actors: AuditActor[];
  value: AuditLogFilterValues;
  onChange: (next: AuditLogFilterValues) => void;
}) {
  const t = useTranslations('teams.workspace.auditLog.filters');
  const set = (patch: Partial<AuditLogFilterValues>) => onChange({ ...value, ...patch });

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Select
        value={value.actorUserId || ANYONE}
        onValueChange={(next) => set({ actorUserId: next === ANYONE ? '' : next })}
      >
        <SelectTrigger className="w-48" aria-label={t('actor')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANYONE}>{t('anyone')}</SelectItem>
          {actors.map((actor) => (
            <SelectItem key={actor.id} value={actor.id}>
              {actor.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <SearchInput
        value={value.target}
        onChange={(target) => set({ target })}
        placeholder={t('target')}
        className="w-56"
      />
      <Label className="gap-2 text-sm font-normal">
        {t('from')}
        <Input
          type="date"
          value={value.from}
          max={value.to || undefined}
          onChange={(e) => set({ from: e.target.value })}
          className="w-40"
        />
      </Label>
      <Label className="gap-2 text-sm font-normal">
        {t('to')}
        <Input
          type="date"
          value={value.to}
          min={value.from || undefined}
          onChange={(e) => set({ to: e.target.value })}
          className="w-40"
        />
      </Label>
      <Label className="gap-2 text-sm font-normal">
        <Switch checked={value.agentOnly} onCheckedChange={(agentOnly) => set({ agentOnly })} />
        {t('agentOnly')}
      </Label>
    </div>
  );
}
