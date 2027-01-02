// Pure Stellar helpers. No DOM, no dependencies.
// Issuers are from Circle's docs: https://developers.circle.com/stablecoins/usdc-contract-addresses
// and https://developers.circle.com/stablecoins/eurc-contract-addresses
export const NETWORKS = {
  testnet: {
    horizon: 'https://horizon-testnet.stellar.org',
    explorer: 'https://stellar.expert/explorer/testnet',
    passphrase: 'Test SDF Network ; September 2015',
    usdcIssuer: 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5',
    eurcIssuer: 'GB3Q6QDZYTHWT7E5PVS3W7FUT5GVAFC5KSZFFLPU25GO7VTC3NM2ZTVO',
  },
  public: {
    horizon: 'https://horizon.stellar.org',
    explorer: 'https://stellar.expert/explorer/public',
    passphrase: 'Public Global Stellar Network ; September 2015',
    usdcIssuer: 'GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN',
    eurcIssuer: 'GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2',
  },
};

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function crc16(bytes) {
  let crc = 0;
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
  }
  return crc;
}

/** True for a well-formed G... public key with a correct checksum. */
export function isValidAccount(address) {
  if (typeof address !== 'string' || !/^G[A-Z2-7]{55}$/.test(address)) return false;
  let bits = 0, value = 0;
  const out = [];
  for (const ch of address) {
    value = ((value << 5) | B32.indexOf(ch)) & 0xffff;
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out.push((value >> bits) & 0xff);
    }
  }
  const expected = out[33] | (out[34] << 8);
  return crc16(out.slice(0, 33)) === expected;
}

/** Check Horizon to see whether a valid account is funded on the selected network. */
export async function checkAccount(
  account,
  network = 'testnet',
  { fetch: fetchFn = globalThis.fetch, signal } = {},
) {
  if (!isValidAccount(account)) throw new Error('Invalid account address');
  const net = NETWORKS[network];
  if (!net) throw new Error(`Unknown network: ${network}`);

  try {
    const res = await fetchFn(`${net.horizon}/accounts/${account}`, { signal });
    if (res.ok) return { status: 'funded' };
    if (res.status === 404) return { status: 'unfunded' };
    return { status: 'error', code: res.status };
  } catch (error) {
    if (error?.name === 'AbortError') return { status: 'aborted' };
    return { status: 'error', error };
  }
}

/** Amount string (up to 7 decimals) to BigInt stroops, avoiding float errors. */
export function toStroops(amount) {
  const m = /^(\d+)(?:\.(\d{1,7}))?$/.exec(String(amount).trim());
  if (!m) throw new Error(`Invalid amount: ${amount}`);
  return BigInt(m[1]) * 10_000_000n + BigInt((m[2] ?? '').padEnd(7, '0'));
}

function fromStroops(stroops) {
  return `${stroops / 10_000_000n}.${String(stroops % 10_000_000n).padStart(7, '0')}`;
}

export function formatAmount(amount) {
  const [whole, frac = ''] = String(amount).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const trimmed = frac.replace(/0+$/, '');
  return trimmed ? `${grouped}.${trimmed}` : grouped;
}

/**
 * Turn a Horizon payment record into an incoming payment, or null.
 * Only XLM and Circle's USDC and EURC count as genuine; any other asset is flagged.
 */
export function parsePayment(record, account, network = 'testnet') {
  if (record.transaction_successful === false) return null;
  let amount, from, code, issuer;

  if (record.type === 'create_account') {
    if (record.account !== account) return null;
    amount = record.starting_balance;
    from = record.funder;
    code = 'XLM';
  } else if (/^(payment|path_payment_strict_(send|receive))$/.test(record.type)) {
    if (record.to !== account || record.from === account) return null;
    amount = record.amount;
    from = record.from;
    code = record.asset_type === 'native' ? 'XLM' : record.asset_code;
    issuer = record.asset_type === 'native' ? undefined : record.asset_issuer;
  } else {
    return null;
  }

  const trusted =
    issuer === undefined ||
    (code === 'USDC' && issuer === NETWORKS[network].usdcIssuer) ||
    (code === 'EURC' && issuer === NETWORKS[network].eurcIssuer);

  return { id: record.id, amount, from, code, issuer, trusted, at: record.created_at, hash: record.transaction_hash };
}

/**
 * Every incoming payment in a Horizon record. A contract call can move several
 * assets, or the same asset back and forth, so changes are netted per asset and
 * only what the account gained is returned.
 */
export function parsePayments(record, account, network = 'testnet') {
  if (record.type !== 'invoke_host_function') {
    const payment = parsePayment(record, account, network);
    return payment ? [payment] : [];
  }

  const gains = new Map();
  for (const change of record.asset_balance_changes ?? []) {
    const incoming = change.to === account;
    const outgoing = change.from === account;
    if (incoming === outgoing) continue;
    const key = `${change.asset_code ?? 'native'}:${change.asset_issuer ?? ''}`;
    const gain = gains.get(key) ?? { change, from: undefined, stroops: 0n };
    gain.stroops += incoming ? toStroops(change.amount) : -toStroops(change.amount);
    // A mint has no sender, so name the issuer.
    if (incoming) gain.from ??= change.from ?? change.asset_issuer;
    gains.set(key, gain);
  }

  return [...gains]
    .filter(([, gain]) => gain.stroops > 0n)
    .map(([key, { change, from, stroops }]) =>
      // Reuse parsePayment so contract transfers get the same issuer check.
      parsePayment(
        {
          id: `${record.id}:${key}`,
          type: 'payment',
          transaction_successful: record.transaction_successful,
          created_at: record.created_at,
          transaction_hash: record.transaction_hash,
          to: account,
          from,
          amount: fromStroops(stroops),
          asset_type: change.asset_type,
          asset_code: change.asset_code,
          asset_issuer: change.asset_issuer,
        },
        account,
        network,
      ),
    )
    .filter(Boolean);
}

/** Stellar Expert page for a transaction, or null if the hash is missing or malformed. */
export function explorerUrl(hash, network) {
  if (!/^[0-9a-f]{64}$/.test(hash ?? '')) return null;
  return `${NETWORKS[network].explorer}/tx/${hash}`;
}

/** Build a SEP-7 web+stellar:pay URI for a payment request. */
export function buildPayUri({ destination, amount, asset = 'XLM', network = 'testnet' }) {
  if (!isValidAccount(destination)) throw new Error('Invalid destination address');
  const net = NETWORKS[network];
  if (!net) throw new Error(`Unknown network: ${network}`);

  const stroops = toStroops(amount);
  if (stroops <= 0n) throw new Error('Amount must be greater than 0');
  const normalizedAmount = fromStroops(stroops).replace(/\.?0+$/, '');

  const params = [
    ['destination', destination],
    ['amount', normalizedAmount],
  ];

  const code = String(asset).toUpperCase();
  if (code === 'USDC') {
    params.push(['asset_code', 'USDC'], ['asset_issuer', net.usdcIssuer]);
  } else if (code === 'EURC') {
    params.push(['asset_code', 'EURC'], ['asset_issuer', net.eurcIssuer]);
  } else if (code !== 'XLM') {
    throw new Error(`Unsupported asset: ${asset}`);
  }

  params.push(['network_passphrase', net.passphrase]);

  const query = params
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return `web+stellar:pay?${query}`;
}

/** Fetch a page of older payments from Horizon using descending cursor pagination. */
export async function fetchOlderPayments({
  account,
  network = 'testnet',
  cursor = '',
  limit = 20,
  fetch: fetchFn = globalThis.fetch,
} = {}) {
  if (!isValidAccount(account)) throw new Error('Invalid account address');
  const net = NETWORKS[network];
  if (!net) throw new Error(`Unknown network: ${network}`);

  const params = new URLSearchParams({
    order: 'desc',
    limit: String(limit),
  });
  if (cursor) params.set('cursor', cursor);

  const res = await fetchFn(`${net.horizon}/accounts/${account}/payments?${params}`);
  if (!res.ok) throw new Error(`Horizon error: ${res.status}`);

  const data = await res.json();
  const records = Array.isArray(data?._embedded?.records) ? data._embedded.records : [];
  const payments = records.flatMap((record) => parsePayments(record, account, network));
  const nextCursor = records.length > 0 ? records[records.length - 1].paging_token ?? null : null;
  const hasMore = records.length === limit && Boolean(nextCursor);
  return { payments, nextCursor, hasMore };
}
