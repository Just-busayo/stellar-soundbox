import { NETWORKS, isValidAccount, toStroops } from './stellar.js';
import { PHRASES } from './announce.js';
import { looksLikeSecretKey } from './address.js';
import { RATES } from './rate.js';

export const STORAGE_KEY = 'stellar-soundbox:settings';

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Keep only valid, non-secret settings before saving or after loading. */
export function sanitizeSettings(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const clean = {};

  if (typeof raw.account === 'string') {
    const account = raw.account.trim();
    if (!looksLikeSecretKey(account) && isValidAccount(account)) {
      clean.account = account;
    }
  }

  if (typeof raw.network === 'string' && Object.hasOwn(NETWORKS, raw.network)) {
    clean.network = raw.network;
  }

  if (typeof raw.lang === 'string' && Object.hasOwn(PHRASES, raw.lang)) {
    clean.lang = raw.lang;
  }

  if (typeof raw.minimum === 'string' || typeof raw.minimum === 'number') {
    const minimum = String(raw.minimum).trim();
    if (minimum !== '') {
      try {
        toStroops(minimum);
        clean.minimum = minimum;
      } catch {
        // Ignore invalid minimum amounts.
      }
    }
  }

  if (raw.theme === 'light' || raw.theme === 'dark') {
    clean.theme = raw.theme;
  }

  if (typeof raw.rate === 'string' && Object.hasOwn(RATES, raw.rate)) {
    clean.rate = raw.rate;
  }

  return clean;
}

/** Load saved settings, returning {} if storage is blocked, empty, or corrupt. */
export function loadSettings(storage) {
  try {
    const store = resolveStorage(storage);
    if (!store) return {};
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return {};
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return {};
  }
}

/** Persist sanitized settings, returning false if storage is blocked or unavailable. */
export function saveSettings(settings, storage) {
  try {
    const store = resolveStorage(storage);
    if (!store) return false;
    const clean = sanitizeSettings(settings);
    store.setItem(STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}
