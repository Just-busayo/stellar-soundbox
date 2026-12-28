import { NETWORKS, isValidAccount, parsePayments, toStroops, formatAmount, buildPayUri } from './stellar.js';
import { encodeQr, qrSvgPath } from './qr.js';
import { PHRASES, announcement } from './announce.js';
import { clearSecretKey, explainAddress } from './address.js';

const $ = (id) => document.getElementById(id);
const seen = new Set();
let stream = null;

for (const [value, { label }] of Object.entries(PHRASES)) {
  $('lang').add(new Option(label, value));
}

function speak(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}

function show(payment) {
  const item = document.createElement('li');
  item.className = payment.trusted ? 'ok' : 'bad';
  const asset = payment.trusted ? payment.code : `${payment.code} (UNKNOWN TOKEN)`;
  item.textContent =
    `${formatAmount(payment.amount)} ${asset} from ` +
    `${payment.from.slice(0, 4)}…${payment.from.slice(-4)} at ` +
    new Date(payment.at).toLocaleTimeString();
  $('payments').prepend(item);
}

function stop() {
  stream?.close();
  stream = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  $('start').textContent = 'Start listening';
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

$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (stream) return stop();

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

  // Browsers only allow speech after a tap, so speak once here.
  speak('Soundbox ready');
  $('status').textContent = 'Connecting…';
  $('start').textContent = 'Stop';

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
      show(payment);
      speak(announcement(payment, $('lang').value));
    }
  };
});
