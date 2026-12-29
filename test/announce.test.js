import test from 'node:test';
import assert from 'node:assert/strict';
import { PHRASES, sampleAnnouncement } from '../src/announce.js';

test('every language has a sample announcement', () => {
  for (const lang of Object.keys(PHRASES)) {
    assert.match(sampleAnnouncement(lang), /\S/, lang);
  }
});

test('the sample follows the selected language', () => {
  assert.equal(sampleAnnouncement('en'), PHRASES.en.sample());
  assert.equal(sampleAnnouncement('pcm'), PHRASES.pcm.sample());
  assert.notEqual(sampleAnnouncement('en'), sampleAnnouncement('pcm'));
});

test('an unknown language falls back to English', () => {
  assert.equal(sampleAnnouncement('xx'), PHRASES.en.sample());
});
