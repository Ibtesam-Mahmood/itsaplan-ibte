'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import DocumentArtifactFrame from './DocumentArtifactFrame';

type ArtifactTab = 'rendered' | 'code';

// An artifact page: its HTML running in the sandboxed frame, or the HTML itself.
export default function DocumentArtifactView({
  documentId,
  title,
  html,
  editable,
  canWriteState,
  onChange,
  onBlur,
}: {
  documentId: number;
  title: string;
  html: string;
  editable: boolean;
  canWriteState: boolean;
  onChange: (html: string) => void;
  onBlur: () => void;
}) {
  const t = useTranslations('documents');
  const [tab, setTab] = useState<ArtifactTab>(html.trim() ? 'rendered' : 'code');
  return (
    <div className="mt-6 flex flex-col gap-3">
      <Tabs value={tab} onValueChange={(value) => setTab(value as ArtifactTab)}>
        <TabsList>
          <TabsTrigger value="rendered">{t('artifactRendered')}</TabsTrigger>
          <TabsTrigger value="code">{t('artifactCode')}</TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === 'rendered' ? (
        <DocumentArtifactFrame
          documentId={documentId}
          html={html}
          title={title.trim() || t('untitled')}
          canWriteState={canWriteState}
        />
      ) : (
        <Textarea
          dir="ltr"
          value={html}
          readOnly={!editable}
          spellCheck={false}
          placeholder={t('artifactPlaceholder')}
          className="min-h-[60vh] font-mono text-xs"
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
      )}
    </div>
  );
}
