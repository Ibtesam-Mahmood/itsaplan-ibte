'use client';

import { useTranslations } from 'next-intl';
import { parseSpaceKey, type ProjectDocument } from '@/lib/api/endpoints/documents';
import { useDocumentPropertiesQuery } from '@/services/documents.service';
import { documentProperties } from '../../utils/documentList';
import DocumentPropertyField from './DocumentPropertyField';

// The kind of a page and the properties its project gives that kind, under the title.
export default function DocumentKindProperties({
  spaceKey,
  document,
  editable,
  onChange,
}: {
  spaceKey: string;
  document: ProjectDocument;
  editable: boolean;
  onChange: (properties: Record<string, unknown>) => void;
}) {
  const t = useTranslations('documents.properties');
  const space = parseSpaceKey(spaceKey);
  const schema = useDocumentPropertiesQuery(
    space.kind === 'project' ? space.ref : null,
  ).data?.filter((property) => property.kind === document.kind);
  const values = documentProperties(document);
  if (document.kind === 'page' && !schema?.length) return null;

  return (
    <dl className="mt-3 grid grid-cols-[minmax(6rem,auto)_1fr] items-center gap-x-4 gap-y-1.5 text-[13px]">
      <dt className="text-muted-foreground">{t('kind')}</dt>
      <dd>{t(`kinds.${document.kind}`)}</dd>
      {schema?.map((property) => (
        <div key={property.key} className="contents">
          <dt className="truncate text-muted-foreground" dir="auto">
            <label htmlFor={`document-property-${property.key}`}>{property.label}</label>
          </dt>
          <dd className="min-w-0">
            <DocumentPropertyField
              property={property}
              value={values[property.key]}
              editable={editable}
              onChange={(value) =>
                // Only keys the kind still has are sent: the API refuses the others.
                onChange(
                  Object.fromEntries(
                    schema
                      .map((one) => [one.key, one.key === property.key ? value : values[one.key]])
                      .filter(([, kept]) => kept !== undefined),
                  ),
                )
              }
            />
          </dd>
        </div>
      ))}
    </dl>
  );
}
