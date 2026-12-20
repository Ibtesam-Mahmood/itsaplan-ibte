'use client';

import { useRef } from 'react';
import { useArtifactStateRelay } from '../../hooks/useArtifactStateRelay';
import { ARTIFACT_SANDBOX, artifactSrcdoc } from '../../utils/artifactFrame';

export default function DocumentArtifactFrame({
  documentId,
  html,
  title,
  canWriteState,
}: {
  documentId: number;
  html: string;
  title: string;
  canWriteState: boolean;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  useArtifactStateRelay(frame, documentId, canWriteState);
  return (
    <iframe
      ref={frame}
      title={title}
      sandbox={ARTIFACT_SANDBOX}
      srcDoc={artifactSrcdoc(html)}
      className="h-[70vh] w-full rounded-md border bg-white"
    />
  );
}
