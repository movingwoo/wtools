import { hex, limit, MAX_KEY_BYTES } from './bytes.js';
import { blake2b, blake2s } from './blake2.js';
import { blake3 } from './blake3.js';
import { xxhash64 } from '../archive/xxhash64.js';
import { xxh3 } from './xxh3.js';

const digest = value => {
  try { return hex(value); }
  finally { value.fill(0); }
};

export function modernHashes(input, key = new Uint8Array(), onProgress) {
  limit(input);
  limit(key, MAX_KEY_BYTES);
  const rows = [];
  const add = (name, value) => {
    rows.push([name, value]);
    onProgress?.(Math.floor(rows.length * 100 / 8));
  };
  for (const length of [64, 32]) {
    add('BLAKE2b-' + length * 8, key.length > 64 ? '(오류: BLAKE2b 키는 최대 64바이트입니다.)'
      : digest(blake2b(input, length, key)));
  }
  add('BLAKE2s-256', key.length > 32 ? '(오류: BLAKE2s 키는 최대 32바이트입니다.)'
    : digest(blake2s(input, 32, key)));
  // BLAKE3 is extensible. Both results use the same root output block.
  const result = !key.length || key.length === 32 ? digest(blake3(input, 64, key)) : null;
  const error = '(오류: BLAKE3 키는 정확히 32바이트여야 합니다.)';
  add('BLAKE3-256', result ? result.slice(0, 64) : error);
  add('BLAKE3-512', result || error);

  const unsupported = '(키를 지원하지 않는 알고리즘)';
  const word = value => value.toString(16).padStart(16, '0');
  add('xxHash64', key.length ? unsupported : word(xxhash64(input)));
  const [short, wide] = key.length ? [] : xxh3(input);
  add('xxHash3 (64bit)', key.length ? unsupported : word(short));
  add('xxHash128', key.length ? unsupported : wide.toString(16).padStart(32, '0'));
  return rows;
}
