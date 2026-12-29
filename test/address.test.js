import test from 'node:test';
import assert from 'node:assert/strict';
import { NETWORKS } from '../src/stellar.js';
import { looksLikeSecretKey, clearSecretKey, explainAddress, explainUnfunded } from '../src/address.js';

const VALID = NETWORKS.testnet.usdcIssuer;
const SECRET = 'S' + 'A'.repeat(55); // Right shape, not a real key.

test('spots secret keys, including badly copied ones', () => {
  const spaced = `  ${SECRET.slice(0, 28)} ${SECRET.slice(28)}\n`;
  for (const input of [SECRET, spaced, SECRET.toLowerCase(), SECRET.slice(0, 40)]) {
    assert.equal(looksLikeSecretKey(input), true);
  }
  for (const input of ['', 'S', 'hello', VALID]) assert.equal(looksLikeSecretKey(input), false);
});

test('clears a secret key and warns without repeating, logging or storing it', (t) => {
  const logs = ['log', 'info', 'warn', 'error', 'debug'].map((name) => t.mock.method(console, name, () => {}));
  const field = { value: SECRET };
  const status = { textContent: '' };

  assert.equal(clearSecretKey(field, status), true);

  assert.deepEqual(field, { value: '' });
  assert.match(status.textContent, /secret key/);
  assert.ok(!status.textContent.includes(SECRET));
  for (const log of logs) assert.equal(log.mock.callCount(), 0);
});

test('leaves a public address alone', () => {
  const field = { value: VALID };
  const status = { textContent: 'Stopped' };
  assert.equal(clearSecretKey(field, status), false);
  assert.equal(field.value, VALID);
  assert.equal(status.textContent, 'Stopped');
});

test('explains each address mistake', () => {
  assert.match(explainAddress(''), /Enter your public address/);
  assert.match(explainAddress('M' + 'A'.repeat(68)), /muxed/);
  assert.match(explainAddress('C' + 'A'.repeat(55)), /contract/);
  assert.match(explainAddress('hello'), /starts with G/);
  assert.match(explainAddress(VALID.slice(0, 50)), /56 characters, but this one has 50/);
  assert.match(explainAddress(VALID.toLowerCase()), /capital letters/);
  assert.match(explainAddress(VALID.slice(0, -1) + (VALID.endsWith('A') ? 'B' : 'A')), /typing mistake/);
});

test('explains how to fund an unfunded account on testnet and mainnet', () => {
  const testnetMsg = explainUnfunded('testnet');
  assert.match(testnetMsg, /testnet/i);
  assert.match(testnetMsg, /Friendbot/i);

  const mainnetMsg = explainUnfunded('public');
  assert.match(mainnetMsg, /mainnet/i);
  assert.match(mainnetMsg, /1 XLM/i);
});
