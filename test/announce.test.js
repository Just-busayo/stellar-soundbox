import test from 'node:test';
import assert from 'node:assert/strict';
import { PHRASES, announcement, connectionAnnouncement, sampleAnnouncement } from '../src/announce.js';

test('every language has a sample announcement', () => {
  for (const lang of Object.keys(PHRASES)) {
    assert.match(sampleAnnouncement(lang), /\S/, lang);
  }
});

test('the sample follows the selected language', () => {
  assert.equal(sampleAnnouncement('en'), PHRASES.en.sample());
  assert.equal(sampleAnnouncement('pcm'), PHRASES.pcm.sample());
  assert.equal(sampleAnnouncement('yo'), PHRASES.yo.sample());
  assert.notEqual(sampleAnnouncement('en'), sampleAnnouncement('pcm'));
  assert.notEqual(sampleAnnouncement('en'), sampleAnnouncement('yo'));
});

test('Yoruba paid and warn announcements format trusted and untrusted payments', () => {
  assert.equal(
    announcement({ trusted: true, amount: '25.0000000', code: 'XLM' }, 'yo'),
    'Owó ti wọlé. 25 lumens.',
  );
  assert.equal(
    announcement({ trusted: false, amount: '10.0000000', code: 'USDC' }, 'yo'),
    PHRASES.yo.warn(),
  );
  assert.equal(connectionAnnouncement('lost', 'yo'), PHRASES.yo.lost());
  assert.equal(connectionAnnouncement('restored', 'yo'), PHRASES.yo.restored());
});

test('an unknown language falls back to English', () => {
  assert.equal(sampleAnnouncement('xx'), PHRASES.en.sample());
});
