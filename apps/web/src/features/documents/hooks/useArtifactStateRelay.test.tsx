import assert from 'node:assert/strict';
import { it } from 'node:test';
import { act } from 'react';
import { JSDOM } from 'jsdom';
import DocumentArtifactFrame from '../components/page/DocumentArtifactFrame';

const replacedGlobals = ['window', 'document', 'IS_REACT_ACT_ENVIRONMENT'] as const;

// Renders the frame for a read-only viewer, whose writes are refused in the page, so no request
// reaches the API. Collects what the relay posts back to the frame.
async function withFrame(
  run: (frame: {
    render: (html: string) => Promise<void>;
    ask: (times?: number) => Promise<void>;
    load: () => Promise<void>;
    replies: { error?: string }[];
  }) => Promise<void>,
) {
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
    const replies: { error?: string }[] = [];
    target.postMessage = (message: { error?: string }) => replies.push(message);
    const ask = (times = 1) =>
      act(async () => {
        for (let id = 1; id <= times; id++) {
          window.dispatchEvent(
            new dom.window.MessageEvent('message', {
              source: target,
              data: { type: 'itsaplan:artifact-state', id, method: 'state.set', key: 'n' },
            }),
          );
        }
      });
    const load = () =>
      act(async () => {
        frame.dispatchEvent(new dom.window.Event('load'));
      });
    await run({ render, ask, load, replies });
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [name, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  }
}

it('stops answering the frame once the artifact navigates it away', () =>
  withFrame(async ({ render, ask, load, replies }) => {
    await ask();
    assert.equal(replies.length, 1);

    await load();
    await ask();
    assert.equal(replies.length, 1);

    // New HTML is a new srcdoc: its load starts answering again.
    await render('<p>two</p>');
    await load();
    await ask();
    assert.equal(replies.length, 2);
  }));

it('refuses calls past 10 a second', () =>
  withFrame(async ({ ask, replies }) => {
    await ask(11);
    assert.equal(replies.length, 11);
    const throttled = replies.filter(({ error }) => error?.includes('at most 10 calls a second'));
    assert.equal(throttled.length, 1);
  }));
