import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchOlderPayments, NETWORKS } from '../src/stellar.js';

const ACCOUNT = 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7';
const SENDER = 'GB7TAYRUZGE6TVT7K55SMZXAQ2W6M4T5T4U3E5N6L3I2M4Z7Z5D7Q4A2';

test('fetchOlderPayments paginates with cursors and reuses parsePayment', async () => {
  const urls = [];
  const page1 = {
    _embedded: {
      records: [
        {
          id: '102',
          paging_token: '102',
          type: 'payment',
          transaction_successful: true,
          from: SENDER,
          to: ACCOUNT,
          amount: '15.0000000',
          asset_type: 'native',
          created_at: '2026-12-30T10:00:00Z',
          transaction_hash: 'a'.repeat(64),
        },
        {
          id: '101',
          paging_token: '101',
          type: 'payment',
          transaction_successful: true,
          from: SENDER,
          to: ACCOUNT,
          amount: '5.0000000',
          asset_type: 'credit_alphanum4',
          asset_code: 'USDC',
          asset_issuer: NETWORKS.testnet.usdcIssuer,
          created_at: '2026-12-30T09:00:00Z',
          transaction_hash: 'b'.repeat(64),
        },
      ],
    },
  };
  const page2 = {
    _embedded: {
      records: [
        {
          id: '100',
          paging_token: '100',
          type: 'payment',
          transaction_successful: true,
          from: ACCOUNT,
          to: SENDER,
          amount: '9.0000000',
          asset_type: 'native',
          created_at: '2026-12-30T08:00:00Z',
          transaction_hash: 'c'.repeat(64),
        },
      ],
    },
  };

  const fakeFetch = async (url) => {
    urls.push(url);
    const body = url.includes('cursor=101') ? page2 : page1;
    return { ok: true, status: 200, async json() { return body; } };
  };

  const first = await fetchOlderPayments({ account: ACCOUNT, network: 'testnet', limit: 2, fetch: fakeFetch });
  assert.equal(first.payments.length, 2);
  assert.equal(first.payments[0].code, 'XLM');
  assert.equal(first.payments[1].trusted, true);
  assert.equal(first.nextCursor, '101');
  assert.equal(first.hasMore, true);

  const second = await fetchOlderPayments({
    account: ACCOUNT,
    network: 'testnet',
    cursor: first.nextCursor,
    limit: 2,
    fetch: fakeFetch,
  });
  assert.equal(second.payments.length, 0);
  assert.equal(second.hasMore, false);
  assert.match(urls[0], /order=desc&limit=2/);
  assert.match(urls[1], /cursor=101/);
});
