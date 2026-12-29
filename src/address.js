// Explains address mistakes. Never log, store or repeat what was typed: it may be a secret key.

const SECRET_WARNING =
  'Warning: that looks like a secret key (starts with S), so it was cleared. ' +
  'Never share it with anyone. Paste your public address, which starts with G.';

/** True for anything shaped like a secret key, even if it is cut short, spaced out or lowercase. */
export function looksLikeSecretKey(input) {
  return /^S[A-Z2-7]{20,}$/i.test(input.replace(/\s+/g, ''));
}

/** Clears the field and shows a warning if it holds a secret key. Returns true if it did. */
export function clearSecretKey(field, status) {
  if (!looksLikeSecretKey(field.value)) return false;
  field.value = '';
  status.textContent = SECRET_WARNING;
  return true;
}

/** Says what is wrong with an address that failed isValidAccount. */
export function explainAddress(address) {
  if (address === '') return 'Enter your public address. It starts with G.';
  if (/^M[A-Z2-7]{68}$/.test(address)) {
    return 'That is a muxed address (starts with M). Use the public address that starts with G.';
  }
  if (/^C[A-Z2-7]{55}$/.test(address)) {
    return 'That is a contract address (starts with C). Use the public address that starts with G.';
  }
  if (!/^G/i.test(address)) return 'That is not a Stellar address. A public address starts with G.';
  if (address.length !== 56) {
    return `A public address has 56 characters, but this one has ${address.length}. Copy the whole address.`;
  }
  if (/^G[A-Z2-7]{55}$/i.test(address) && address !== address.toUpperCase()) {
    return 'A public address uses capital letters only. Copy it again from your wallet.';
  }
  return 'That address has a typing mistake. Copy it again from your wallet.';
}

/** Explains how to fund an address that is valid on Stellar but not yet on the ledger. */
export function explainUnfunded(network = 'testnet') {
  if (network === 'public') {
    return (
      'This mainnet account is not funded yet. ' +
      'Send at least 1 XLM from another wallet or exchange to activate it, then try again.'
    );
  }
  return (
    'This testnet account is not funded yet. ' +
    'Fund it with test XLM using Friendbot in Stellar Lab (lab.stellar.org), then try again.'
  );
}
