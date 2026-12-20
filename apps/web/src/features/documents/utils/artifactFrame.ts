// An artifact is HTML and JavaScript written by people and agents, so it runs in a frame with
// an opaque origin: no allow-same-origin, so it cannot read the app's cookies or storage, reach
// the parent page or call the API with the viewer's session. The CSP blocks fetch, XHR and
// external resources, but a script can still navigate its own frame to another page, and that
// page can keep the artifact's state access (useArtifactStateRelay).
export const ARTIFACT_SANDBOX = 'allow-scripts';
export const ARTIFACT_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:";

const REQUEST = 'itsaplan:artifact-state';
const REPLY = 'itsaplan:artifact-state:reply';
const MAX_KEY_LENGTH = 200;

// `artifactState` in the frame: each call posts a request to the parent page, which saves or
// reads the state through the API and posts the answer back.
const BRIDGE = `(() => {
  let next = 0;
  const pending = new Map();
  addEventListener('message', (event) => {
    const data = event.data;
    if (event.source !== parent || !data || data.type !== '${REPLY}' || !pending.has(data.id)) return;
    const [resolve, reject] = pending.get(data.id);
    pending.delete(data.id);
    if (typeof data.error === 'string') reject(new Error(data.error));
    else resolve(data.result);
  });
  const call = (method, key, value) =>
    new Promise((resolve, reject) => {
      const id = ++next;
      pending.set(id, [resolve, reject]);
      parent.postMessage({ type: '${REQUEST}', id, method, key, value }, '*');
    });
  window.artifactState = Object.freeze({
    get: (key) => call('state.get', key),
    set: (key, value) => call('state.set', key, value === undefined ? null : value),
    list: () => call('state.list'),
  });
})();`;

// The CSP comes first in the head, before any of the artifact's own markup, so nothing the
// artifact writes runs before it applies. A later policy can only add restrictions.
export function artifactSrcdoc(html: string): string {
  return (
    '<!DOCTYPE html><html><head>' +
    `<meta http-equiv="Content-Security-Policy" content="${ARTIFACT_CSP}">` +
    `<script>${BRIDGE}</script></head>${html}`
  );
}

export type ArtifactRequest =
  | { id: number; method: 'state.list' }
  | { id: number; method: 'state.get'; key: string }
  | { id: number; method: 'state.set'; key: string; value: unknown };

// A message from the frame, checked field by field: the artifact can post anything.
export function artifactRequest(data: unknown): ArtifactRequest | null {
  if (typeof data !== 'object' || data === null) return null;
  const { type, id, method, key, value } = data as Record<string, unknown>;
  if (type !== REQUEST || typeof id !== 'number') return null;
  if (method === 'state.list') return { id, method };
  if (typeof key !== 'string' || key.length === 0 || key.length > MAX_KEY_LENGTH) return null;
  if (method === 'state.get') return { id, method, key };
  if (method === 'state.set') return { id, method, key, value: value ?? null };
  return null;
}

export function artifactReply(id: number, answer: { result: unknown } | { error: string }) {
  return { type: REPLY, id, ...answer };
}
