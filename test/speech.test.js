import test from 'node:test';
import assert from 'node:assert/strict';
import { speechWarning } from '../src/speech.js';

test('no warning when the browser can speak', () => {
  assert.equal(speechWarning(true), '');
});

test('warns that payments are listed but not read aloud', () => {
  const warning = speechWarning(false);
  assert.match(warning, /cannot speak/i);
  assert.match(warning, /still be listed/i);
});
