import test from 'node:test';
import assert from 'node:assert/strict';
import { formatWhen } from '../src/when.js';

// Local times, so the tests pass in any time zone.
const lateEvening = new Date(2026, 11, 28, 23, 59, 30);

test('shows only the time for a payment from today', () => {
  assert.equal(formatWhen(lateEvening, new Date(2026, 11, 28, 23, 59, 59), 'en-GB'), '23:59:30');
});

test('adds the date once midnight has passed', () => {
  const text = formatWhen(lateEvening, new Date(2026, 11, 29, 0, 0, 0), 'en-GB');
  assert.match(text, /28 Dec 2026/);
  assert.match(text, /23:59:30/);
});

test('adds the date for the same day in another month or year', () => {
  assert.match(formatWhen(lateEvening, new Date(2027, 0, 28, 23, 59, 59), 'en-GB'), /28 Dec 2026/);
  assert.match(formatWhen(lateEvening, new Date(2027, 11, 28, 23, 59, 59), 'en-GB'), /28 Dec 2026/);
});

test('reads the timestamps Horizon sends', () => {
  const at = '2026-12-28T12:38:41Z';
  assert.equal(formatWhen(at, new Date(at), 'en-GB'), new Date(at).toLocaleTimeString('en-GB'));
});
