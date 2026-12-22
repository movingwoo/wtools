// XXH3, seed zero. Compute the 64-bit and 128-bit results together.
import { limit, unhex } from './bytes.js';

// The 192-byte default secret defined by the xxHash specification.
const SECRET = new DataView(unhex(
  'b8fe6c3923a44bbe7c01812cf721ad1c' + 'ded46de9839097db7240a4a4b7b3671f' +
  'cb79e64eccc0e578825ad07dccff7221' + 'b8084674f743248ee03590e6813a264c' +
  '3c2852bb91c300cb88d0658b1b532ea3' + '71644897a20df94e3819ef46a9deacd8' +
  'a8fa763fe39c343ff9dcbbc7c70b4f1d' + '8a51e04bcdb45931c89f7ec9d9787364' +
  'eac5ac8334d3ebc3c581a0fffa1363eb' + '170ddd51b7f0da49d316552629d4689e' +
  '2b16be587d47a1fc8ff8b8d17ad031ce' + '45cb3a8f95160428afd7fbcabb4b407e'
).buffer);
const P1 = 0x9e3779b185ebca87n, P2 = 0xc2b2ae3d27d4eb4fn, P3 = 0x165667b19e3779f9n;
const P4 = 0x85ebca77c2b2ae63n, P5 = 0x27d4eb2f165667c5n, MX2 = 0x9fb21c651e98df25n;
const A = 0x9e3779b1n, B = 0x85ebca77n, C = 0xc2b2ae3dn;
const mask = 0xffffffffffffffffn;
const secret = i => SECRET.getBigUint64(i, true);
const flip = i => secret(i) ^ secret(i + 8);
const join = (lo, hi) => (hi << 64n) | lo;
const shift = (x, n) => x ^ (x >> n);
const rotate = (x, n) => ((x << n) & mask) | (x >> (64n - n));
const fold = x => (x & mask) ^ (x >> 64n);

function avalanche(x) {
  return shift((shift(x & mask, 37n) * 0x165667919e3779f9n) & mask, 32n);
}

function avalanche64(x) {
  x = (shift(x, 33n) * P2) & mask;
  x = (shift(x, 29n) * P3) & mask;
  return shift(x, 32n);
}

function short(view, n) {
  if (!n) return [avalanche64(flip(56)), join(avalanche64(flip(64)), avalanche64(flip(80)))];
  const swap = new DataView(new ArrayBuffer(8));
  if (n <= 3) {
    const mix = (word, i) => avalanche64(BigInt((word ^ SECRET.getUint32(i, true) ^ SECRET.getUint32(i + 4, true)) >>> 0));
    const word = view.getUint8(n - 1) | (n << 8) | (view.getUint8(0) << 16) | (view.getUint8(n >> 1) << 24);
    swap.setUint32(0, word);
    const rev = swap.getUint32(0, true), lo = mix(word, 0);
    return [lo, join(lo, mix((rev << 13) | (rev >>> 19), 8))];
  }
  const size = BigInt(n);
  if (n <= 8) {
    const front = BigInt(view.getUint32(0, true)), back = BigInt(view.getUint32(n - 4, true));
    let x = ((front << 32n) | back) ^ flip(8);
    x = ((x ^ rotate(x, 49n) ^ rotate(x, 24n)) * MX2) & mask;
    x = ((x ^ ((x >> 35n) + size)) * MX2) & mask;
    const product = (((back << 32n) | front) ^ flip(16)) * (P1 + 4n * size);
    const hi = ((product >> 64n) + 2n * product) & mask;
    const lo = (product & mask) ^ (hi >> 3n);
    return [shift(x, 28n), join(shift((shift(lo, 35n) * MX2) & mask, 28n), avalanche(hi))];
  }
  const front = view.getBigUint64(0, true), back = view.getBigUint64(n - 8, true);
  const a = front ^ flip(24), b = back ^ flip(40);
  swap.setBigUint64(0, a);
  const hash = avalanche(size + swap.getBigUint64(0, true) + b + fold(a * b));
  const product = (front ^ back ^ flip(32)) * P1, last = back ^ flip(48);
  const hi = ((product >> 64n) + last + (last & 0xffffffffn) * (B - 1n)) & mask;
  swap.setBigUint64(0, hi);
  const lo = ((product + ((size - 1n) << 54n)) & mask) ^ swap.getBigUint64(0, true);
  const wide = join(lo, hi) * P2;
  return [hash, join(avalanche(wide), avalanche(wide >> 64n))];
}

function medium(view, n) {
  const read = i => view.getBigUint64(i, true);
  const mix = (i, s) => fold((read(i) ^ secret(s)) * (read(i + 8) ^ secret(s + 8)));
  let acc = BigInt(n) * P1, lo = acc, hi = 0n;
  function pair(i, j, s) {
    lo = (lo + mix(i, s)) ^ (read(j) + read(j + 8));
    hi = (hi + mix(j, s + 16)) ^ (read(i) + read(i + 8));
  }
  if (n <= 128) {
    for (let i = (n - 1) >> 5; i >= 0; i--) {
      const front = i * 16, back = n - front - 16;
      acc += mix(front, 2 * front) + mix(back, 2 * front + 16);
      pair(front, back, 2 * front);
    }
  } else {
    for (let i = 0; i < 128; i += 16) acc += mix(i, i);
    for (let i = 0; i < 128; i += 32) pair(i, i + 16, i);
    acc = avalanche(acc); lo = avalanche(lo); hi = avalanche(hi);
    for (let i = 128; i + 16 <= n; i += 16) acc += mix(i, i - 128 + 3);
    for (let i = 128; i + 32 <= n; i += 32) pair(i, i + 16, i - 128 + 3);
    acc += mix(n - 16, 119);
    pair(n - 16, n - 32, 103);
  }
  return [avalanche(acc), join(avalanche(lo + hi), -avalanche(lo * P1 + hi * P4 + BigInt(n) * P2) & mask)];
}

function long(view, n) {
  const lanes = [C, P1, P2, P3, P4, B, P5, A];
  function stripe(pos, s) {
    for (let i = 0; i < 8; i++) {
      const word = view.getBigUint64(pos + i * 8, true), mixed = word ^ secret(s + i * 8);
      lanes[i ^ 1] = (lanes[i ^ 1] + word) & mask;
      lanes[i] = (lanes[i] + (mixed & 0xffffffffn) * (mixed >> 32n)) & mask;
    }
  }
  // Leave the last stripe for the dedicated, potentially overlapping tail.
  for (let pos = 0; pos + 64 < n; pos += 64) {
    const s = (pos % 1024) / 8;
    stripe(pos, s);
    if (s === 120) {
      for (let i = 0; i < 8; i++) lanes[i] = ((shift(lanes[i], 47n) ^ secret(128 + 8 * i)) * A) & mask;
    }
  }
  stripe(n - 64, 121);
  function merge(value, s) {
    for (let i = 0; i < 8; i += 2)
      value += fold((lanes[i] ^ secret(s + i * 8)) * (lanes[i + 1] ^ secret(s + i * 8 + 8)));
    return avalanche(value);
  }
  const lo = merge(BigInt(n) * P1, 11);
  return [lo, join(lo, merge(~(BigInt(n) * P2), 117))];
}

export function xxh3(input) {
  limit(input);
  const view = new DataView(input.buffer, input.byteOffset, input.length);
  return (input.length <= 16 ? short : input.length <= 240 ? medium : long)(view, input.length);
}
