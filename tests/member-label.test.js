import test from 'node:test';
import assert from 'node:assert/strict';
import { displayEmployeeName } from '../src/member-label.js';

test('operator labels keep login email out of production display', () => {
  assert.equal(displayEmployeeName('szubertxxx@gmail.com'), 'Adrian');
  assert.equal(displayEmployeeName('Jolanta@emburn.pl'), 'Jolanta');
  assert.equal(displayEmployeeName('kamila@emburn.pl'), 'Kamila');
  assert.equal(displayEmployeeName('BOZENA@EMBURN.PL'), 'Bożena');
});

test('unknown worker labels and non-string values remain safe', () => {
  assert.equal(displayEmployeeName('Anna'), 'Anna');
  assert.equal(displayEmployeeName('emburn2@emburn.pl'), 'emburn2@emburn.pl');
  assert.equal(displayEmployeeName(null), '');
});
