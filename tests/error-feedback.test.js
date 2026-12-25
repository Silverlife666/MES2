import test from 'node:test';
import assert from 'node:assert/strict';
import { refreshFailed, refreshRecovered } from '../src/error-feedback.js';

test('komunikat odswiezania nie powiela sie i znika po odzyskaniu polaczenia', () => {
  let notice = null;
  const root = {
    querySelector: () => notice,
    prepend: (element) => { notice = element; },
  };
  const oldDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      dataset: {},
      setAttribute(name, value) { this[name] = value; },
      remove() { notice = null; },
    }),
  };
  try {
    refreshFailed(root, 'ATM');
    const first = notice;
    assert.equal(first.role, 'status');
    refreshFailed(root, 'ATM');
    assert.equal(notice, first);
    refreshRecovered(root);
    assert.equal(notice, null);
  } finally {
    globalThis.document = oldDocument;
  }
});
