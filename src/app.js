import { NETWORKS, isValidAccount, checkAccount, parsePayments, fetchOlderPayments, toStroops, formatAmount, explorerUrl, buildPayUri } from './stellar.js';
import { PHRASES, announcement, connectionAnnouncement, sampleAnnouncement } from './announce.js';
import { DROP_NOTICE_DELAY, DROP_ALERT_DELAY, createDropWatcher } from './connection.js';
import { networkName, networkNotice } from './network.js';
import { formatWhen } from './when.js';
import { clearSecretKey, explainAddress, explainUnfunded } from './address.js';
import { loadSettings, saveSettings } from './settings.js';
import { RATES, speechRate } from './rate.js';
import { isReleased, toggleReleased } from './released.js';
import { fetchMemo } from './memo.js';
import { encodeQr, renderQrSvg } from './qr.js';
import { muteButton } from './mute.js';
import { speechWarning } from './speech.js';
import { clearHistory, loadHistory, savePayment } from './history.js';
import { buildReceipt } from './receipt.js';

const $ = (id) => document.getElementById(id);
const seen = new Set();
const REOPEN_DELAY = 5_000;
let stream = null;
let controller = null;
let reopenTimer = null;
let listeningOn = null;
let muted = false;
let olderCursor = '';

const dropNotice = createDropWatcher({
  delay: DROP_NOTICE_DELAY,
  onDrop: () => setStatus('retrying', 'Connection lost. Retrying…'),
});
const dropAlert = createDropWatcher({
  delay: DROP_ALERT_DELAY,
  onDrop: () => speak(connectionAnnouncement('lost', $('lang').value)),
  onRecover: () => speak(connectionAnnouncement('restored', $('lang').value)),
});

for (const [value, { label }] of Object.entries(PHRASES)) {
  $('lang').add(new Option(label, value));
}
for (const [value, { label }] of Object.entries(RATES)) {
  $('rate').add(new Option(label, value));
}
$('rate').value = 'normal';

const saved = loadSettings();
if (saved.account) $('account').value = saved.account;
if (saved.network) $('network').value = saved.network;
if (saved.lang) $('lang').value = saved.lang;
if (saved.minimum !== undefined) $('minimum').value = saved.minimum;
if (saved.rate) $('rate').value = saved.rate;
showNetwork();

const warning = speechWarning('speechSynthesis' in window);
if (warning) {
  $('speech-warning').textContent = warning;
  $('speech-warning').hidden = false;
}

let theme = saved.theme;

function activeTheme() {
  if (theme === 'light' || theme === 'dark') return theme;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme() {
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.dataset.theme = theme;
  }
  const dark = activeTheme() === 'dark';
  $('theme').textContent = dark ? 'Light mode' : 'Dark mode';
  $('theme').setAttribute('aria-pressed', String(dark));
}

applyTheme();

function saveCurrentSettings() {
  saveSettings({
    account: $('account').value.trim(),
    network: $('network').value,
    lang: $('lang').value,
    minimum: $('minimum').value.trim(),
    rate: $('rate').value,
    theme,
  });
}

$('theme').addEventListener('click', () => {
  theme = activeTheme() === 'dark' ? 'light' : 'dark';
  applyTheme();
  saveCurrentSettings();
});

function applyMute() {
  const { text, pressed } = muteButton(muted);
  $('mute').textContent = text;
  $('mute').setAttribute('aria-pressed', pressed);
}

$('mute').addEventListener('click', () => {
  muted = !muted;
  // Stop anything being read out right now, too.
  if (muted && 'speechSynthesis' in window) speechSynthesis.cancel();
  applyMute();
});

/** `state` picks the colour and shape: stopped, connecting, listening or retrying. */
function setStatus(state, text) {
  $('status').dataset.state = state;
  // Screen readers may repeat text that is set again on every retry.
  if ($('status').textContent !== text) $('status').textContent = text;
}

function showNetwork() {
  const network = $('network').value;
  $('network-banner').dataset.network = network;
  $('network-banner').textContent = networkNotice(network, listeningOn);
}

function speak(text) {
  // Muted: payments are still listed, just not read aloud.
  if (muted) return;
  if (!('speechSynthesis' in window)) return;
  const utterance = new SpeechSynthesisUtterance(text);
  // Slower speech is easier to catch in a noisy market.
  utterance.rate = speechRate($('rate').value);
  speechSynthesis.speak(utterance);
}

function show(payment, network, { append = false } = {}) {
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

    const receiptBtn = document.createElement('button');
    receiptBtn.type = 'button';
    receiptBtn.textContent = 'Receipt';
    receiptBtn.addEventListener('click', async () => {
      const receipt = buildReceipt(payment, network);
      if (!receipt) return;
      if (navigator.share) {
        try {
          await navigator.share({
            title: receipt.title,
            text: receipt.text,
            ...(receipt.link ? { url: receipt.link } : {}),
          });
          return;
        } catch (err) {
          if (err?.name === 'AbortError') return;
        }
      }
      const popup = window.open('', '_blank', 'width=420,height=480');
      if (popup) {
        const pre = popup.document.createElement('pre');
        pre.textContent = receipt.text;
        popup.document.body.append(pre);
        popup.print();
      } else {
        window.print();
      }
    });
    item.append(' ', receiptBtn);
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
  if (append) $('payments').append(item);
  else $('payments').prepend(item);
  return item;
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

function resetListening() {
  controller?.abort();
  controller = null;
  stream?.close();
  stream = null;
  clearTimeout(reopenTimer);
  dropNotice.reset();
  dropAlert.reset();
  listeningOn = null;
  showNetwork();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  $('start').textContent = 'Start listening';
}

function stop() {
  resetListening();
  setStatus('stopped', 'Stopped');
}

// Rows added before midnight need the date once the day changes.
setInterval(() => {
  for (const time of document.querySelectorAll('#payments time')) {
    const text = formatWhen(time.dateTime);
    if (time.textContent !== text) time.textContent = text;
  }
}, 60_000);

// Clear a pasted secret key straight away, without waiting for Start.
function renderSavedHistory() {
  const account = $('account').value.trim();
  const network = $('network').value;
  $('payments').replaceChildren();
  seen.clear();
  if (!isValidAccount(account)) return;
  for (const payment of [...loadHistory(account, network)].reverse()) {
    seen.add(payment.id);
    show(payment, network);
  }
}

renderSavedHistory();

$('clear-history').addEventListener('click', () => {
  const account = $('account').value.trim();
  const network = $('network').value;
  if (!isValidAccount(account)) {
    $('status').textContent = explainAddress(account);
    return;
  }
  if (!window.confirm(`Clear saved payment history for ${account.slice(0, 6)}… on ${networkName(network)}?`)) {
    return;
  }
  clearHistory(account, network);
  renderSavedHistory();
});

$('account').addEventListener('input', () => {
  $('qr-box').hidden = true;
  olderCursor = '';
  $('history-status').textContent = '';
  if (clearSecretKey($('account'), $('status'))) return;
  const account = $('account').value.trim();
  if (account === '' || isValidAccount(account)) {
    saveCurrentSettings();
    renderSavedHistory();
  }
});

for (const id of ['network', 'lang', 'minimum', 'rate']) {
  $(id).addEventListener('input', saveCurrentSettings);
  $(id).addEventListener('change', saveCurrentSettings);
}

$('network').addEventListener('change', () => {
  $('qr-box').hidden = true;
  olderCursor = '';
  $('history-status').textContent = '';
  showNetwork();
  renderSavedHistory();
});

$('qr-form').addEventListener('submit', (event) => {
  event.preventDefault();
  $('qr-box').hidden = true;
  if (clearSecretKey($('account'), $('qr-status'))) return;

  const destination = $('account').value.trim();
  const network = $('network').value;
  if (!isValidAccount(destination)) {
    $('qr-status').textContent = explainAddress(destination);
    return;
  }

  const amount = $('pay-amount').value.trim();
  const asset = $('pay-asset').value;
  let uri;
  try {
    uri = buildPayUri({ destination, amount, asset, network });
  } catch {
    $('qr-status').textContent = 'Enter an amount greater than 0.';
    return;
  }

  renderQrSvg(encodeQr(uri), $('qr-code'));
  $('qr-status').textContent = '';
  $('qr-summary').textContent = `Requesting ${formatAmount(amount)} ${asset} on ${network}`;
  $('qr-box').hidden = false;
});

function openStream(account, network, minimum, cursor = 'now') {
  const source = new EventSource(
    `${NETWORKS[network].horizon}/accounts/${account}/payments?cursor=${encodeURIComponent(cursor)}`,
  );
  stream = source;
  let lastCursor = cursor;
  source.onopen = () => {
    setStatus('listening', `Listening on ${networkName(network)}`);
    dropNotice.connected();
    dropAlert.connected();
  };
  source.onerror = () => {
    dropNotice.lost();
    dropAlert.lost();
    // The browser retries network errors itself but gives up on an HTTP error, so reopen then.
    if (source.readyState === EventSource.CLOSED) {
      reopenTimer = setTimeout(openStream, REOPEN_DELAY, account, network, minimum, lastCursor);
    }
  };
  source.onmessage = (message) => {
    lastCursor = message.lastEventId || lastCursor;
    for (const payment of parsePayments(JSON.parse(message.data), account, network)) {
      if (seen.has(payment.id)) continue;
      seen.add(payment.id);
      // The minimum hides spam dust.
      if (toStroops(payment.amount) < minimum) continue;
      savePayment(account, network, payment);
      show(payment, network);
      speak(announcement(payment, $('lang').value));
      // Not awaited: the alert never waits for the memo.
      showMemo($('payments').firstElementChild, payment, network);
    }
  };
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
  setStatus('connecting', 'Checking account…');
  $('start').textContent = 'Stop';
  listeningOn = network;
  showNetwork();

  const currentController = new AbortController();
  controller = currentController;
  const result = await checkAccount(account, network, { signal: currentController.signal });
  if (controller !== currentController || result.status === 'aborted') return;
  controller = null;

  if (result.status === 'unfunded') {
    resetListening();
    setStatus('stopped', explainUnfunded(network));
    return;
  }
  if (result.status !== 'funded') {
    resetListening();
    setStatus('stopped', 'Could not check account on Horizon. Check your connection and try again.');
    return;
  }

  setStatus('connecting', 'Connecting…');
  openStream(account, network, minimum);
});

// Check the volume without waiting for a real payment. Nothing is added to the list.
$('test-voice').addEventListener('click', () => {
  speak(sampleAnnouncement($('lang').value));
});

$('load-older').addEventListener('click', async () => {
  if (clearSecretKey($('account'), $('history-status'))) return;
  const account = $('account').value.trim();
  const network = $('network').value;
  if (!isValidAccount(account)) {
    $('history-status').textContent = explainAddress(account);
    return;
  }
  $('load-older').disabled = true;
  $('history-status').textContent = 'Loading older payments…';
  try {
    const page = await fetchOlderPayments({ account, network, cursor: olderCursor });
    let added = 0;
    for (const payment of page.payments) {
      if (seen.has(payment.id)) continue;
      seen.add(payment.id);
      const item = show(payment, network, { append: true });
      showMemo(item, payment, network);
      added += 1;
    }
    olderCursor = page.nextCursor ?? olderCursor;
    $('history-status').textContent = page.hasMore
      ? `Loaded ${added} older payment(s).`
      : added > 0
        ? `Loaded ${added} older payment(s). No older payments found.`
        : 'No older payments found.';
  } catch {
    $('history-status').textContent = 'Could not load older payments from Horizon.';
  } finally {
    $('load-older').disabled = false;
  }
});
