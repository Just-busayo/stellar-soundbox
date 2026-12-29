import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getNote, setNote } from '../src/notes.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test('setNote and getNote persist trimmed text-only notes per sale', () => {
  const storage = memoryStorage();
  assert.equal(getNote('tx-1', storage), '');
  assert.equal(setNote('tx-1', '  rice bag  ', storage), 'rice bag');
  assert.equal(getNote('tx-1', storage), 'rice bag');
  assert.equal(setNote('tx-1', '   ', storage), '');
  assert.equal(getNote('tx-1', storage), '');
});
