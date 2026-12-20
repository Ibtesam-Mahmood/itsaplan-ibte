import assert from 'node:assert/strict';
import { it } from 'node:test';
import { act } from 'react';
import { JSDOM } from 'jsdom';
import DocumentArtifactFrame from '../components/page/DocumentArtifactFrame';

const replacedGlobals = ['window', 'document', 'IS_REACT_ACT_ENVIRONMENT'] as const;

it('stops answering the frame once the artifact navigates it away', async () => {
  const originals = replacedGlobals.map(
    (name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const,
  );
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'https://example.test/' });
  for (const name of ['window', 'document'] as const) {
    Object.defineProperty(globalThis, name, { configurable: true, value: dom.window[name] });
  }
  Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
    configurable: true,
    value: true,
  });
  const { createRoot } = await import('react-dom/client');
  const root = createRoot(document.querySelector('#root')!);
  const render = (html: string) =>
    act(async () =>
      root.render(
        <DocumentArtifactFrame documentId={1} html={html} title="A" canWriteState={false} />,
      ),
    );
  try {
    // jsdom loads the frame once when it is inserted.
    await render('<p>one</p>');
    const frame = document.querySelector('iframe')!;
    const target = frame.contentWindow!;
    let replies = 0;
    target.postMessage = () => replies++;
    // A read-only viewer's write is refused in the page, so no request reaches the API.
    const ask = () =>
      act(async () => {
        window.dispatchEvent(
          new dom.window.MessageEvent('message', {
            source: target,
            data: { type: 'itsaplan:artifact-state', id: 1, method: 'state.set', key: 'n' },
          }),
        );
      });
    const load = () => act(async () => frame.dispatchEvent(new dom.window.Event('load')));

    await ask();
    assert.equal(replies, 1);

    await load();
    await ask();
    assert.equal(replies, 1);

    // New HTML is a new srcdoc: its load starts answering again.
    await render('<p>two</p>');
    await load();
    await ask();
    assert.equal(replies, 2);
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
});
