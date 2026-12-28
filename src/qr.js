// Pure JS QR Code encoder (ISO/IEC 18004, Byte mode, ECC Level M, Versions 1-16).
// Zero dependencies so the app stays static with no build step.

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  EXP[i + 255] = x;
  LOG[x] = i;
  x = x & 0x80 ? ((x << 1) ^ 0x11d) & 0xff : x << 1;
}

function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
}

function rsGenerator(ecCount) {
  let gen = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i++) {
    const next = new Uint8Array(gen.length + 1);
    const root = EXP[i];
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], root);
    }
    gen = next;
  }
  return gen;
}

function rsRemainder(data, ecCount, gen) {
  const rem = new Uint8Array(ecCount);
  for (const b of data) {
    const factor = b ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    for (let i = 0; i < ecCount; i++) {
      rem[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return rem;
}

// [ecCodewordsPerBlock, totalBlocks, alignmentPositions] for ECC Level M, versions 1..16.
const VERSIONS = [
  null,
  [10, 1, []],
  [16, 1, [6, 18]],
  [26, 1, [6, 22]],
  [18, 2, [6, 26]],
  [24, 2, [6, 30]],
  [16, 4, [6, 34]],
  [18, 4, [6, 22, 38]],
  [22, 4, [6, 24, 42]],
  [22, 5, [6, 26, 46]],
  [26, 5, [6, 28, 50]],
  [30, 5, [6, 30, 54]],
  [22, 8, [6, 32, 58]],
  [22, 9, [6, 34, 62]],
  [24, 9, [6, 26, 46, 66]],
  [24, 10, [6, 26, 48, 70]],
  [28, 10, [6, 26, 50, 74]],
];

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

function createGrid(size, fill = false) {
  return Array.from({ length: size }, () => Array(size).fill(fill));
}

function setFinder(modules, isFunc, top, left) {
  const size = modules.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = top + dr;
      const c = left + dc;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
      modules[r][c] = dist !== 2 && dist !== 4;
      isFunc[r][c] = true;
    }
  }
}

function setAlignment(modules, isFunc, cr, cc) {
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      modules[cr + dr][cc + dc] = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      isFunc[cr + dr][cc + dc] = true;
    }
  }
}

function placeFunctionPatterns(version) {
  const size = version * 4 + 17;
  const modules = createGrid(size, false);
  const isFunc = createGrid(size, false);

  // Timing patterns
  for (let i = 0; i < size; i++) {
    const dark = i % 2 === 0;
    modules[6][i] = dark;
    modules[i][6] = dark;
    isFunc[6][i] = true;
    isFunc[i][6] = true;
  }

  // Finder patterns and separators
  setFinder(modules, isFunc, 0, 0);
  setFinder(modules, isFunc, 0, size - 7);
  setFinder(modules, isFunc, size - 7, 0);

  // Alignment patterns
  const align = VERSIONS[version][2];
  for (let i = 0; i < align.length; i++) {
    for (let j = 0; j < align.length; j++) {
      const inFinder =
        (i === 0 && j === 0) ||
        (i === 0 && j === align.length - 1) ||
        (i === align.length - 1 && j === 0);
      if (!inFinder) setAlignment(modules, isFunc, align[i], align[j]);
    }
  }

  // Dark module and format strips (populated per mask later)
  modules[size - 8][8] = true;
  isFunc[size - 8][8] = true;
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      isFunc[8][i] = true;
      isFunc[i][8] = true;
    }
  }
  for (let i = size - 8; i < size; i++) {
    isFunc[8][i] = true;
    isFunc[i][8] = true;
  }
  isFunc[size - 8][8] = true;

  // Version info for versions >= 7
  if (version >= 7) {
    let rem = version << 12;
    for (let i = 17; i >= 12; i--) {
      if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12);
    }
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      modules[b][a] = dark;
      modules[a][b] = dark;
      isFunc[b][a] = true;
      isFunc[a][b] = true;
    }
  }

  return { size, modules, isFunc };
}

function writeFormatInfo(modules, mask) {
  const size = modules.length;
  // ECC Level M = 0b00
  let rem = mask << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  }
  const bits = ((mask << 10) | rem) ^ 0x5412;

  for (let i = 0; i <= 5; i++) modules[i][8] = ((bits >>> i) & 1) === 1;
  modules[7][8] = ((bits >>> 6) & 1) === 1;
  modules[8][8] = ((bits >>> 7) & 1) === 1;
  modules[8][7] = ((bits >>> 8) & 1) === 1;
  for (let i = 9; i < 15; i++) modules[8][14 - i] = ((bits >>> i) & 1) === 1;

  for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = ((bits >>> i) & 1) === 1;
  for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = ((bits >>> i) & 1) === 1;
}

function totalCodewordsFor(isFunc) {
  let free = 0;
  for (const row of isFunc) {
    for (const func of row) if (!func) free++;
  }
  return Math.floor(free / 8);
}

function buildDataCodewords(bytes, version, dataCodewords) {
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  // Byte mode (0100) + character count (8 bits for v1..9, 16 bits for v10..16)
  pushBits(0b0100, 4);
  pushBits(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);

  const totalBits = dataCodewords * 8;
  for (let i = 0; i < 4 && bits.length < totalBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const out = new Uint8Array(dataCodewords);
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    out[i / 8] = byte;
  }
  for (let i = bits.length / 8, toggle = 0; i < dataCodewords; i++, toggle ^= 1) {
    out[i] = toggle ? 0x11 : 0xec;
  }
  return out;
}

function interleaveBlocks(data, ecCount, numBlocks) {
  const shortLen = Math.floor(data.length / numBlocks);
  const shortBlocks = numBlocks - (data.length % numBlocks);
  const gen = rsGenerator(ecCount);

  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let b = 0; b < numBlocks; b++) {
    const len = b < shortBlocks ? shortLen : shortLen + 1;
    const block = data.subarray(offset, offset + len);
    offset += len;
    dataBlocks.push(block);
    ecBlocks.push(rsRemainder(block, ecCount, gen));
  }

  const out = [];
  for (let i = 0; i < shortLen + 1; i++) {
    for (let b = 0; b < numBlocks; b++) {
      if (i < dataBlocks[b].length) out.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < ecCount; i++) {
    for (let b = 0; b < numBlocks; b++) out.push(ecBlocks[b][i]);
  }
  return out;
}

function placeCodewords(modules, isFunc, codewords) {
  const size = modules.length;
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (const c of [right, right - 1]) {
        if (!isFunc[r][c]) {
          let dark = false;
          if (bitIdx < totalBits) {
            dark = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          modules[r][c] = dark;
        }
      }
    }
    upward = !upward;
  }
}

function penaltyRun(line) {
  let score = 0;
  let run = 1;
  for (let i = 1; i < line.length; i++) {
    if (line[i] === line[i - 1]) {
      run++;
    } else {
      if (run >= 5) score += 3 + (run - 5);
      run = 1;
    }
  }
  if (run >= 5) score += 3 + (run - 5);
  return score;
}

function penaltyFinder(line) {
  let score = 0;
  const n = line.length;
  for (let i = 0; i <= n - 11; i++) {
    if (
      line[i] &&
      !line[i + 1] &&
      line[i + 2] &&
      line[i + 3] &&
      line[i + 4] &&
      !line[i + 5] &&
      line[i + 6] &&
      !line[i + 7] &&
      !line[i + 8] &&
      !line[i + 9] &&
      !line[i + 10]
    ) {
      score += 40;
    }
    if (
      !line[i] &&
      !line[i + 1] &&
      !line[i + 2] &&
      !line[i + 3] &&
      line[i + 4] &&
      !line[i + 5] &&
      line[i + 6] &&
      line[i + 7] &&
      line[i + 8] &&
      !line[i + 9] &&
      line[i + 10]
    ) {
      score += 40;
    }
  }
  return score;
}

function penaltyScore(modules) {
  const n = modules.length;
  let score = 0;
  let dark = 0;

  for (let r = 0; r < n; r++) {
    score += penaltyRun(modules[r]) + penaltyFinder(modules[r]);
    const col = new Array(n);
    for (let c = 0; c < n; c++) {
      col[c] = modules[c][r];
      if (modules[r][c]) dark++;
    }
    score += penaltyRun(col) + penaltyFinder(col);
  }

  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const m = modules[r][c];
      if (m === modules[r][c + 1] && m === modules[r + 1][c] && m === modules[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  const percent = (dark * 100) / (n * n);
  score += Math.floor(Math.abs(percent - 50) / 5) * 10;
  return score;
}

/** Encode a UTF-8 string into a QR code matrix (ECC Level M). */
export function encodeQr(text) {
  const bytes = new TextEncoder().encode(String(text));

  let chosen = null;
  for (let v = 1; v < VERSIONS.length; v++) {
    const [ecPerBlock, numBlocks] = VERSIONS[v];
    const base = placeFunctionPatterns(v);
    const totalCodewords = totalCodewordsFor(base.isFunc);
    const dataCodewords = totalCodewords - ecPerBlock * numBlocks;
    const headerBytes = v < 10 ? 2 : 3;
    if (bytes.length <= dataCodewords - headerBytes) {
      chosen = { v, ecPerBlock, numBlocks, dataCodewords, base };
      break;
    }
  }
  if (!chosen) throw new Error('Text exceeds maximum QR capacity');

  const { v, ecPerBlock, numBlocks, dataCodewords, base } = chosen;
  const data = buildDataCodewords(bytes, v, dataCodewords);
  const codewords = interleaveBlocks(data, ecPerBlock, numBlocks);
  placeCodewords(base.modules, base.isFunc, codewords);

  let bestModules = null;
  let bestScore = Infinity;
  for (let mask = 0; mask < MASKS.length; mask++) {
    const candidate = base.modules.map((row, r) =>
      row.map((val, c) => (base.isFunc[r][c] ? val : val !== MASKS[mask](r, c))),
    );
    writeFormatInfo(candidate, mask);
    const score = penaltyScore(candidate);
    if (score < bestScore) {
      bestScore = score;
      bestModules = candidate;
    }
  }

  return { version: v, size: base.size, modules: bestModules };
}

/** Build an SVG path `d` attribute covering all dark QR modules with quiet-zone offset. */
export function qrSvgPath(qr, quietZone = 4) {
  const parts = [];
  for (let r = 0; r < qr.size; r++) {
    let c = 0;
    while (c < qr.size) {
      if (!qr.modules[r][c]) {
        c++;
        continue;
      }
      const start = c;
      while (c < qr.size && qr.modules[r][c]) c++;
      parts.push(`M${start + quietZone} ${r + quietZone}h${c - start}v1h${start - c}z`);
    }
  }
  return { size: qr.size + quietZone * 2, path: parts.join('') };
}

/** Render text as a self-contained crisp black-on-white SVG string. */
export function renderQrSvg(text, quietZone = 4) {
  const qr = encodeQr(text);
  const { size, path } = qrSvgPath(qr, quietZone);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">` +
    `<rect width="${size}" height="${size}" fill="#ffffff"/>` +
    `<path d="${path}" fill="#000000"/>` +
    `</svg>`
  );
}
