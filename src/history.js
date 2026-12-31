const KEY_PREFIX = 'stellar_soundbox_history_v1';

export function historyKey(account, network) {
  if (!account || !network) return null;
  return `${KEY_PREFIX}:${network}:${account}`;
}

export function loadHistory(account, network, storage = globalThis.localStorage) {
  const key = historyKey(account, network);
  if (!key || !storage) return [];
  try {
    const raw = storage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePayment(account, network, payment, storage = globalThis.localStorage) {
  const key = historyKey(account, network);
  if (!key || !storage || !payment?.id) return false;
  try {
    const list = loadHistory(account, network, storage);
    if (list.some((item) => item.id === payment.id)) return false;
    list.unshift(payment);
    storage.setItem(key, JSON.stringify(list.slice(0, 100)));
    return true;
  } catch {
    return false;
  }
}

/**
 * Remove saved history only for the selected account and network.
 */
export function clearHistory(account, network, storage = globalThis.localStorage) {
  const key = historyKey(account, network);
  if (!key || !storage) return false;
  try {
    storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
