// bcrypt (Provos and Mazières). Call in a disposable Worker, even for verification.
import { createBlowfishState } from './blowfish.js';
import { bytes, equal, limit, MAX_KEY_BYTES, random } from './bytes.js';
import { bytesToB64, b64ToBytes } from '../common/base64.js';

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BCRYPT = './ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const invalidHash = () => new Error('올바른 bcrypt 해시를 입력하세요.');

function encode(data) {
  return bytesToB64(data).replace(/=+$/, '').replace(/./g, c => BCRYPT[BASE64.indexOf(c)]);
}

// Inputs have already been checked for alphabet and width. Reject nonzero pad bits.
function decode(text) {
  const data = b64ToBytes(text.replace(/./g, c => BASE64[BCRYPT.indexOf(c)]));
  if (encode(data) !== text) throw invalidHash();
  return data;
}

function checksum(password, salt, cost, onProgress) {
  limit(password, MAX_KEY_BYTES);
  if (bytes(salt).length !== 16) throw new Error('bcrypt 솔트는 16바이트여야 합니다.');
  // The terminator participates only if the first 72 bytes have room for it.
  const key = new Uint8Array(Math.min(72, password.length + 1));
  key.set(password.subarray(0, 72));
  const state = createBlowfishState();
  const result = new TextEncoder().encode('OrpheanBeholderScryDoubt');
  try {
    state.expand(key, salt);
    const rounds = 2 ** cost;
    const step = Math.ceil(rounds / 100);
    for (let i = 1; i <= rounds; i++) {
      state.expand(key);
      state.expand(salt);
      if (onProgress && (i % step === 0 || i === rounds)) onProgress(Math.floor(i * 100 / rounds));
    }
    for (let offset = 0; offset < result.length; offset += 8) {
      const block = result.subarray(offset, offset + 8);
      for (let i = 0; i < 64; i++) state.encrypt(block);
    }
    // The modular crypt format stores only the first 23 bytes.
    return result.slice(0, 23);
  } finally {
    key.fill(0);
    state.destroy();
    result.fill(0);
  }
}

export function hashBcrypt(password, cost, { salt = random(16), onProgress } = {}) {
  if (!Number.isInteger(cost) || cost < 4 || cost > 15) throw new Error('bcrypt Cost는 4~15로 입력하세요.');
  const data = checksum(password, salt, cost, onProgress);
  try { return '$2a$' + String(cost).padStart(2, '0') + '$' + encode(salt) + encode(data); }
  finally { data.fill(0); }
}

export function verifyBcrypt(password, encoded, { allowHighCost = false, onProgress } = {}) {
  if (typeof encoded !== 'string' || encoded.length !== 60) throw invalidHash();
  const match = /^\$2[aby]\$(\d\d)\$([./A-Za-z0-9]{22})([./A-Za-z0-9]{31})$/.exec(encoded);
  if (!match) throw invalidHash();
  const cost = Number(match[1]);
  if (cost < 4 || cost > 31) throw invalidHash();
  const salt = decode(match[2]), expected = decode(match[3]);
  if (cost > 15 && allowHighCost !== true)
    throw new Error('Cost 16 이상은 오래 걸릴 수 있습니다. 고비용 bcrypt 검증을 허용해 주세요.');
  const actual = checksum(password, salt, cost, onProgress);
  try { return equal(actual, expected); }
  finally { actual.fill(0); expected.fill(0); }
}
