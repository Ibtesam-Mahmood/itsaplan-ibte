'use client';

import { Shapes, Tag } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { DOCUMENT_KINDS, parseSpaceKey } from '@/lib/api/endpoints/documents';
import { useDocumentPropertiesQuery } from '@/services/documents.service';
import { useDocumentsRailView } from '../../hooks/useDocumentsRailView';
import DocumentsRailFilter from './DocumentsRailFilter';

// The kind filter of the rail and, once a kind is chosen, one filter per select property the
// project gives that kind.
export default function DocumentsRailKindFilters({
  spaceKey,
  openFilter,
  onOpenFilterChange,
}: {
  spaceKey: string;
  openFilter: string | null;
  onOpenFilterChange: (filter: string | null) => void;
}) {
  const t = useTranslations('documents');
  const view = useDocumentsRailView(spaceKey);
  const space = parseSpaceKey(spaceKey);
  const selects =
    useDocumentPropertiesQuery(space.kind === 'project' ? space.ref : null).data?.filter(
      (property) => property.kind === view.kind && property.type === 'select',
    ) ?? [];
  const filter = (key: string) => ({
    open: openFilter === key,
    onOpenChange: (open: boolean) => onOpenFilterChange(open ? key : null),
  });

  return (
    <>
      <DocumentsRailFilter
        icon={<Shapes />}
        label={t('properties.kind')}
        value={view.kind}
        options={[
          { value: null, label: t('properties.anyKind') },
          ...DOCUMENT_KINDS.map((kind) => ({ value: kind, label: t(`properties.kinds.${kind}`) })),
        ]}
        onSelect={(kind) => {
          view.setView((previous) => ({ ...previous, kind, properties: {} }));
          onOpenFilterChange(null);
        }}
        {...filter('kind')}
      />
      {selects.map((property) => (
        <DocumentsRailFilter
          key={property.key}
          icon={<Tag />}
          label={property.label}
          value={view.properties[property.key] ?? null}
          options={[
            { value: null, label: t('properties.anyValue') },
            ...property.options.map((option) => ({ value: option, label: option })),
          ]}
          onSelect={(value) => {
            view.setView((previous) => {
              const { [property.key]: _dropped, ...rest } = previous.properties;
              return {
                ...previous,
                properties: value === null ? rest : { ...rest, [property.key]: value },
              };
            });
            onOpenFilterChange(null);
          }}
          {...filter(`property:${property.key}`)}
        />
      ))}
    </>
  );
}
