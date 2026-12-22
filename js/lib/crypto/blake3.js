// BLAKE3 hash and keyed hash, first output block (up to 64 bytes).
import { bytes, limit } from './bytes.js';
import { initialWords32, littleEndian, rounds32 } from './blake2.js';

const START = 1, END = 2, PARENT = 4, ROOT = 8, KEYED = 16;
const IV = initialWords32();
const PERMUTE = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8];
const SCHEDULE = [PERMUTE.map((_, i) => i)];
for (let r = 1; r < 7; r++) SCHEDULE.push(PERMUTE.map(i => SCHEDULE[r - 1][i]));

export function blake3(input, length = 32, key = new Uint8Array()) {
  limit(input);
  if (bytes(key).length && key.length !== 32) throw new Error('BLAKE3 키는 정확히 32바이트여야 합니다.');
  if (!Number.isInteger(length) || length < 1 || length > 64) throw new Error('BLAKE3 출력 길이가 올바르지 않습니다.');
  const seed = IV.slice(), state = new Uint32Array(16), words = new Uint32Array(16);
  const block = new Uint8Array(64), view = new DataView(block.buffer);
  if (key.length) {
    block.set(key);
    for (let i = 0; i < 8; i++) seed[i] = view.getUint32(4 * i, true);
  }

  function compress(cv, counter, size, flags) {
    state.set(cv); state.set(IV, 8);
    state[12] = counter; state[13] = 0; state[14] = size;
    state[15] = flags | (key.length ? KEYED : 0);
    rounds32(state, words, SCHEDULE);
    for (let i = 0; i < 8; i++) {
      state[i] ^= state[i + 8];
      state[i + 8] ^= cv[i];
      cv[i] = state[i];
    }
  }

  // Split at the largest power of two strictly below the chunk count.
  // Only the root keeps the second half of the compression output.
  function subtree(first, count, root) {
    const cv = seed.slice();
    if (count > 1) {
      const split = 2 ** Math.floor(Math.log2(count - 1));
      const left = subtree(first, split, 0);
      const right = subtree(first + split, count - split, 0);
      words.set(left); words.set(right, 8);
      left.fill(0); right.fill(0);
      compress(cv, 0, 64, PARENT | root);
    } else {
      const start = first * 1024, end = Math.min(start + 1024, input.length);
      let pos = start;
      do {
        const next = Math.min(pos + 64, end);
        if (next - pos < 64) block.fill(0);
        block.set(input.subarray(pos, next));
        for (let i = 0; i < 16; i++) words[i] = view.getUint32(4 * i, true);
        compress(cv, first, next - pos, (pos === start ? START : 0) | (next === end ? END | root : 0));
        pos = next;
      } while (pos < end);
    }
    return cv;
  }

  try {
    subtree(0, Math.max(1, Math.ceil(input.length / 1024)), ROOT).fill(0);
    const result = littleEndian(state);
    result.fill(0, length);
    return result.subarray(0, length);
  } finally { seed.fill(0); state.fill(0); words.fill(0); block.fill(0); }
}
