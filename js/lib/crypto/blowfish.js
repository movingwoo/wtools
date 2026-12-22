// Schneier's 16-round Blowfish. Constants are independently generated pi digits.
import { PI_WORDS } from './blowfish-constants.js';
import { bytes } from './bytes.js';

export function createBlowfish(key, { legacy = false } = {}) {
  bytes(key);
  // Legacy mode receives word-padded CryptoJS keys (at most 18 words).
  if (!key.length || key.length > (legacy ? 72 : 56)) throw new Error('Blowfish 키 길이가 올바르지 않습니다.');
  const state = createBlowfishState();
  state.expand(key);
  return { blockSize: 8, encrypt: state.encrypt, decrypt: state.decrypt, destroy: state.destroy };
}

// Normal Blowfish expands once. bcrypt reuses the same state across expansions.
export function createBlowfishState() {
  const p = PI_WORDS.slice(0, 18), s = PI_WORDS.slice(18);
  const pair = new Uint32Array(2);
  let closed = false;
  const f = (x) => ((((s[x >>> 24] + s[256 + ((x >>> 16) & 255)]) | 0) ^ s[512 + ((x >>> 8) & 255)]) + s[768 + (x & 255)]) | 0;
  const transform = (left, right, decrypt = false) => {
    for (let round = 0; round < 16; round++) {
      left ^= p[decrypt ? 17 - round : round];
      right ^= f(left);
      const temp = left;
      left = right;
      right = temp;
    }
    pair[0] = right ^ p[decrypt ? 0 : 17];
    pair[1] = left ^ p[decrypt ? 1 : 16];
  };
  const expand = (key, salt) => {
    if (closed || !bytes(key).length || key.length > 72 || (salt !== undefined && bytes(salt).length !== 16))
      throw new Error('Blowfish 키 확장 입력 또는 작업 상태가 올바르지 않습니다.');
    let offset = 0;
    for (let i = 0; i < p.length; i++) {
      let word = 0;
      for (let j = 0; j < 4; j++) { word = (word << 8) | key[offset]; offset = (offset + 1) % key.length; }
      p[i] ^= word;
    }
    const view = salt && new DataView(salt.buffer, salt.byteOffset, salt.byteLength);
    offset = 0;
    pair.fill(0);
    for (const table of [p, s]) for (let i = 0; i < table.length; i += 2) {
      if (view) {
        pair[0] ^= view.getUint32(offset);
        pair[1] ^= view.getUint32(offset + 4);
        offset ^= 8;
      }
      transform(pair[0], pair[1]);
      table[i] = pair[0]; table[i + 1] = pair[1];
    }
  };
  const crypt = (block, decrypt) => {
    bytes(block);
    if (closed || block.length !== 8) throw new Error('Blowfish 블록 또는 작업 상태가 올바르지 않습니다.');
    const view = new DataView(block.buffer, block.byteOffset, 8);
    transform(view.getUint32(0), view.getUint32(4), decrypt);
    view.setUint32(0, pair[0]); view.setUint32(4, pair[1]);
  };
  return {
    expand, encrypt: (block) => crypt(block, false), decrypt: (block) => crypt(block, true),
    destroy() { closed = true; pair.fill(0); p.fill(0); s.fill(0); },
  };
}
