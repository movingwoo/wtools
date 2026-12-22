// RFC 7693, sequential mode. BLAKE2b uses low/high pairs of 32-bit words.
import { bytes, limit } from './bytes.js';

const IV64 = new Uint32Array([
  0xf3bcc908, 0x6a09e667, 0x84caa73b, 0xbb67ae85, 0xfe94f82b, 0x3c6ef372, 0x5f1d36f1, 0xa54ff53a,
  0xade682d1, 0x510e527f, 0x2b3e6c1f, 0x9b05688c, 0xfb41bd6b, 0x1f83d9ab, 0x137e2179, 0x5be0cd19,
]);
const IV32 = IV64.filter((_, i) => i % 2);
const SIGMA = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
  [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4],
  [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8],
  [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13],
  [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9],
  [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11],
  [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10],
  [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5],
  [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0],
];

// The two 16-by-32 products and the carry fit exactly in a Number.
export function highProduct(x, y) {
  return Math.floor(((x >>> 16) * y + Math.floor((x & 65535) * y / 65536)) / 65536);
}

// BLAKE2b adds a message word (or zero). Argon2 instead adds twice the
// product of the two low halves. Both use the same rotations and carries.
function add(v, a, b, message, index) {
  const x = v[a], y = v[b];
  let low = 0, high = 0;
  if (!message) {
    low = 2 * (Math.imul(x, y) >>> 0);
    high = 2 * highProduct(x, y);
  } else if (index !== undefined) {
    low = message[index]; high = message[index + 1];
  }
  const sum = x + y + low;
  v[a] = sum;
  v[a + 1] += v[b + 1] + high + Math.floor(sum / 0x100000000);
}

export function mix64(v, a, b, c, d, m, x, y) {
  add(v, a, b, m, x);
  let lo = v[d] ^ v[a], hi = v[d + 1] ^ v[a + 1];
  v[d] = hi; v[d + 1] = lo;
  add(v, c, d, m);
  lo = v[b] ^ v[c]; hi = v[b + 1] ^ v[c + 1];
  v[b] = (lo >>> 24) | (hi << 8); v[b + 1] = (hi >>> 24) | (lo << 8);
  add(v, a, b, m, y);
  lo = v[d] ^ v[a]; hi = v[d + 1] ^ v[a + 1];
  v[d] = (lo >>> 16) | (hi << 16); v[d + 1] = (hi >>> 16) | (lo << 16);
  add(v, c, d, m);
  lo = v[b] ^ v[c]; hi = v[b + 1] ^ v[c + 1];
  v[b] = (lo << 1) | (hi >>> 31); v[b + 1] = (hi << 1) | (lo >>> 31);
}

function mix32(v, a, b, c, d, x, y) {
  v[a] += v[b] + x;
  let t = v[d] ^ v[a]; v[d] = (t >>> 16) | (t << 16);
  v[c] += v[d];
  t = v[b] ^ v[c]; v[b] = (t >>> 12) | (t << 20);
  v[a] += v[b] + y;
  t = v[d] ^ v[a]; v[d] = (t >>> 8) | (t << 24);
  v[c] += v[d];
  t = v[b] ^ v[c]; v[b] = (t >>> 7) | (t << 25);
}

// BLAKE3 reuses the BLAKE2s mixing function with a different schedule.
export function rounds32(v, m, schedule) {
  for (const s of schedule) {
    for (let i = 0; i < 4; i++) mix32(v, i, i + 4, i + 8, i + 12, m[s[2 * i]], m[s[2 * i + 1]]);
    for (let i = 0; i < 4; i++) mix32(v, i, 4 + (i + 1) % 4, 8 + (i + 2) % 4, 12 + (i + 3) % 4,
      m[s[8 + 2 * i]], m[s[9 + 2 * i]]);
  }
}

export function littleEndian(words) {
  const data = new Uint8Array(words.byteLength);
  const view = new DataView(data.buffer);
  for (let i = 0; i < words.length; i++) view.setUint32(4 * i, words[i], true);
  return data;
}

function blake2(input, length, key, iv) {
  limit(input);
  const size = iv.byteLength, wide = size === 64;
  if (!Number.isInteger(length) || length < 1 || length > size) throw new Error('BLAKE2 출력 길이가 올바르지 않습니다.');
  if (bytes(key).length > size) throw new Error(`BLAKE2${wide ? 'b' : 's'} 키는 최대 ${size}바이트입니다.`);
  const h = iv.slice(), m = new Uint32Array(iv.length * 2), v = new Uint32Array(m.length);
  const block = new Uint8Array(size * 2), view = new DataView(block.buffer);
  h[0] ^= 0x01010000 | (key.length << 8) | length;
  // Count the padded key as a full block, even when it is the only block.
  const offset = key.length ? block.length : 0;
  const total = Math.max(1, offset + input.length);
  try {
    for (let pos = 0; pos < total; pos += block.length) {
      const start = pos - offset;
      const end = Math.min(start + block.length, input.length);
      if (end - start < block.length) block.fill(0);
      block.set(start < 0 ? key : input.subarray(start, end));
      for (let i = 0; i < m.length; i++) m[i] = view.getUint32(4 * i, true);
      v.set(h); v.set(iv, h.length);
      v[wide ? 24 : 12] ^= end + offset;
      if (end === input.length) {
        if (wide) { v[28] ^= -1; v[29] ^= -1; }
        else v[14] ^= -1;
      }
      if (wide) {
        for (let r = 0; r < 12; r++) {
          const s = SIGMA[r % 10];
          for (let i = 0; i < 8; i += 2) mix64(v, i, i + 8, i + 16, i + 24, m, 2 * s[i], 2 * s[i + 1]);
          for (let i = 0; i < 8; i += 2) mix64(v, i, 8 + (i + 2) % 8, 16 + (i + 4) % 8, 24 + (i + 6) % 8,
            m, 2 * s[i + 8], 2 * s[i + 9]);
        }
      } else rounds32(v, m, SIGMA);
      for (let i = 0; i < h.length; i++) h[i] ^= v[i] ^ v[i + h.length];
    }
    const result = littleEndian(h);
    result.fill(0, length);
    return result.subarray(0, length);
  } finally { block.fill(0); m.fill(0); v.fill(0); h.fill(0); }
}

export function blake2b(input, length = 64, key = new Uint8Array()) {
  return blake2(input, length, key, IV64);
}

export function blake2s(input, length = 32, key = new Uint8Array()) {
  return blake2(input, length, key, IV32);
}

export function initialWords32() { return IV32.slice(); }
