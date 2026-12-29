import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { explorerUrl, parsePayments } from '../src/stellar.js';

const { usdcSplit } = JSON.parse(
  readFileSync(new URL('./fixtures/contract-transfers.json', import.meta.url), 'utf8'),
);
const hash = usdcSplit.transaction_hash;
const [{ from, to }] = usdcSplit.asset_balance_changes;

test('links to the matching network', () => {
  assert.equal(explorerUrl(hash, 'testnet'), `https://stellar.expert/explorer/testnet/tx/${hash}`);
  assert.equal(explorerUrl(hash, 'public'), `https://stellar.expert/explorer/public/tx/${hash}`);
});

test('gives no link for a missing or malformed hash', () => {
  for (const bad of [undefined, null, '', 'abc', `${hash}/../x`, `${hash}\n`]) {
    assert.equal(explorerUrl(bad, 'testnet'), null);
  }
});

test('keeps the hash of ordinary and contract payments', () => {
  const payment = { id: '1', type: 'payment', to, from, amount: '5.0000000', asset_type: 'native', transaction_hash: hash };
  assert.equal(parsePayments(payment, to)[0].hash, hash);
  assert.equal(parsePayments(usdcSplit, to)[0].hash, hash);
});
