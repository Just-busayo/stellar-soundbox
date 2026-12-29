const STORAGE_KEY = 'stellar_soundbox_released_v1';

export function loadReleasedIds(storage = globalThis.localStorage) {
  if (!storage) return new Set();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function isReleased(id, storage = globalThis.localStorage) {
  if (!id) return false;
  return loadReleasedIds(storage).has(String(id));
}

export function toggleReleased(id, storage = globalThis.localStorage) {
  if (!id) return false;
  const ids = loadReleasedIds(storage);
  const key = String(id);
  const next = !ids.has(key);
  if (next) ids.add(key);
  else ids.delete(key);
  if (storage) {
    storage.setItem(STORAGE_KEY, JSON.stringify([...ids]));
  }
  return next;
}
