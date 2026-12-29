import test from 'node:test';
import assert from 'node:assert/strict';
import { RATES, speechRate } from '../src/rate.js';
import { sanitizeSettings } from '../src/settings.js';

test('slow, normal and fast map to increasing rates', () => {
  assert.ok(speechRate('slow') < speechRate('normal'));
  assert.ok(speechRate('normal') < speechRate('fast'));
  assert.equal(speechRate('normal'), 1);
});

test('an unknown or missing choice speaks at the normal rate', () => {
  assert.equal(speechRate('turbo'), 1);
  assert.equal(speechRate(undefined), 1);
  assert.equal(speechRate('toString'), 1);
});

test('only known rates are kept in saved settings', () => {
  for (const choice of Object.keys(RATES)) {
    assert.equal(sanitizeSettings({ rate: choice }).rate, choice);
  }
  assert.equal(sanitizeSettings({ rate: 'turbo' }).rate, undefined);
  assert.equal(sanitizeSettings({ rate: 2 }).rate, undefined);
});
