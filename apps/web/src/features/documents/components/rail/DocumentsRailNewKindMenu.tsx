'use client';

import { FilePlus2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { DOCUMENT_KINDS, type DocumentKind } from '@/lib/api/endpoints/documents';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import DocumentIconButton from '../DocumentIconButton';

// Creates a page of a chosen kind; the plain "+" beside it creates a page.
export default function DocumentsRailNewKindMenu({
  disabled,
  onCreate,
}: {
  disabled: boolean;
  onCreate: (kind: DocumentKind) => void;
}) {
  const t = useTranslations('documents');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <DocumentIconButton label={t('properties.newOfKind')} disabled={disabled}>
          <FilePlus2 />
        </DocumentIconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {DOCUMENT_KINDS.filter((kind) => kind !== 'page').map((kind) => (
          <DropdownMenuItem key={kind} onSelect={() => onCreate(kind)}>
            {kind === 'artifact' ? t('newArtifact') : t(`properties.kinds.${kind}`)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
