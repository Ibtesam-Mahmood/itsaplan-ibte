'use client';

import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { DOCUMENT_PROPERTY_TYPES, type DocumentPropertyType } from '@/lib/api/endpoints/documents';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import SettingsIconButton from '../SettingsIconButton';

// One property as the form holds it; `options` is the comma-separated choices of a select.
export interface PropertyDraft {
  key: string;
  label: string;
  type: DocumentPropertyType;
  options: string;
}

export default function SettingsDocumentPropertyRow({
  row,
  editable,
  onChange,
  onRemove,
}: {
  row: PropertyDraft;
  editable: boolean;
  onChange: (row: PropertyDraft) => void;
  onRemove: () => void;
}) {
  const t = useTranslations('settings.documentProperties');
  if (!editable) {
    return (
      <p className="text-sm">
        <span dir="auto">{row.label}</span>{' '}
        <span className="text-muted-foreground" dir="ltr">
          {row.key} · {t(`types.${row.type}`)}
          {row.options && ` · ${row.options}`}
        </span>
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        className="h-8 w-40"
        aria-label={t('label')}
        placeholder={t('label')}
        dir="auto"
        value={row.label}
        onChange={(event) => onChange({ ...row, label: event.target.value })}
      />
      <Input
        className="h-8 w-36 font-mono text-xs"
        aria-label={t('key')}
        placeholder={t('key')}
        dir="ltr"
        value={row.key}
        onChange={(event) => onChange({ ...row, key: event.target.value })}
      />
      <Select
        value={row.type}
        onValueChange={(type) => onChange({ ...row, type: type as DocumentPropertyType })}
      >
        <SelectTrigger size="sm" className="w-28" aria-label={t('type')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {DOCUMENT_PROPERTY_TYPES.map((type) => (
            <SelectItem key={type} value={type}>
              {t(`types.${type}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {row.type === 'select' && (
        <Input
          className="h-8 w-56"
          aria-label={t('options')}
          placeholder={t('options')}
          dir="auto"
          value={row.options}
          onChange={(event) => onChange({ ...row, options: event.target.value })}
        />
      )}
      <SettingsIconButton title={t('remove')} destructive onClick={onRemove}>
        <X />
      </SettingsIconButton>
    </div>
  );
}
