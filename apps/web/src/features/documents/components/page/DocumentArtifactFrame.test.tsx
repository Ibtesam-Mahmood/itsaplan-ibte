import assert from 'node:assert/strict';
import { it } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { artifactRequest } from '../../utils/artifactFrame';
import DocumentArtifactFrame from './DocumentArtifactFrame';

// The isolation of an artifact rests on these exact values. Changing them is a security change:
// update this test only together with a security review.
const SANDBOX = 'allow-scripts';
const CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:";

function renderFrame(html: string) {
  const markup = renderToStaticMarkup(
    <DocumentArtifactFrame documentId={1} html={html} title="Counter" canWriteState />,
  );
  const frame = new JSDOM(markup).window.document.querySelector('iframe')!;
  const srcdoc = new JSDOM(frame.getAttribute('srcdoc')!).window.document;
  return { frame, srcdoc };
}

it('runs an artifact in an opaque-origin sandbox under a CSP with no network', () => {
  const { frame, srcdoc } = renderFrame(
    '<!DOCTYPE html><html><head><meta http-equiv="Content-Security-Policy" content="default-src *"></head><body><p>hi</p></body></html>',
  );
  // Without allow-same-origin the frame cannot read cookies or storage, reach the parent DOM or
  // send the viewer's credentials to the API.
  assert.equal(frame.getAttribute('sandbox'), SANDBOX);
  assert.equal(frame.hasAttribute('src'), false);

  const first = srcdoc.head.firstElementChild!;
  assert.equal(first.tagName, 'META');
  assert.equal(first.getAttribute('http-equiv'), 'Content-Security-Policy');
  assert.equal(first.getAttribute('content'), CSP);
  // The artifact's own policy comes later and can only add restrictions.
  const policies = [...srcdoc.querySelectorAll('meta[http-equiv="Content-Security-Policy"]')];
  assert.equal(policies[0], first);
  assert.equal(srcdoc.body.textContent, 'hi');
});

it('reads only well-formed state requests from the frame', () => {
  const request = { type: 'itsaplan:artifact-state', id: 1 };
  assert.deepEqual(artifactRequest({ ...request, method: 'state.list' }), {
    id: 1,
    method: 'state.list',
  });
  assert.deepEqual(artifactRequest({ ...request, method: 'state.set', key: 'n', value: 2 }), {
    id: 1,
    method: 'state.set',
    key: 'n',
    value: 2,
  });
  assert.deepEqual(artifactRequest({ ...request, method: 'state.set', key: 'n' }), {
    id: 1,
    method: 'state.set',
    key: 'n',
    value: null,
  });
  assert.equal(artifactRequest({ ...request, method: 'state.get', key: '' }), null);
  assert.equal(artifactRequest({ ...request, method: 'state.get', key: 'k'.repeat(201) }), null);
  assert.equal(artifactRequest({ ...request, method: 'state.get', key: 7 }), null);
  assert.equal(artifactRequest({ ...request, method: 'fetch', key: 'n' }), null);
  assert.equal(artifactRequest({ type: 'other', id: 1, method: 'state.list' }), null);
  assert.equal(artifactRequest({ ...request, id: '1', method: 'state.list' }), null);
  assert.equal(artifactRequest('state.list'), null);
});
