import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReceipt } from '../src/receipt.js';

test('buildReceipt includes amount, asset, time, and transaction link for trusted payments', () => {
  const hash = 'a'.repeat(64);
  const receipt = buildReceipt(
    {
      trusted: true,
      amount: '25.5000000',
      code: 'USDC',
      at: '2026-12-30T10:15:00Z',
      hash,
    },
    'testnet',
  );

  assert.ok(receipt);
  assert.equal(receipt.amount, '25.5');
  assert.equal(receipt.asset, 'USDC');
  assert.match(receipt.text, /25\.5 USDC/);
  assert.match(receipt.text, /Time:/);
  assert.match(receipt.text, new RegExp(`https://stellar\\.expert/explorer/testnet/tx/${hash}`));
});

test('buildReceipt returns null for unknown tokens', () => {
  const receipt = buildReceipt(
    {
      trusted: false,
      amount: '10.0000000',
      code: 'USDC',
      at: '2026-12-30T10:15:00Z',
      hash: 'b'.repeat(64),
    },
    'testnet',
  );
  assert.equal(receipt, null);
});
