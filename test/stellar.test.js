import test from 'node:test';
import assert from 'node:assert/strict';
import { NETWORKS, isValidAccount, toStroops, formatAmount, parsePayment, buildPayUri } from '../src/stellar.js';
import { announcement } from '../src/announce.js';

const ME = NETWORKS.testnet.usdcIssuer;
const SENDER = NETWORKS.public.usdcIssuer;
const base = { id: '1', type: 'payment', to: ME, from: SENDER, amount: '1500.5000000', asset_type: 'native' };

test('validates addresses including checksum', () => {
  assert.equal(isValidAccount(ME), true);
  assert.equal(isValidAccount(SENDER), true);
  assert.equal(isValidAccount(ME.slice(0, -1) + (ME.endsWith('A') ? 'B' : 'A')), false);
  assert.equal(isValidAccount('hello'), false);
});

test('converts and formats amounts exactly', () => {
  assert.equal(toStroops('0.0000001'), 1n);
  assert.equal(toStroops('12'), 120000000n);
  assert.throws(() => toStroops('-1'));
  assert.equal(formatAmount('1234567.5000000'), '1,234,567.5');
});

test('accepts incoming XLM and genuine USDC', () => {
  assert.equal(parsePayment(base, ME).trusted, true);
  const usdc = { ...base, asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: NETWORKS.testnet.usdcIssuer };
  assert.equal(parsePayment(usdc, ME).trusted, true);
});

test('flags fake USDC and other tokens', () => {
  const fake = { ...base, asset_type: 'credit_alphanum4', asset_code: 'USDC', asset_issuer: SENDER };
  const payment = parsePayment(fake, ME);
  assert.equal(payment.trusted, false);
  assert.match(announcement(payment), /Do not release goods/);
});

test('accepts genuine EURC on both networks', () => {
  for (const network of ['testnet', 'public']) {
    const eurc = { ...base, asset_type: 'credit_alphanum4', asset_code: 'EURC', asset_issuer: NETWORKS[network].eurcIssuer };
    const payment = parsePayment(eurc, ME, network);
    assert.equal(isValidAccount(payment.issuer), true);
    assert.equal(payment.trusted, true);
    assert.equal(announcement(payment), 'Payment received. 1,500.5 E U R C.');
  }
});

test('flags fake EURC', () => {
  const { testnet } = NETWORKS;
  const eurc = { ...base, asset_type: 'credit_alphanum4', asset_code: 'EURC' };
  // Unrelated issuer, Circle's issuer for the other network, and Circle's USDC issuer.
  for (const asset_issuer of [SENDER, NETWORKS.public.eurcIssuer, testnet.usdcIssuer]) {
    const payment = parsePayment({ ...eurc, asset_issuer }, ME);
    assert.equal(payment.trusted, false);
    assert.match(announcement(payment), /Do not release goods/);
  }
  const wrongCode = { ...eurc, asset_code: 'USDC', asset_issuer: testnet.eurcIssuer };
  assert.equal(parsePayment(wrongCode, ME).trusted, false);
});

test('flags a token that calls itself XLM', () => {
  const fake = { ...base, asset_type: 'credit_alphanum4', asset_code: 'XLM', asset_issuer: SENDER };
  assert.equal(parsePayment(fake, ME).trusted, false);
});

test('handles account creation and path payments', () => {
  const created = { id: '2', type: 'create_account', account: ME, funder: SENDER, starting_balance: '5.0000000' };
  assert.equal(parsePayment(created, ME).amount, '5.0000000');
  assert.ok(parsePayment({ ...base, type: 'path_payment_strict_send' }, ME));
});

test('ignores outgoing, failed, self and unrelated records', () => {
  assert.equal(parsePayment({ ...base, to: SENDER, from: ME }, ME), null);
  assert.equal(parsePayment({ ...base, transaction_successful: false }, ME), null);
  assert.equal(parsePayment({ ...base, from: ME }, ME), null);
  assert.equal(parsePayment({ type: 'account_merge' }, ME), null);
});

test('announces in Pidgin', () => {
  assert.equal(announcement(parsePayment(base, ME), 'pcm'), 'Money don enter. 1,500.5 lumens.');
});

test('builds SEP-7 pay URI for XLM without asset issuer', () => {
  const uri = buildPayUri({ destination: ME, amount: '012.5000', asset: 'XLM', network: 'testnet' });
  assert.ok(uri.startsWith('web+stellar:pay?'));
  const [, query] = uri.split('?');
  assert.ok(!query.includes('+'));

  const parsed = new URL(uri);
  assert.equal(parsed.protocol, 'web+stellar:');
  assert.equal(parsed.pathname, 'pay');
  assert.equal(parsed.searchParams.get('destination'), ME);
  assert.equal(parsed.searchParams.get('amount'), '12.5');
  assert.equal(parsed.searchParams.get('asset_code'), null);
  assert.equal(parsed.searchParams.get('asset_issuer'), null);
  assert.equal(parsed.searchParams.get('network_passphrase'), NETWORKS.testnet.passphrase);
});

test('builds SEP-7 pay URI for USDC and EURC on both networks', () => {
  for (const network of ['testnet', 'public']) {
    for (const [asset, issuerKey] of [['USDC', 'usdcIssuer'], ['EURC', 'eurcIssuer']]) {
      const uri = buildPayUri({ destination: ME, amount: '1500.25', asset, network });
      const parsed = new URL(uri);
      assert.equal(parsed.searchParams.get('destination'), ME);
      assert.equal(parsed.searchParams.get('amount'), '1500.25');
      assert.equal(parsed.searchParams.get('asset_code'), asset);
      assert.equal(parsed.searchParams.get('asset_issuer'), NETWORKS[network][issuerKey]);
      assert.equal(parsed.searchParams.get('network_passphrase'), NETWORKS[network].passphrase);
    }
  }
});

test('rejects invalid inputs when building SEP-7 pay URI', () => {
  assert.throws(() => buildPayUri({ destination: 'bad', amount: '10', asset: 'XLM', network: 'testnet' }));
  assert.throws(() => buildPayUri({ destination: ME, amount: '0', asset: 'XLM', network: 'testnet' }));
  assert.throws(() => buildPayUri({ destination: ME, amount: '-5', asset: 'XLM', network: 'testnet' }));
  assert.throws(() => buildPayUri({ destination: ME, amount: '1.12345678', asset: 'XLM', network: 'testnet' }));
  assert.throws(() => buildPayUri({ destination: ME, amount: '10', asset: 'DOGE', network: 'testnet' }));
  assert.throws(() => buildPayUri({ destination: ME, amount: '10', asset: 'XLM', network: 'futurenet' }));
});
