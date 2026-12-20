import { useEffect, useRef, type RefObject } from 'react';
import { toast } from 'sonner';
import { listArtifactState, setArtifactState } from '@/lib/api/endpoints/documents';
import { artifactReply, artifactRequest, type ArtifactRequest } from '../utils/artifactFrame';

// Each call runs with the viewer's session, so an artifact may not send them without end.
const MAX_CALLS_PER_SECOND = 10;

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

    let windowStart = 0;
    let calls = 0;

    const onMessage = (event: MessageEvent) => {
      const target = frame.current?.contentWindow;
      if (!target || event.source !== target || navigated.current) return;
      const request = artifactRequest(event.data);
      if (!request) return;
      // The frame's origin is opaque, so no other target origin can name it.
      const fail = (error: unknown) =>
        target.postMessage(
          artifactReply(request.id, {
            error: error instanceof Error ? error.message : String(error),
          }),
          '*',
        );
      const now = Date.now();
      if (now - windowStart >= 1000) {
        windowStart = now;
        calls = 0;
      }
      if (++calls > MAX_CALLS_PER_SECOND) {
        fail(`artifactState takes at most ${MAX_CALLS_PER_SECOND} calls a second.`);
        return;
      }
      void answer(request).then(
        (result) => target.postMessage(artifactReply(request.id, { result }), '*'),
        fail,
      );
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [frame, documentId, canWrite]);

  // A srcdoc loads once per document. A second load of the same srcdoc means the artifact
  // navigated its frame to another page, which gets no answers from then on. This is a partial
  // measure: the other page runs its scripts before its load event and can hold that event off,
  // so it keeps the artifact's state access until then.
  return (srcdoc: string) => {
    if (loaded.current === srcdoc) navigated.current = true;
    else {
      loaded.current = srcdoc;
      navigated.current = false;
    }
  };
}
