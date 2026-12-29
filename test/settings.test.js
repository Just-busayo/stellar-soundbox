import test from 'node:test';
import assert from 'node:assert/strict';
import { NETWORKS } from '../src/stellar.js';
import { STORAGE_KEY, loadSettings, saveSettings, sanitizeSettings } from '../src/settings.js';

const VALID_ACCOUNT = NETWORKS.testnet.usdcIssuer;
const SECRET = 'S' + 'A'.repeat(55);

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    dump: () => map,
  };
}

test('saves and restores valid settings', () => {
  const storage = memoryStorage();
  const saved = saveSettings(
    { account: ` ${VALID_ACCOUNT} `, network: 'public', lang: 'pcm', minimum: '2.5' },
    storage,
  );
  assert.equal(saved, true);
  assert.deepEqual(loadSettings(storage), {
    account: VALID_ACCOUNT,
    network: 'public',
    lang: 'pcm',
    minimum: '2.5',
  });
});

test('never stores secret keys or invalid settings', () => {
  const storage = memoryStorage();
  const saved = saveSettings(
    { account: SECRET, network: 'futurenet', lang: 'xx', minimum: '-1' },
    storage,
  );
  assert.equal(saved, true);
  const raw = storage.getItem(STORAGE_KEY);
  assert.ok(!raw.includes(SECRET));
  assert.deepEqual(JSON.parse(raw), {});
  assert.deepEqual(loadSettings(storage), {});
});

test('refuses to restore a secret key even if already in storage', () => {
  const storage = memoryStorage();
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({ account: SECRET, network: 'testnet', lang: 'en', minimum: '0.1' }),
  );
  assert.deepEqual(loadSettings(storage), {
    network: 'testnet',
    lang: 'en',
    minimum: '0.1',
  });
});

test('works safely when storage is blocked, missing, or corrupt', () => {
  const blocked = {
    getItem() {
      throw new DOMException('Blocked', 'SecurityError');
    },
    setItem() {
      throw new DOMException('Blocked', 'SecurityError');
    },
  };
  assert.deepEqual(loadSettings(blocked), {});
  assert.equal(saveSettings({ account: VALID_ACCOUNT }, blocked), false);
  assert.deepEqual(loadSettings(null), {});
  assert.equal(saveSettings({ account: VALID_ACCOUNT }, null), false);

  const corrupt = memoryStorage();
  corrupt.setItem(STORAGE_KEY, '{not valid json');
  assert.deepEqual(loadSettings(corrupt), {});
});

test('ignores partial secret keys and malformed values in sanitizeSettings', () => {
  assert.deepEqual(sanitizeSettings(null), {});
  assert.deepEqual(sanitizeSettings({ account: SECRET.slice(0, 30).toLowerCase() }), {});
  assert.deepEqual(sanitizeSettings({ account: 'hello', minimum: 'abc' }), {});
  assert.deepEqual(sanitizeSettings({ minimum: '0' }), { minimum: '0' });
});

test('handles throwing globalThis.localStorage getter', () => {
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('Storage disabled');
    },
  });
  try {
    assert.deepEqual(loadSettings(), {});
    assert.equal(saveSettings({ account: VALID_ACCOUNT }), false);
  } finally {
    if (prev) Object.defineProperty(globalThis, 'localStorage', prev);
    else delete globalThis.localStorage;
  }
});
