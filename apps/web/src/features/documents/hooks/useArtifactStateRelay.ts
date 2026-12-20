import { useEffect, useRef, type RefObject } from 'react';
import { toast } from 'sonner';
import { listArtifactState, setArtifactState } from '@/lib/api/endpoints/documents';
import { artifactReply, artifactRequest, type ArtifactRequest } from '../utils/artifactFrame';

// Answers the `artifactState` calls of the artifact in `frame` with the viewer's session. Only
// messages from that frame are read. The API also refuses a write by someone who cannot edit.
// Returns the frame's load handler.
export function useArtifactStateRelay(
  frame: RefObject<HTMLIFrameElement | null>,
  documentId: number,
  canWrite: boolean,
) {
  const loaded = useRef<string | null>(null);
  const navigated = useRef(false);

  useEffect(() => {
    const answer = async (request: ArtifactRequest): Promise<unknown> => {
      if (request.method === 'state.set') {
        if (!canWrite) throw new Error('You can only read the state of this artifact.');
        try {
          await setArtifactState(documentId, request.key, request.value);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : String(error));
          throw error;
        }
        return null;
      }
      const entries = await listArtifactState(documentId);
      if (request.method === 'state.get') {
        return entries.find((entry) => entry.key === request.key)?.value ?? null;
      }
      return Object.fromEntries(entries.map((entry) => [entry.key, entry.value]));
    };

    const onMessage = (event: MessageEvent) => {
      const target = frame.current?.contentWindow;
      if (!target || event.source !== target || navigated.current) return;
      const request = artifactRequest(event.data);
      if (!request) return;
      // The frame's origin is opaque, so no other target origin can name it.
      void answer(request).then(
        (result) => target.postMessage(artifactReply(request.id, { result }), '*'),
        (error: unknown) =>
          target.postMessage(
            artifactReply(request.id, {
              error: error instanceof Error ? error.message : String(error),
            }),
            '*',
          ),
      );
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [frame, documentId, canWrite]);

  // A srcdoc loads once per document. A second load of the same srcdoc means the artifact
  // navigated its frame to another page, which gets no answers from then on.
  return (srcdoc: string) => {
    if (loaded.current === srcdoc) navigated.current = true;
    else {
      loaded.current = srcdoc;
      navigated.current = false;
    }
  };
}
