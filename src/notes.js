const STORAGE_KEY = 'stellar_soundbox_notes_v1';

export function loadNotes(storage = globalThis.localStorage) {
  if (!storage) return {};
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function getNote(id, storage = globalThis.localStorage) {
  if (!id) return '';
  const notes = loadNotes(storage);
  const val = notes[String(id)];
  return typeof val === 'string' ? val : '';
}

export function setNote(id, text, storage = globalThis.localStorage) {
  if (!id) return '';
  const notes = loadNotes(storage);
  const clean = String(text ?? '').trim().slice(0, 120);
  const key = String(id);
  if (clean) notes[key] = clean;
  else delete notes[key];
  if (storage) {
    storage.setItem(STORAGE_KEY, JSON.stringify(notes));
  }
  return clean;
}
