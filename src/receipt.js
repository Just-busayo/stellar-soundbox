import { explorerUrl, formatAmount } from './stellar.js';
import { formatWhen } from './when.js';

/**
 * Build a plain-text receipt for a verified payment.
 * Returns null for unknown/untrusted tokens.
 */
export function buildReceipt(payment, network = 'testnet') {
  if (!payment?.trusted) return null;

  const amount = formatAmount(payment.amount);
  const asset = payment.code;
  const time = formatWhen(payment.at);
  const link = explorerUrl(payment.hash, network);

  const lines = [
    'Stellar Soundbox Payment Receipt',
    `Amount: ${amount} ${asset}`,
    `Time: ${time}`,
  ];
  if (link) lines.push(`Transaction: ${link}`);

  return {
    title: `Payment Receipt: ${amount} ${asset}`,
    text: lines.join('\n'),
    amount,
    asset,
    time,
    link,
  };
}
