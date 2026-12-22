// OpenPGP v4 RSA. WebCrypto handles key generation and all certification signatures.
// PKESK v3 requires RSAES-PKCS1-v1_5, which WebCrypto does not expose (RFC 8017 §7.2).
import { b64ToBytes, bytesToB64 } from '../common/base64.js';
import { concat, equal, hex, random, unhex } from '../crypto/bytes.js';
import { check, mpi, octets, pad, Reader } from './packets.js';

const NAME = 'RSASSA-PKCS1-v1_5';
const encoded = bytes => bytesToB64(bytes).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const integer = bytes => BigInt('0x' + hex(bytes));
function binary(n) {
  const value = n.toString(16);
  return unhex(value.length % 2 ? '0' + value : value);
}

export async function rsaGenerate() {
  check(globalThis.crypto?.subtle, 'RSA 키 생성에는 HTTPS 또는 localhost에서 WebCrypto가 필요합니다.');
  const pair = await crypto.subtle.generateKey({
    name: NAME, hash: 'SHA-256', publicExponent: octets(1, 0, 1), modulusLength: 4096,
  }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const field = name => mpi(b64ToBytes(jwk[name]));
  // JWK qi is q^-1 mod p. OpenPGP u uses p^-1 mod q, so exchange the primes.
  return {
    publicFields: concat(field('n'), field('e')),
    secret: concat(field('d'), field('q'), field('p'), field('qi')),
    sign: async data => new Uint8Array(await crypto.subtle.sign(NAME, pair.privateKey, data)),
  };
}

export function readRsa(reader) {
  const n = reader.mpi(), e = reader.mpi(8);
  check(n.length >= 256 && (n.length > 256 || n[0] >= 128) && (n.at(-1) & 1)
    && (e.at(-1) & 1) && integer(e) >= 3n, 'PGP RSA 키는 2048~8192비트여야 합니다.');
  return { n, e };
}

export async function rsaVerify({ n, e }, hash, data, signature) {
  check(globalThis.crypto?.subtle, 'RSA 키 인증에는 HTTPS 또는 localhost에서 WebCrypto가 필요합니다.');
  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: encoded(n), e: encoded(e) },
    { name: NAME, hash: hash.replace('SHA', 'SHA-') }, false, ['verify']);
  return crypto.subtle.verify(NAME, key, pad(signature, n.length), data);
}

// Fixed work per exponent bit. Blinding is still necessary because BigInt timing varies.
function power(x, exponent, n, bits) {
  let y = 1n;
  for (let i = bits - 1; i >= 0; i--) {
    const square = y * y % n, product = square * x % n;
    const bit = (exponent >> BigInt(i)) & 1n;
    y = square ^ ((square ^ product) & -bit);
  }
  return y;
}

export function rsaEncrypt({ n, e }, session) {
  const padding = random(n.length - session.length - 3);
  for (let i = 0; i < padding.length; i++) {
    while (!padding[i]) padding[i] = random(1)[0];
  }
  const block = concat(octets(0, 2), padding, octets(0), session);
  return mpi(binary(power(integer(block), integer(e), integer(n), e.length * 8)));
}

function inverse(value, modulus) {
  let a = value, b = modulus, x = 1n, y = 0n;
  while (b) {
    const q = a / b;
    [a, b] = [b, a % b];
    [x, y] = [y, x - q * y];
  }
  check(a === 1n);
  return (x + modulus) % modulus;
}

export function rsaDecrypt(key, secret, encrypted) {
  const reader = new Reader(secret);
  const d = integer(reader.mpi()), p = integer(reader.mpi()), q = integer(reader.mpi()), u = integer(reader.mpi());
  const n = integer(key.n), e = integer(key.e), c = integer(encrypted);
  const size = key.n.length;
  check(!reader.left && p > 2n && q > 2n && p * q === n && p * u % q === 1n
    && d < n && d * e % (p - 1n) === 1n && d * e % (q - 1n) === 1n && c > 0n && c < n);

  const r = integer(random(size + 16)) % n;
  const blinded = c * power(r, e, n, key.e.length * 8) % n;
  const result = power(blinded, d, n, size * 8) * inverse(r, n) % n;
  check(power(result, e, n, key.e.length * 8) === c);

  // Scan the entire block. No padding or checksum errors escape the message decoder.
  const block = pad(binary(result), size);
  let separator = 0;
  for (let i = 2; i < size; i++) separator += i * Number(separator === 0) * Number(block[i] === 0);
  const valid = Number(equal(block.subarray(0, 2), octets(0, 2))) & Number(separator >= 10);
  const session = block.slice(separator + 1);
  block.fill(0);
  check(valid);
  return session;
}
