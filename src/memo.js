import { NETWORKS } from './stellar.js';

/**
 * The memo on a transaction, or null if it has none or cannot be fetched.
 * Never throws, so a failure cannot affect the payment alert.
 * The memo is written by the sender: insert it with textContent only.
 */
export async function fetchMemo(hash, network, fetcher = fetch) {
  if (!hash) return null;
  try {
    const response = await fetcher(`${NETWORKS[network].horizon}/transactions/${hash}`, {
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return null;
    const { memo_type: type, memo } = await response.json();
    return type !== 'none' && typeof memo === 'string' && memo.trim() ? memo : null;
  } catch {
    return null;
  }
}
