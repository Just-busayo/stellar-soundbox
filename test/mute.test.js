import test from 'node:test';
import assert from 'node:assert/strict';
import { muteButton } from '../src/mute.js';

test('the button says the voice is on by default', () => {
  assert.deepEqual(muteButton(false), { text: 'Voice on. Tap to mute', pressed: 'false' });
});

test('the button says clearly when the voice is muted', () => {
  const state = muteButton(true);
  assert.equal(state.pressed, 'true');
  assert.match(state.text, /muted/i);
});
