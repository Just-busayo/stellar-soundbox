import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeQr, qrSvgPath, renderQrSvg } from '../src/qr.js';
import { NETWORKS, buildPayUri } from '../src/stellar.js';

const MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

const ALIGN = [
  null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
  [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54],
  [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74],
];

const EC_BLOCKS = [
  null, [10, 1], [16, 1], [26, 1], [18, 2], [24, 2], [16, 4], [18, 4], [22, 4],
  [22, 5], [26, 5], [30, 5], [22, 8], [22, 9], [24, 9], [24, 10], [28, 10],
];

function decodeQr(qr) {
  const { version, size, modules } = qr;
  assert.equal(size, version * 4 + 17);

  // Verify dark module and timing patterns
  assert.equal(modules[size - 8][8], true);
  for (let i = 8; i < size - 8; i++) {
    assert.equal(modules[6][i], i % 2 === 0);
    assert.equal(modules[i][6], i % 2 === 0);
  }

  // Decode and verify both copies of format information
  let fmt1 = 0;
  for (let i = 0; i <= 5; i++) fmt1 |= (modules[i][8] ? 1 : 0) << i;
  fmt1 |= (modules[7][8] ? 1 : 0) << 6;
  fmt1 |= (modules[8][8] ? 1 : 0) << 7;
  fmt1 |= (modules[8][7] ? 1 : 0) << 8;
  for (let i = 9; i < 15; i++) fmt1 |= (modules[8][14 - i] ? 1 : 0) << i;

  let fmt2 = 0;
  for (let i = 0; i < 8; i++) fmt2 |= (modules[8][size - 1 - i] ? 1 : 0) << i;
  for (let i = 8; i < 15; i++) fmt2 |= (modules[size - 15 + i][8] ? 1 : 0) << i;
  assert.equal(fmt1, fmt2);

  const unmaskedFmt = fmt1 ^ 0x5412;
  let rem = unmaskedFmt;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  }
  assert.equal(rem, 0, 'format info BCH check');
  const dataFmt = unmaskedFmt >>> 10;
  assert.equal(dataFmt >>> 3, 0b00, 'ECC level M');
  const mask = dataFmt & 0b111;

  // Build function-module mask so we can read back data bits
  const isFunc = Array.from({ length: size }, () => Array(size).fill(false));
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) isFunc[r][c] = true;
  for (let r = 0; r < 9; r++) for (let c = size - 8; c < size; c++) isFunc[r][c] = true;
  for (let r = size - 8; r < size; r++) for (let c = 0; c < 9; c++) isFunc[r][c] = true;
  for (let i = 0; i < size; i++) {
    isFunc[6][i] = true;
    isFunc[i][6] = true;
  }
  const align = ALIGN[version];
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === align.length - 1) || (i === align.length - 1 && j === 0)) continue;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) isFunc[align[i] + dr][align[j] + dc] = true;
    }
  }
  if (version >= 7) {
    for (let r = 0; r < 6; r++) for (let c = size - 11; c < size - 8; c++) {
      isFunc[r][c] = true;
      isFunc[c][r] = true;
    }
  }

  // Read zig-zag bits and unmask
  const bits = [];
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (const c of [right, right - 1]) {
        if (!isFunc[r][c]) {
          bits.push(modules[r][c] !== MASKS[mask](r, c) ? 1 : 0);
        }
      }
    }
    upward = !upward;
  }

  const [ecPerBlock, numBlocks] = EC_BLOCKS[version];
  const totalCodewords = Math.floor(bits.length / 8);
  const codewords = [];
  for (let i = 0; i + 7 < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    codewords.push(b);
  }

  // De-interleave data and EC codewords, then verify Reed-Solomon syndromes.
  const dataLen = totalCodewords - ecPerBlock * numBlocks;
  const shortLen = Math.floor(dataLen / numBlocks);
  const shortBlocks = numBlocks - (dataLen % numBlocks);
  const blocks = Array.from({ length: numBlocks }, () => []);
  const ecBlocks = Array.from({ length: numBlocks }, () => []);
  let idx = 0;
  for (let i = 0; i < shortLen; i++) {
    for (let b = 0; b < numBlocks; b++) blocks[b].push(codewords[idx++]);
  }
  for (let b = shortBlocks; b < numBlocks; b++) blocks[b].push(codewords[idx++]);
  for (let i = 0; i < ecPerBlock; i++) {
    for (let b = 0; b < numBlocks; b++) ecBlocks[b].push(codewords[idx++]);
  }

  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = EXP[i + 255] = x;
    LOG[x] = i;
    x = x & 0x80 ? ((x << 1) ^ 0x11d) & 0xff : x << 1;
  }
  for (let b = 0; b < numBlocks; b++) {
    const full = [...blocks[b], ...ecBlocks[b]];
    for (let root = 0; root < ecPerBlock; root++) {
      let acc = 0;
      const x = EXP[root];
      for (const coeff of full) {
        acc = (acc === 0 ? 0 : EXP[LOG[acc] + LOG[x]]) ^ coeff;
      }
      assert.equal(acc, 0, `RS syndrome zero for block ${b} root ${root}`);
    }
  }
  const dataStream = blocks.flat();

  // Parse Byte mode stream
  const dataBits = [];
  for (const byte of dataStream) {
    for (let i = 7; i >= 0; i--) dataBits.push((byte >>> i) & 1);
  }
  const readBits = (pos, len) => {
    let val = 0;
    for (let i = 0; i < len; i++) val = (val << 1) | dataBits[pos + i];
    return val;
  };
  assert.equal(readBits(0, 4), 0b0100, 'Byte mode');
  const lenBits = version < 10 ? 8 : 16;
  const byteCount = readBits(4, lenBits);
  const out = new Uint8Array(byteCount);
  for (let i = 0; i < byteCount; i++) {
    out[i] = readBits(4 + lenBits + i * 8, 8);
  }
  return new TextDecoder().decode(out);
}

test('encodes and round-trip decodes short and long SEP-7 URIs', () => {
  const shortText = 'HELLO WORLD';
  assert.equal(decodeQr(encodeQr(shortText)), shortText);

  const xlmUri = buildPayUri({
    destination: NETWORKS.testnet.usdcIssuer,
    amount: '25.5',
    asset: 'XLM',
    network: 'testnet',
  });
  assert.equal(decodeQr(encodeQr(xlmUri)), xlmUri);

  const usdcMainnetUri = buildPayUri({
    destination: NETWORKS.public.usdcIssuer,
    amount: '1500.1234567',
    asset: 'USDC',
    network: 'public',
  });
  const qr = encodeQr(usdcMainnetUri);
  assert.ok(qr.version >= 10, 'exercises >= v10 16-bit length and version info');
  assert.equal(decodeQr(qr), usdcMainnetUri);
});

test('renders crisp SVG with quiet zone', () => {
  const qr = encodeQr('web+stellar:pay?destination=test');
  const { size, path } = qrSvgPath(qr, 4);
  assert.equal(size, qr.size + 8);
  assert.ok(path.startsWith('M4 4'));

  const svg = renderQrSvg('web+stellar:pay?destination=test');
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 \d+ \d+"/);
  assert.match(svg, /fill="#ffffff"/);
  assert.match(svg, /fill="#000000"/);
});

test('rejects text beyond maximum QR capacity', () => {
  assert.throws(() => encodeQr('a'.repeat(500)));
});
