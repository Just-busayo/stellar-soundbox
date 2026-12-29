import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isReleased, loadReleasedIds, toggleReleased } from '../src/released.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test('toggleReleased persists state across reloads', () => {
  const storage = memoryStorage();
  assert.equal(isReleased('tx-1', storage), false);
  assert.equal(toggleReleased('tx-1', storage), true);
  assert.equal(isReleased('tx-1', storage), true);
  assert.equal(loadReleasedIds(storage).has('tx-1'), true);
  assert.equal(toggleReleased('tx-1', storage), false);
  assert.equal(isReleased('tx-1', storage), false);
});
