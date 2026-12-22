// Argon2 v1.3 (RFC 9106). One disposable Worker executes the lanes slice by slice.
import { concat, equal, limit, MAX_KEY_BYTES, random } from './bytes.js';
import { blake2b, highProduct, littleEndian, mix64 as mix } from './blake2.js';
import { b64ToBytes, bytesToB64 } from '../common/base64.js';

const VARIANTS = ['argon2d', 'argon2i', 'argon2id'];
const WORDS = 256; // 1 KiB block, in low/high Uint32 pairs
const EMPTY = new Uint8Array();
const le = (...numbers) => littleEndian(Uint32Array.from(numbers));
const invalid = () => new Error('올바른 Argon2 해시를 입력하세요.');

// H' uses 32-byte prefixes and a final digest of 33..64 bytes for long outputs.
function variableHash(input, length) {
  let part = concat(le(length), input);
  const output = new Uint8Array(length);
  let pos = 0;
  try {
    while (pos < length) {
      const remaining = length - pos;
      const next = blake2b(part, Math.min(64, remaining));
      part.fill(0);
      part = next;
      const take = remaining > 64 ? 32 : remaining;
      output.set(part.subarray(0, take), pos);
      pos += take;
    }
    return output;
  } finally { part.fill(0); }
}

// P acts on eight groups of two 64-bit words. The stride selects rows or columns.
function permute(v, start, stride) {
  const a = start, b = a + stride, c = b + stride, d = c + stride;
  const e = d + stride, f = e + stride, g = f + stride, h = g + stride;
  mix(v, a, c, e, g); mix(v, a + 2, c + 2, e + 2, g + 2);
  mix(v, b, d, f, h); mix(v, b + 2, d + 2, f + 2, h + 2);
  mix(v, a, c + 2, f, h + 2); mix(v, a + 2, d, f + 2, g);
  mix(v, b, d + 2, e, g + 2); mix(v, b + 2, c, e + 2, h);
}

function fill(memory, prev, ref, out, xor, work) {
  for (let i = 0; i < WORDS; i++) {
    work[i] = memory[prev + i] ^ memory[ref + i];
    memory[out + i] = work[i] ^ (xor ? memory[out + i] : 0);
  }
  for (let i = 0; i < WORDS; i += 32) permute(work, i, 4);
  for (let i = 0; i < 32; i += 4) permute(work, i, 32);
  for (let i = 0; i < WORDS; i++) memory[out + i] ^= work[i];
}

function initialize(matrix, laneSize, lanes, header) {
  const seed = blake2b(header);
  header.fill(0);
  try {
    for (let lane = 0; lane < lanes; lane++) {
      for (let i = 0; i < 2; i++) {
        const initial = concat(seed, le(i, lane));
        const data = variableHash(initial, 1024);
        initial.fill(0);
        const view = new DataView(data.buffer);
        const base = (lane * laneSize + i) * WORDS;
        for (let j = 0; j < WORDS; j++) matrix[base + j] = view.getUint32(j * 4, true);
        data.fill(0);
      }
    }
  } finally { seed.fill(0); }
}

function populate(matrix, lanes, iterations, type, onProgress) {
  const work = new Uint32Array(WORDS);
  // Three blocks for Argon2i addressing: zero, counter input and generated addresses.
  const address = new Uint32Array(3 * WORDS);
  const blocks = matrix.length / WORDS, laneSize = blocks / lanes, segment = laneSize / 4;
  let percent = 0;
  try {
    for (let pass = 0; pass < iterations; pass++) {
      for (let slice = 0; slice < 4; slice++) {
        const first = pass === 0 && slice === 0;
        const independent = type === 1 || (type === 2 && pass === 0 && slice < 2);
        const origin = pass === 0 ? 0 : (slice + 1) * segment;
        const available = (pass === 0 ? slice : 3) * segment;
        for (let lane = 0; lane < lanes; lane++) {
          const base = lane * laneSize + slice * segment;
          if (independent) {
            address[WORDS] = pass; address[WORDS + 2] = lane; address[WORDS + 4] = slice;
            address[WORDS + 6] = blocks; address[WORDS + 8] = iterations;
            address[WORDS + 10] = type; address[WORDS + 12] = 0;
          }
          const start = first ? 2 : 0;
          for (let i = start; i < segment; i++) {
            const prev = (base + i - 1 + (slice === 0 && i === 0 ? laneSize : 0)) * WORDS;
            let j1, j2;
            if (independent) {
              if (i === start || i % 128 === 0) {
                address[WORDS + 12]++;
                fill(address, 0, WORDS, 2 * WORDS, false, work);
                fill(address, 0, 2 * WORDS, 2 * WORDS, false, work);
              }
              const index = 2 * WORDS + 2 * (i % 128);
              j1 = address[index]; j2 = address[index + 1];
            } else { j1 = matrix[prev]; j2 = matrix[prev + 1]; }

            // RFC 9106 section 3.4.2. Other lanes may only reference completed slices.
            const other = first ? lane : j2 % lanes;
            const count = available + (other === lane ? i - 1 : i ? 0 : -1);
            const relative = count - 1 - highProduct(count, highProduct(j1, j1));
            const ref = other * laneSize + (origin + relative) % laneSize;
            fill(matrix, prev, ref * WORDS, (base + i) * WORDS, pass > 0, work);

            if (onProgress && ((i & 255) === 255 || i === segment - 1)) {
              const done = ((pass * 4 + slice) * lanes + lane) * segment + i + 1;
              const next = Math.floor(100 * done / (iterations * blocks));
              if (next > percent) { percent = next; onProgress(next); }
            }
          }
        }
      }
    }
  } finally { address.fill(0); work.fill(0); }
}

export function deriveArgon2(password, salt, {
  variant = 'argon2id', memory = 65536, iterations = 3, lanes = 1, length = 32,
  secret = EMPTY, associatedData = EMPTY, onProgress,
} = {}) {
  const type = VARIANTS.indexOf(variant);
  if (type < 0) throw invalid();
  for (const part of [password, salt, secret, associatedData]) limit(part, MAX_KEY_BYTES);
  if (salt.length < 8 || !Number.isInteger(length) || length < 4 || length > MAX_KEY_BYTES) throw invalid();
  if (!Number.isInteger(lanes) || lanes < 1 || lanes > 16) throw new Error('Argon2 병렬은 1~16으로 입력하세요.');
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 20) throw new Error('Argon2 반복은 1~20으로 입력하세요.');
  if (!Number.isInteger(memory) || memory < 8 * lanes || memory > 1048576)
    throw new Error('Argon2 메모리는 병렬도당 최소 8 KiB, 전체 최대 1024 MiB입니다.');

  // Hash the requested KiB, but use complete segments for the actual allocation.
  const laneSize = 4 * Math.floor(memory / (4 * lanes));
  let matrix;
  try { matrix = new Uint32Array(lanes * laneSize * WORDS); }
  catch (cause) { throw new Error('Argon2 메모리를 할당하지 못했습니다. 메모리 설정을 줄여 주세요.', { cause }); }
  try {
    const header = concat(le(lanes, length, memory, iterations, 19, type), le(password.length), password,
      le(salt.length), salt, le(secret.length), secret, le(associatedData.length), associatedData);
    initialize(matrix, laneSize, lanes, header);
    populate(matrix, lanes, iterations, type, onProgress);
    const last = matrix.subarray(matrix.length - WORDS);
    for (let i = 1; i < lanes; i++) {
      const pos = (i * laneSize - 1) * WORDS;
      for (let j = 0; j < WORDS; j++) last[j] ^= matrix[pos + j];
    }
    const combined = littleEndian(last);
    try { return variableHash(combined, length); }
    finally { combined.fill(0); }
  } finally { matrix.fill(0); }
}

const base64 = data => bytesToB64(data).replace(/=+$/, '');

export function hashArgon2(password, { variant = 'argon2id', memoryMiB = 64, iterations = 3, lanes = 1, onProgress } = {}) {
  if (!Number.isInteger(memoryMiB) || memoryMiB < 1 || memoryMiB > 1024)
    throw new Error('Argon2 메모리는 1~1024 MiB로 입력하세요.');
  const memory = memoryMiB * 1024;
  const salt = random(16);
  const tag = deriveArgon2(password, salt, { variant, memory, iterations, lanes, onProgress });
  try { return ['', variant, 'v=19', `m=${memory},t=${iterations},p=${lanes}`, base64(salt), base64(tag)].join('$'); }
  finally { tag.fill(0); }
}

function decode(text) {
  if (text.length > Math.ceil(MAX_KEY_BYTES * 4 / 3) || text.length % 4 === 1) throw invalid();
  const data = b64ToBytes(text);
  if (base64(data) !== text) throw invalid();
  return data;
}

export function verifyArgon2(password, encoded, onProgress) {
  if (typeof encoded !== 'string' || encoded.length > 2 * Math.ceil(MAX_KEY_BYTES * 4 / 3) + 64) throw invalid();
  const match = /^\$(argon2d|argon2i|argon2id)\$v=19\$m=([1-9]\d{0,9}),t=([1-9]\d{0,9}),p=([1-9]\d{0,9})\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/.exec(encoded);
  if (!match) throw invalid();
  const [, variant, memory, iterations, lanes, salt, tag] = match;
  const expected = decode(tag);
  let actual;
  try {
    actual = deriveArgon2(password, decode(salt), {
      variant, memory: Number(memory), iterations: Number(iterations), lanes: Number(lanes), length: expected.length, onProgress,
    });
    return equal(actual, expected);
  } finally { expected.fill(0); actual?.fill(0); }
}
