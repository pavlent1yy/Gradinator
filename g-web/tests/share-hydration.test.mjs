import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { renderToString } from 'react-dom/server';
import { scheduleLink } from '../src/lib/schedule-link.ts';

const require = createRequire(import.meta.url);
const source = await readFile(new URL('../src/components/ShareButton.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
} }).outputText;

test('share button hydrates without mismatched disabled attributes and uses the latest selection', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://example.test/' });
  const oldWindow = globalThis.window;
  const oldDocument = globalThis.document;
  const oldAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const componentModule = { exports: {} };
  vm.runInNewContext(compiled, {
    module: componentModule, exports: componentModule.exports, URLSearchParams,
    window: dom.window, navigator: dom.window.navigator,
    require: (id) => id.endsWith('.css') ? { share: 'share', link: 'link' }
      : id === '../lib/schedule-link' ? { scheduleLink } : require(id),
  });
  const ShareButton = componentModule.exports.default;
  const props = { pathname: '/', params: { group: 'A', date: '2026-12-22' }, title: 'Расписание', disabled: false };
  const container = dom.window.document.getElementById('root');
  container.innerHTML = renderToString(React.createElement(ShareButton, props));
  assert.equal(container.querySelector('button').disabled, true);
  const errors = [];
  const oldError = console.error;
  console.error = (...args) => errors.push(args);
  let root;
  try {
    const { hydrateRoot } = await import('react-dom/client');
    await act(async () => {
      root = hydrateRoot(container, React.createElement(ShareButton, { ...props, params: { group: '', date: '' }, disabled: true }), {
        onRecoverableError: (error) => errors.push([error]),
      });
    });
    assert.equal(container.querySelector('button').disabled, true);
    let shared;
    dom.window.navigator.share = async (value) => { shared = value; };
    await act(async () => root.render(React.createElement(ShareButton, { ...props, params: { group: 'Б', date: '2026-12-23' } })));
    assert.equal(container.querySelector('button').disabled, false);
    await act(async () => container.querySelector('button').click());
    assert.equal(new URL(shared.url).searchParams.get('group'), 'Б');
    assert.equal(new URL(shared.url).searchParams.get('date'), '2026-12-23');
    assert.deepEqual(errors, []);
  } finally {
    if (root) await act(async () => root.unmount());
    console.error = oldError;
    globalThis.window = oldWindow;
    globalThis.document = oldDocument;
    globalThis.IS_REACT_ACT_ENVIRONMENT = oldAct;
    dom.window.close();
  }
});
