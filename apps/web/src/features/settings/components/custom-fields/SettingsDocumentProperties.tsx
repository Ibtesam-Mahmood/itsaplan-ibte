'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { DOCUMENT_KINDS, type DocumentKind } from '@/lib/api/endpoints/documents';
import {
  useDocumentPropertiesQuery,
  useReplaceDocumentProperties,
} from '@/services/documents.service';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useSettingsCan } from '../../context/settingsPermission';
import SettingsDocumentPropertyRow, { type PropertyDraft } from './SettingsDocumentPropertyRow';

const KINDS = DOCUMENT_KINDS.filter((kind) => kind !== 'artifact');

// The properties each kind of Docs page carries in the project. Saving replaces the kind's list.
export default function SettingsDocumentProperties({ projectKey }: { projectKey: string }) {
  const t = useTranslations('settings.documentProperties');
  const tDocs = useTranslations('documents.properties');
  const can = useSettingsCan();
  const editable = can('edit');
  const query = useDocumentPropertiesQuery(projectKey);
  const replace = useReplaceDocumentProperties(projectKey);
  const [kind, setKind] = useState<DocumentKind>('report');
  const [draft, setDraft] = useState<PropertyDraft[] | null>(null);
  // The section needs the project's Docs.
  if (query.isError) return null;

  const rows =
    draft ??
    (query.data ?? [])
      .filter((property) => property.kind === kind)
      .map(({ key, label, type, options }) => ({ key, label, type, options: options.join(', ') }));
  const update = (index: number, row: PropertyDraft) =>
    setDraft(rows.map((one, at) => (at === index ? row : one)));
  const remove = (index: number) => setDraft(rows.filter((_, at) => at !== index));

  const save = async () => {
    await replace.mutateAsync({
      kind,
      properties: rows.map((row) => ({
        key: row.key.trim(),
        label: row.label.trim(),
        type: row.type,
        options:
          row.type === 'select'
            ? row.options
                .split(',')
                .map((option) => option.trim())
                .filter(Boolean)
            : undefined,
      })),
    });
    setDraft(null);
    toast.success(t('saved'));
  };

  return (
    <section className="mt-10 space-y-3">
      <div>
        <h2 className="text-sm font-semibold">{t('title')}</h2>
        <p className="text-[13px] text-muted-foreground">
          {t('description')} {!editable && t('whoCanChange')}
        </p>
      </div>
      <Select
        value={kind}
        onValueChange={(next) => {
          setKind(next as DocumentKind);
          setDraft(null);
        }}
      >
        <SelectTrigger size="sm" aria-label={tDocs('kind')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {KINDS.map((one) => (
            <SelectItem key={one} value={one}>
              {tDocs(`kinds.${one}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {rows.length === 0 && <p className="text-xs text-muted-foreground">{t('none')}</p>}
      {rows.map((row, index) => (
        <SettingsDocumentPropertyRow
          key={index}
          row={row}
          editable={editable}
          onChange={(next) => update(index, next)}
          onRemove={() => remove(index)}
        />
      ))}
      {editable && (
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDraft([...rows, { key: '', label: '', type: 'text', options: '' }])}
          >
            <Plus />
            {t('add')}
          </Button>
          {draft && (
            <Button size="sm" disabled={replace.isPending} onClick={() => void save()}>
              {t('save')}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
