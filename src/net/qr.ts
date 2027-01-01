/**
 * QR code encoder (byte and alphanumeric modes, error correction L or M, versions 1-40), written for this
 * game from the public QR specification (ISO/IEC 18004). The join link (with lower-case letters) is drawn in
 * byte mode so a phone camera can open it; a code made only of 0-9, A-Z, space and $%*+-./: (the answer
 * code of phase 33) is drawn in the denser alphanumeric mode, chosen automatically.
 * Pure: returns a matrix of booleans (true = dark), no drawing.
 */

export type QrEcc = 'L' | 'M';
export type QrMode = 'byte' | 'alnum';

/** The 45 characters of the alphanumeric mode, in the order of their values (0-44). */
const ALNUM = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

/** True when the text fits the alphanumeric mode (no lower-case letters, no other symbols). */
export const isAlnum = (text: string): boolean => [...text].every((ch) => ALNUM.includes(ch));

// Error-correction codewords per block and number of blocks, by version (index 0 unused).
const ECC_PER_BLOCK: Record<QrEcc, readonly number[]> = {
  L: [
    0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
    30, 30,
  ],
  M: [
    0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28,
    28, 28,
  ],
};
const BLOCKS: Record<QrEcc, readonly number[]> = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
};
const ECC_BITS: Record<QrEcc, number> = { L: 1, M: 0 };

/** Modules left for data and error correction once the fixed patterns are drawn. */
export function rawDataModules(version: number): number {
  let n = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    n -= (25 * align - 10) * align - 55;
    if (version >= 7) n -= 36;
  }
  return n;
}

export const totalCodewords = (version: number): number => Math.floor(rawDataModules(version) / 8);
export const dataCodewords = (version: number, ecc: QrEcc): number => totalCodewords(version) - ECC_PER_BLOCK[ecc][version] * BLOCKS[ecc][version];

// ---------- Reed-Solomon over GF(256), polynomial 0x11D ----------

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
}
const gfMul = (a: number, b: number): number => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/** Generator polynomial of the given degree (highest term first, leading 1 dropped). */
export function rsGenerator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly.slice(1);
}

/** Error-correction codewords for one block. */
export function rsRemainder(data: readonly number[], degree: number): number[] {
  const gen = rsGenerator(degree);
  const rem = new Array<number>(degree).fill(0);
  for (const b of data) {
    const factor = b ^ rem.shift()!;
    rem.push(0);
    for (let i = 0; i < degree; i++) rem[i] ^= gfMul(gen[i], factor);
  }
  return rem;
}

// ---------- Data ----------

/** Bits of the length field, by version and mode. */
function lengthBits(version: number, mode: QrMode): number {
  if (mode === 'byte') return version < 10 ? 8 : 16;
  return version < 10 ? 9 : version < 27 ? 11 : 13;
}

/** Bits of the data itself: n bytes, or n characters (two per 11 bits, a last one in 6). */
function dataBits(n: number, mode: QrMode): number {
  return mode === 'byte' ? n * 8 : Math.floor(n / 2) * 11 + (n % 2) * 6;
}

/** Smallest version that holds `n` bytes (or characters) in the mode, or null when it does not fit in 40. */
export function pickVersion(n: number, ecc: QrEcc, mode: QrMode = 'byte'): number | null {
  for (let v = 1; v <= 40; v++) {
    const bits = 4 + lengthBits(v, mode) + dataBits(n, mode);
    if (bits <= dataCodewords(v, ecc) * 8) return v;
  }
  return null;
}

/**
 * Mode, length, data, terminator and padding as codewords. In byte mode `data` holds bytes; in
 * alphanumeric mode it holds the values of the characters (0-44, see ALNUM).
 */
export function dataStream(data: readonly number[], version: number, ecc: QrEcc, mode: QrMode = 'byte'): number[] {
  const bits: number[] = [];
  const put = (value: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  put(mode === 'byte' ? 0b0100 : 0b0010, 4);
  put(data.length, lengthBits(version, mode));
  if (mode === 'byte') for (const b of data) put(b, 8);
  else
    for (let i = 0; i < data.length; i += 2) {
      if (i + 1 < data.length) put(data[i] * 45 + data[i + 1], 11);
      else put(data[i], 6);
    }
  const capacity = dataCodewords(version, ecc) * 8;
  put(0, Math.min(4, capacity - bits.length));
  while (bits.length % 8) bits.push(0);
  const out: number[] = [];
  for (let i = 0; i < bits.length; i += 8) out.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; out.length < capacity / 8; pad ^= 0xec ^ 0x11) out.push(pad);
  return out;
}

/** Splits into blocks, adds error correction and interleaves, as the reader expects. */
export function interleave(data: readonly number[], version: number, ecc: QrEcc): number[] {
  const nBlocks = BLOCKS[ecc][version];
  const eccLen = ECC_PER_BLOCK[ecc][version];
  const total = totalCodewords(version);
  const shortLen = Math.floor(total / nBlocks);
  const nShort = nBlocks - (total % nBlocks);
  const blocks: number[][] = [];
  const eccs: number[][] = [];
  let k = 0;
  for (let i = 0; i < nBlocks; i++) {
    const len = shortLen - eccLen + (i < nShort ? 0 : 1);
    const block = data.slice(k, k + len);
    k += len;
    blocks.push(block);
    eccs.push(rsRemainder(block, eccLen));
  }
  const out: number[] = [];
  const longest = Math.max(...blocks.map((b) => b.length));
  for (let i = 0; i < longest; i++) for (const b of blocks) if (i < b.length) out.push(b[i]);
  for (let i = 0; i < eccLen; i++) for (const e of eccs) out.push(e[i]);
  return out;
}

// ---------- Matrix ----------

/** Centres of the alignment patterns (same list for rows and columns). */
export function alignmentPositions(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const size = version * 4 + 17;
  const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const out = [6];
  for (let pos = size - 7; out.length < count; pos -= step) out.splice(1, 0, pos);
  return out;
}

/** 15-bit format word (error level + mask, BCH protected and masked). */
export function formatBits(ecc: QrEcc, mask: number): number {
  const data = (ECC_BITS[ecc] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

/** 18-bit version word (versions 7+). */
export function versionBits(version: number): number {
  let rem = version;
  for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (version << 12) | rem;
}

const MASKS: Array<(r: number, c: number) => boolean> = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

class Grid {
  readonly dark: boolean[][];
  readonly fixed: boolean[][];
  constructor(readonly size: number) {
    this.dark = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
    this.fixed = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  }
  set(r: number, c: number, on: boolean): void {
    this.dark[r][c] = on;
    this.fixed[r][c] = true;
  }
}

function drawFixed(g: Grid, version: number): void {
  const n = g.size;
  // Timing lines.
  for (let i = 0; i < n; i++) {
    g.set(6, i, i % 2 === 0);
    g.set(i, 6, i % 2 === 0);
  }
  // Finder patterns with their light separators.
  for (const [r0, c0] of [
    [3, 3],
    [3, n - 4],
    [n - 4, 3],
  ]) {
    for (let dr = -4; dr <= 4; dr++) {
      for (let dc = -4; dc <= 4; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= n || c >= n) continue;
        const d = Math.max(Math.abs(dr), Math.abs(dc));
        g.set(r, c, d !== 2 && d !== 4);
      }
    }
  }
  // Alignment patterns (not over the finders).
  const pos = alignmentPositions(version);
  const last = pos.length - 1;
  pos.forEach((r, i) =>
    pos.forEach((c, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) g.set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
    }),
  );
  // Reserve the format areas (written after masking) and the dark module.
  drawFormat(g, 0);
  if (version >= 7) {
    const bits = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const on = ((bits >>> i) & 1) === 1;
      const a = n - 11 + (i % 3);
      const b = Math.floor(i / 3);
      g.set(b, a, on);
      g.set(a, b, on);
    }
  }
}

function drawFormat(g: Grid, bits: number): void {
  const n = g.size;
  const bit = (i: number) => ((bits >>> i) & 1) === 1;
  // Around the top-left finder.
  for (let i = 0; i <= 5; i++) g.set(i, 8, bit(i));
  g.set(7, 8, bit(6));
  g.set(8, 8, bit(7));
  g.set(8, 7, bit(8));
  for (let i = 9; i < 15; i++) g.set(8, 14 - i, bit(i));
  // Second copy: under the top-right finder and beside the bottom-left one.
  for (let i = 0; i < 8; i++) g.set(8, n - 1 - i, bit(i));
  for (let i = 8; i < 15; i++) g.set(n - 15 + i, 8, bit(i));
  g.set(n - 8, 8, true);
}

function placeData(g: Grid, codewords: readonly number[]): void {
  const n = g.size;
  let i = 0;
  const total = codewords.length * 8;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let v = 0; v < n; v++) {
      const r = upward ? n - 1 - v : v;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (g.fixed[r][c]) continue;
        g.dark[r][c] = i < total && ((codewords[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
        i++;
      }
    }
  }
}

function applyMask(g: Grid, mask: number): void {
  const f = MASKS[mask];
  for (let r = 0; r < g.size; r++) for (let c = 0; c < g.size; c++) if (!g.fixed[r][c] && f(r, c)) g.dark[r][c] = !g.dark[r][c];
}

/** Readability penalty (runs, blocks, finder look-alikes, balance); the lowest mask wins. */
export function penalty(m: readonly (readonly boolean[])[]): number {
  const n = m.length;
  let score = 0;
  const lines: boolean[][] = [];
  for (let i = 0; i < n; i++) {
    lines.push([...m[i]]);
    lines.push(m.map((row) => row[i]));
  }
  const look1 = [true, false, true, true, true, false, true, false, false, false, false];
  const look2 = [false, false, false, false, true, false, true, true, true, false, true];
  for (const line of lines) {
    let run = 1;
    for (let i = 1; i <= n; i++) {
      if (i < n && line[i] === line[i - 1]) run++;
      else {
        if (run >= 5) score += run - 2;
        run = 1;
      }
    }
    for (let i = 0; i + 11 <= n; i++) {
      if (look1.every((b, k) => line[i + k] === b) || look2.every((b, k) => line[i + k] === b)) score += 40;
    }
  }
  for (let r = 0; r + 1 < n; r++) {
    for (let c = 0; c + 1 < n; c++) {
      const v = m[r][c];
      if (m[r][c + 1] === v && m[r + 1][c] === v && m[r + 1][c + 1] === v) score += 3;
    }
  }
  let darkCount = 0;
  for (const row of m) for (const v of row) if (v) darkCount++;
  score += Math.floor(Math.abs((darkCount * 20) / (n * n) - 10)) * 10;
  return score;
}

export interface QrCode {
  version: number;
  ecc: QrEcc;
  mask: number;
  /** Mode chosen for the text: alphanumeric when it fits, byte otherwise. */
  mode: QrMode;
  size: number;
  /** [row][column], true = dark. */
  modules: boolean[][];
}

/** UTF-8 bytes (TextEncoder exists in browsers and Node). */
const utf8 = (text: string): number[] => [...new TextEncoder().encode(text)];

/** Encodes text (alphanumeric mode when it fits, byte mode otherwise); null when too long even for version 40. */
export function encodeQr(text: string, ecc: QrEcc = 'M', forceMask?: number): QrCode | null {
  const mode: QrMode = isAlnum(text) ? 'alnum' : 'byte';
  const data = mode === 'alnum' ? [...text].map((ch) => ALNUM.indexOf(ch)) : utf8(text);
  const version = pickVersion(data.length, ecc, mode);
  if (version === null) return null;
  const codewords = interleave(dataStream(data, version, ecc, mode), version, ecc);
  const size = version * 4 + 17;
  let best: { grid: Grid; mask: number; score: number } | null = null;
  for (let mask = 0; mask < 8; mask++) {
    if (forceMask !== undefined && mask !== forceMask) continue;
    const g = new Grid(size);
    drawFixed(g, version);
    placeData(g, codewords);
    applyMask(g, mask);
    drawFormat(g, formatBits(ecc, mask));
    const score = penalty(g.dark);
    if (!best || score < best.score) best = { grid: g, mask, score };
  }
  return { version, ecc, mask: best!.mask, mode, size, modules: best!.grid.dark };
}
