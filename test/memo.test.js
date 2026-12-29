import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchMemo } from '../src/memo.js';

const HASH = 'e7dd86b77035584457fb07cbbedfb7fc36eaf06afe8ef92ba983f2590cb3213b';
const reply = (body, ok = true) => async () => ({ ok, json: async () => body });

test('reads the memo from the matching network', async () => {
  const urls = [];
  const fetcher = async (url) => {
    urls.push(url);
    return { ok: true, json: async () => ({ memo_type: 'text', memo: 'Order 12' }) };
  };
  assert.equal(await fetchMemo(HASH, 'testnet', fetcher), 'Order 12');
  assert.equal(await fetchMemo(HASH, 'public', fetcher), 'Order 12');
  assert.deepEqual(urls, [
    `https://horizon-testnet.stellar.org/transactions/${HASH}`,
    `https://horizon.stellar.org/transactions/${HASH}`,
  ]);
});

test('reads number memos and leaves markup untouched', async () => {
  assert.equal(await fetchMemo(HASH, 'testnet', reply({ memo_type: 'id', memo: '12345' })), '12345');
  const markup = '<img src=x onerror=alert(1)>';
  assert.equal(await fetchMemo(HASH, 'testnet', reply({ memo_type: 'text', memo: markup })), markup);
});

test('gives null when there is no memo', async () => {
  assert.equal(await fetchMemo(HASH, 'testnet', reply({ memo_type: 'none' })), null);
  assert.equal(await fetchMemo(HASH, 'testnet', reply({ memo_type: 'text', memo: '' })), null);
});

test('gives null instead of throwing when the fetch fails', async () => {
  const offline = async () => { throw new TypeError('Failed to fetch'); };
  const badJson = async () => ({ ok: true, json: async () => { throw new SyntaxError('bad'); } });
  assert.equal(await fetchMemo(HASH, 'testnet', offline), null);
  assert.equal(await fetchMemo(HASH, 'testnet', badJson), null);
  assert.equal(await fetchMemo(HASH, 'testnet', reply({ status: 429 }, false)), null);
});

test('does not send a request without a hash', async () => {
  const fetcher = () => assert.fail('should not fetch');
  assert.equal(await fetchMemo(undefined, 'testnet', fetcher), null);
});
