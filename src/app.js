import { NETWORKS, isValidAccount, parsePayments, toStroops, formatAmount, buildPayUri } from './stellar.js';
import { encodeQr, qrSvgPath } from './qr.js';
import { NETWORKS, isValidAccount, parsePayments, toStroops, formatAmount, explorerUrl } from './stellar.js';
import { NETWORKS, isValidAccount, checkAccount, parsePayments, toStroops, formatAmount } from './stellar.js';
import { PHRASES, announcement } from './announce.js';
import { formatWhen } from './when.js';
import { clearSecretKey, explainAddress, explainUnfunded } from './address.js';
import { clearSecretKey, explainAddress } from './address.js';
import { loadSettings, saveSettings } from './settings.js';
import { isReleased, toggleReleased } from './released.js';
import { fetchMemo } from './memo.js';

const $ = (id) => document.getElementById(id);
const seen = new Set();
let stream = null;
let controller = null;

for (const [value, { label }] of Object.entries(PHRASES)) {
  $('lang').add(new Option(label, value));
}

const saved = loadSettings();
if (saved.account) $('account').value = saved.account;
if (saved.network) $('network').value = saved.network;
if (saved.lang) $('lang').value = saved.lang;
if (saved.minimum !== undefined) $('minimum').value = saved.minimum;

function saveCurrentSettings() {
  saveSettings({
    account: $('account').value.trim(),
    network: $('network').value,
    lang: $('lang').value,
    minimum: $('minimum').value.trim(),
  });
}

function speak(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}

function show(payment, network) {
  const item = document.createElement('li');
  item.className = payment.trusted ? 'ok' : 'bad';
  const asset = payment.trusted ? payment.code : `${payment.code} (UNKNOWN TOKEN)`;
  item.textContent =
    `${formatAmount(payment.amount)} ${asset} from ` +
    `${payment.from.slice(0, 4)}…${payment.from.slice(-4)} at `;
  const time = document.createElement('time');
  time.dateTime = payment.at;
  time.textContent = formatWhen(payment.at);
  item.append(time);
  if (payment.trusted && payment.id) {
    const btn = document.createElement('button');
    btn.type = 'button';
    const updateLabel = (done) => {
      btn.textContent = done ? 'Goods released' : 'Mark released';
      btn.setAttribute('aria-pressed', String(done));
    };
    updateLabel(isReleased(payment.id));
    btn.addEventListener('click', () => updateLabel(toggleReleased(payment.id)));
    item.append(' ', btn);
  }
  const url = explorerUrl(payment.hash, network);
  if (url) {
    const link = document.createElement('a');
    link.href = url;
    // A new tab, so this page keeps listening.
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'View on Stellar Expert';
    item.append(' ', link);
  }
  $('payments').prepend(item);
}

async function showMemo(item, payment, network) {
  const memo = await fetchMemo(payment.hash, network);
  if (memo === null) return;
  const row = document.createElement('div');
  // The sender writes the memo, so keep it as text and isolate its direction.
  const text = document.createElement('bdi');
  text.textContent = memo;
  row.append('Memo: ', text);
  item.append(row);
}

function stop() {
function resetListening() {
  controller?.abort();
  controller = null;
  stream?.close();
  stream = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  $('start').textContent = 'Start listening';
}

function stop() {
  resetListening();
  $('status').textContent = 'Stopped';
}

function hideQr() {
  $('qr-box').hidden = true;
  $('qr-code').replaceChildren();
  $('qr-summary').textContent = '';
  $('qr-link').removeAttribute('href');
}

function buildQrSvgElement(uri) {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const qr = encodeQr(uri);
  const { size, path } = qrSvgPath(qr);

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Payment QR code');

  const bg = document.createElementNS(SVG_NS, 'rect');
  bg.setAttribute('width', String(size));
  bg.setAttribute('height', String(size));
  bg.setAttribute('fill', '#ffffff');

  const fg = document.createElementNS(SVG_NS, 'path');
  fg.setAttribute('d', path);
  fg.setAttribute('fill', '#000000');

  svg.append(bg, fg);
  return svg;
}

function showRequestQr({ quiet = false } = {}) {
  if (clearSecretKey($('account'), $('request-status'))) {
    hideQr();
    return;
  }
  const destination = $('account').value.trim();
  const network = $('network').value;
  const amount = $('request-amount').value.trim();
  const asset = $('request-asset').value;

  if (!isValidAccount(destination)) {
    hideQr();
    if (!quiet) $('request-status').textContent = explainAddress(destination);
    return;
  }
  if (!amount) {
    hideQr();
    if (!quiet) $('request-status').textContent = 'Enter an amount to request.';
    return;
  }

  let uri;
  try {
    uri = buildPayUri({ destination, amount, asset, network });
  } catch {
    hideQr();
    if (!quiet) $('request-status').textContent = 'Amount must be a positive number (up to 7 decimals).';
    return;
  }

  const normalizedAmount = new URL(uri).searchParams.get('amount');
  const netLabel = network === 'public' ? 'Mainnet' : 'Testnet';
  $('qr-code').replaceChildren(buildQrSvgElement(uri));
  $('qr-summary').textContent = `${formatAmount(normalizedAmount)} ${asset} on ${netLabel}`;
  $('qr-link').href = uri;
  $('request-status').textContent = '';
  $('qr-box').hidden = false;
}

// Clear a pasted secret key straight away, without waiting for Start.
$('account').addEventListener('input', () => {
  if (clearSecretKey($('account'), $('status'))) return hideQr();
  if (!$('qr-box').hidden) showRequestQr({ quiet: true });
});

for (const id of ['network', 'request-amount', 'request-asset']) {
  const refresh = () => {
    if (!$('qr-box').hidden) showRequestQr({ quiet: true });
  };
  $(id).addEventListener('input', refresh);
  $(id).addEventListener('change', refresh);
}

$('request-form').addEventListener('submit', (event) => {
  event.preventDefault();
  showRequestQr();
});

$('hide-qr').addEventListener('click', () => {
  hideQr();
  $('request-status').textContent = '';
});
// Rows added before midnight need the date once the day changes.
setInterval(() => {
  for (const time of document.querySelectorAll('#payments time')) {
    const text = formatWhen(time.dateTime);
    if (time.textContent !== text) time.textContent = text;
  }
}, 60_000);

// Clear a pasted secret key straight away, without waiting for Start.
$('account').addEventListener('input', () => {
  if (clearSecretKey($('account'), $('status'))) return;
  const account = $('account').value.trim();
  if (account === '' || isValidAccount(account)) saveCurrentSettings();
});

for (const id of ['network', 'lang', 'minimum']) {
  $(id).addEventListener('input', saveCurrentSettings);
  $(id).addEventListener('change', saveCurrentSettings);
}

$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (stream || controller) return stop();

  if (clearSecretKey($('account'), $('status'))) return;
  const account = $('account').value.trim();
  const network = $('network').value;
  if (!isValidAccount(account)) {
    $('status').textContent = explainAddress(account);
    return;
  }
  let minimum;
  try {
    minimum = toStroops($('minimum').value || '0');
  } catch {
    $('status').textContent = 'Minimum amount must be a number.';
    return;
  }
  saveCurrentSettings();

  // Browsers only allow speech after a tap, so speak once here.
  speak('Soundbox ready');
  $('status').textContent = 'Checking account…';
  $('start').textContent = 'Stop';

  const currentController = new AbortController();
  controller = currentController;
  const result = await checkAccount(account, network, { signal: currentController.signal });
  if (controller !== currentController || result.status === 'aborted') return;
  controller = null;

  if (result.status === 'unfunded') {
    resetListening();
    $('status').textContent = explainUnfunded(network);
    return;
  }
  if (result.status !== 'funded') {
    resetListening();
    $('status').textContent = 'Could not check account on Horizon. Check your connection and try again.';
    return;
  }

  $('status').textContent = 'Connecting…';

  stream = new EventSource(
    `${NETWORKS[network].horizon}/accounts/${account}/payments?cursor=now`,
  );
  stream.onopen = () => ($('status').textContent = `Listening on ${network}`);
  stream.onerror = () => ($('status').textContent = 'Connection lost. Retrying…');
  stream.onmessage = (message) => {
    for (const payment of parsePayments(JSON.parse(message.data), account, network)) {
      if (seen.has(payment.id)) continue;
      seen.add(payment.id);
      // The minimum hides spam dust.
      if (toStroops(payment.amount) < minimum) continue;
      show(payment, network);
      speak(announcement(payment, $('lang').value));
      // Not awaited: the alert never waits for the memo.
      showMemo($('payments').firstElementChild, payment, network);
    }
  };
});
