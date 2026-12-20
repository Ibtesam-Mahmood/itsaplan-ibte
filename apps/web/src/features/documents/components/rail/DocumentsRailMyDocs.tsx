'use client';

import { UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { useDocumentsRailView } from '../../hooks/useDocumentsRailView';
import DocumentsRailIcon from '../DocumentsRailIcon';

// "My docs": the rail filtered to personal pages, which only their owner and the people they share
// them with see. A second click shows every page again.
export default function DocumentsRailMyDocs({ spaceKey }: { spaceKey: string }) {
  const t = useTranslations('documents.properties');
  const view = useDocumentsRailView(spaceKey);
  const active = view.kind === 'personal';
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'flex h-8 w-full items-center gap-2 rounded-md ps-6 pe-2 text-start text-sm transition-colors duration-100 outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60',
        active && 'bg-accent font-medium',
      )}
      onClick={() =>
        view.setView((previous) => ({
          ...previous,
          kind: active ? null : 'personal',
          properties: {},
        }))
      }
    >
      <DocumentsRailIcon icon={null} fallback={<UserRound className="size-3.5" />} />
      <span className="min-w-0 flex-1 truncate">{t('myDocs')}</span>
    </button>
  );
}
