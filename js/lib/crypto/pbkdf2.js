// The password-hash tool's existing PBKDF2-SHA-256 format, loaded on demand.
import { bytesToB64, b64ToBytes } from '../common/base64.js';
import { equal, random } from './bytes.js';

async function derive(password, salt, iterations, length) {
  const key = await crypto.subtle.importKey('raw', password, 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, key, length * 8);
  return new Uint8Array(bits);
}

export async function hashPbkdf2(password, iterations) {
  if (!Number.isInteger(iterations) || iterations < 10000 || iterations > 5000000)
    throw new Error('PBKDF2 반복 횟수는 10,000~5,000,000으로 입력하세요.');
  const salt = random(16);
  const hash = await derive(password, salt, iterations, 32);
  const b64url = b => bytesToB64(b).replace(/=+$/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  try { return `$pbkdf2-sha256$${iterations}$${b64url(salt)}$${b64url(hash)}`; }
  finally { hash.fill(0); }
}

export async function verifyPbkdf2(password, encoded) {
  const m = encoded.match(/^\$pbkdf2-sha256\$(\d+)\$([A-Za-z0-9_-]+)\$([A-Za-z0-9_-]+)$/);
  if (!m) throw new Error('올바른 PBKDF2 해시를 입력하세요.');
  const expected = b64ToBytes(m[3]);
  const actual = await derive(password, b64ToBytes(m[2]), Number(m[1]), expected.length);
  try { return equal(actual, expected); }
  finally { actual.fill(0); expected.fill(0); }
}
