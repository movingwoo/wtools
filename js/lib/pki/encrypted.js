// PKCS#8 PBES2 (RFC 8018) and traditional OpenSSL PEM. Decrypt existing keys only.
import { der, check, oid, parts, value, small, utf8 } from './der.js';
import { MAX_KEY_BYTES, limit } from '../crypto/bytes.js';
import { cipher } from '../crypto/cipher.js';

const PRFS = {
  '1.2.840.113549.2.7': 'SHA-1',
  '1.2.840.113549.2.9': 'SHA-256',
  '1.2.840.113549.2.10': 'SHA-384',
  '1.2.840.113549.2.11': 'SHA-512',
};
const CIPHERS = {
  '2.16.840.1.101.3.4.1.2': ['AES', 16],
  '2.16.840.1.101.3.4.1.22': ['AES', 24],
  '2.16.840.1.101.3.4.1.42': ['AES', 32],
  '1.2.840.113549.3.7': ['TripleDES', 24],
};
const LEGACY = {
  'AES-128-CBC': ['AES', 16], 'AES-192-CBC': ['AES', 24], 'AES-256-CBC': ['AES', 32],
  'DES-EDE3-CBC': ['TripleDES', 24], 'DES-CBC': ['DES', 8],
};

async function decryptPbes2(bytes, password) {
  const [params, encrypted] = parts(der(bytes), 48, 2, 2);
  const [type, config] = parts(params, 48, 2, 2);
  check(oid(type) === '1.2.840.113549.1.5.13', 'PBES2로 암호화한 PKCS#8 키를 입력하세요.');
  const [kdf, enc] = parts(config, 48, 2, 2);
  const [kdfId, settings] = parts(kdf, 48, 2, 2);
  check(oid(kdfId) === '1.2.840.113549.1.5.12', 'PKCS#8 키 유도 방식은 PBKDF2만 지원합니다.');
  const [cipherId, ivNode] = parts(enc, 48, 2, 2);
  const [algorithm, size] = CIPHERS[oid(cipherId)] || [];
  check(size, 'PKCS#8 암호화 방식을 지원하지 않습니다.');
  const [saltNode, rounds, ...rest] = parts(settings, 48, 2, 4);
  const salt = value(saltNode, 4), iterations = small(rounds);
  check(salt.length && salt.length <= 1024 && iterations > 0 && iterations <= 5000000,
    'PKCS#8의 솔트 길이나 반복 횟수가 지원 범위를 벗어납니다.');
  if (rest[0]?.tag === 2) check(small(rest.shift()) === size);
  check(rest.length <= 1);
  const hash = rest.length ? PRFS[oid(parts(rest[0], 48, 1, 2)[0])] : 'SHA-1';
  check(hash, '지원하지 않는 PBKDF2 해시입니다.');
  const iv = value(ivNode, 4), data = value(encrypted, 4);
  check(iv.length === (algorithm === 'AES' ? 16 : 8) && data.length && data.length % iv.length === 0);
  const material = await crypto.subtle.importKey('raw', password, 'PBKDF2', false, ['deriveBits']);
  const key = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations, hash }, material, size * 8));
  try { return await cipher({ algorithm, key, iv, data, decrypt: true }); }
  finally { key.fill(0); }
}

export async function unlock({ bytes, legacy }, passphrase) {
  check(passphrase, '암호화된 키의 패스프레이즈를 입력하세요.');
  const password = limit(utf8(passphrase), MAX_KEY_BYTES);
  try {
    if (!legacy) return await decryptPbes2(bytes, password);
    const [algorithm, size] = LEGACY[legacy.name] || [];
    const { iv } = legacy;
    check(size && iv.length === (algorithm === 'AES' ? 16 : 8), '암호화된 PEM 형식을 지원하지 않습니다.');
    const { evpBytesToKey } = await import('../crypto/openssl.js');
    const derived = await evpBytesToKey(password, iv.subarray(0, 8), size, iv.length);
    try { return await cipher({ algorithm, key: derived.key, iv, data: bytes, decrypt: true }); }
    finally { derived.key.fill(0); derived.iv.fill(0); }
  } finally { password.fill(0); }
}
