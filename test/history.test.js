import test from 'node:test';
import assert from 'node:assert/strict';
import { clearHistory, historyKey, loadHistory, savePayment } from '../src/history.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('clearHistory removes only the selected account and network', () => {
  const storage = memoryStorage();
  const acctA = 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7';
  const acctB = 'GB7TAYRUZGE6TVT7K55SMZXAQ2W6M4T5T4U3E5N6L3I2M4Z7Z5D7Q4A2';

  savePayment(acctA, 'testnet', { id: 'p1', amount: '10', code: 'XLM' }, storage);
  savePayment(acctA, 'public', { id: 'p2', amount: '20', code: 'XLM' }, storage);
  savePayment(acctB, 'testnet', { id: 'p3', amount: '30', code: 'XLM' }, storage);

  assert.equal(clearHistory(acctA, 'testnet', storage), true);
  assert.deepEqual(loadHistory(acctA, 'testnet', storage), []);
  assert.equal(loadHistory(acctA, 'public', storage).length, 1);
  assert.equal(loadHistory(acctB, 'testnet', storage).length, 1);
  assert.equal(storage.getItem(historyKey(acctA, 'testnet')), null);
});
