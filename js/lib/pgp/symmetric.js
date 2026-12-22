// Secret-key protection (RFC 4880 §§3.7, 5.5), RFC 3394 key wrap and RFC 6637 KDF.
import { concat, equal, random, MAX_CRYPTO_BYTES, MAX_KEY_BYTES } from '../crypto/bytes.js';
import { createAes } from '../crypto/aes.js';
import { cipher } from '../crypto/cipher.js';
import { createHash, digest } from '../crypto/hash.js';
import { check, checksum, octets, Reader, u32, utf8 } from './packets.js';

export const HASH = { 2: 'SHA1', 8: 'SHA256', 9: 'SHA384', 10: 'SHA512', 11: 'SHA224' };
export const AES_SIZE = { 7: 16, 8: 24, 9: 32 };

// A maximum-size literal packet includes framing outside the 16 MiB text budget.
// Continue CFB on the last ciphertext block when the framing crosses that boundary.
async function cfb(data, key, iv, decrypt) {
  const first = await cipher({ mode: 'CFB', data: data.subarray(0, MAX_CRYPTO_BYTES), key, iv, decrypt });
  if (data.length === first.length) return first;
  const next = (decrypt ? data : first).subarray(first.length - 16, first.length);
  return concat(first, await cipher({ mode: 'CFB', data: data.subarray(first.length), key, iv: next, decrypt }));
}

async function mdcDigest(data) {
  if (data.length <= MAX_CRYPTO_BYTES) return digest('SHA1', data);
  return (await createHash('SHA1')).update(data).digest();
}

// Derive at most two hash blocks. Stream the repeated salt/password even for count 255.
export async function s2k(pass, type, hash, salt, count, size) {
  check([0, 1, 3].includes(type) && HASH[hash] && [16, 24, 32].includes(size)
    && salt.length === (type === 0 ? 0 : 8)
    && (type !== 3 || (Number.isInteger(count) && count >= 0 && count <= 255)),
    '지원하지 않는 PGP 개인키 보호 방식입니다.');
  check(pass.length <= MAX_KEY_BYTES, '패스프레이즈는 최대 64 KiB입니다.');
  const password = utf8(pass);
  check(password.length <= MAX_KEY_BYTES, '패스프레이즈는 최대 64 KiB입니다.');
  const unit = concat(salt, password);
  password.fill(0);
  const total = type === 3 ? Math.max(unit.length, (16 + (count & 15)) * 2 ** (6 + (count >> 4))) : unit.length;
  const part = new Uint8Array(Math.min(total, Math.ceil(65536 / Math.max(unit.length, 1)) * unit.length));
  if (part.length) part.set(unit);
  for (let n = unit.length; n < part.length; n *= 2) part.copyWithin(n, 0, n);
  unit.fill(0);
  const key = new Uint8Array(size);
  try {
    for (let offset = 0, index = 0; offset < size; index++) {
      const h = await createHash(HASH[hash]);
      h.update(new Uint8Array(index));
      for (let left = total; left > 0; left -= part.length) h.update(part.subarray(0, left));
      const block = h.digest();
      key.set(block.subarray(0, size - offset), offset);
      offset += block.length;
      block.fill(0);
    }
    return key;
  } finally { part.fill(0); }
}

export async function protect(secret, pass) {
  if (!pass) return concat(octets(0), secret, checksum(secret));
  const salt = random(8), iv = random(16), count = 224;
  const key = await s2k(pass, 3, 8, salt, count, 32);
  const data = concat(secret, await digest('SHA1', secret));
  try {
    return concat(octets(254, 9, 3, 8), salt, octets(count), iv, await cfb(data, key, iv, false));
  } finally { data.fill(0); key.fill(0); }
}

export async function unlock(protectedData, pass) {
  const input = new Reader(protectedData);
  const usage = input.byte();
  let data;
  if (usage === 0) data = input.rest().slice();
  else {
    check(usage === 254 || usage === 255, '지원하지 않는 PGP 개인키 보호 방식입니다.');
    const size = AES_SIZE[input.byte()], type = input.byte(), hash = input.byte();
    check(size, 'AES로 보호한 PGP 개인키만 지원합니다.');
    const salt = input.take(type ? 8 : 0), count = type === 3 ? input.byte() : 0;
    const iv = input.take(16);
    const key = await s2k(pass, type, hash, salt, count, size);
    try { data = await cfb(input.rest(), key, iv, true); }
    finally { key.fill(0); }
  }
  const length = usage === 254 ? 20 : 2;
  const plain = data.subarray(0, -length);
  const expected = usage === 254 ? await digest('SHA1', plain) : checksum(plain);
  if (!plain.length || !equal(data.subarray(-length), expected)) {
    data.fill(0);
    throw new Error('PGP 개인키 또는 패스프레이즈가 올바르지 않습니다.');
  }
  return plain;
}

const INITIAL = new Uint8Array(8).fill(0xa6);

export function keyWrap(key, input, decrypt = false) {
  const n = input.length / 8 - Number(decrypt);
  check(Number.isInteger(n) && n >= 2 && n <= 32);
  const aes = createAes(key);
  const a = decrypt ? new Uint8Array(input.subarray(0, 8)) : INITIAL.slice();
  const data = new Uint8Array(input.subarray(decrypt ? 8 : 0));
  const block = new Uint8Array(16);
  try {
    for (let step = 0; step < n * 6; step++) {
      const t = decrypt ? n * 6 - step : step + 1;
      const index = ((t - 1) % n) * 8;
      block.set(a);
      block.set(data.subarray(index, index + 8), 8);
      if (decrypt) { block[7] ^= t; aes.decrypt(block); }
      else { aes.encrypt(block); block[7] ^= t; }
      a.set(block.subarray(0, 8));
      data.set(block.subarray(8), index);
    }
    if (decrypt) check(equal(a, INITIAL));
    return decrypt ? data.slice() : concat(a, data);
  } finally { aes.destroy(); data.fill(0); block.fill(0); }
}

export async function ecdhKey(shared, { oid, kdf, fingerprint }) {
  const [version, hash, aes] = kdf;
  check(version === 1 && [8, 9, 10].includes(hash) && AES_SIZE[aes], '지원하지 않는 ECDH 키 파생 방식입니다.');
  const param = concat(octets(oid.length), oid, octets(18, 3), kdf, utf8('Anonymous Sender    '), fingerprint);
  const result = await digest(HASH[hash], concat(u32(1), shared, param));
  shared.fill(0);
  return result.subarray(0, AES_SIZE[aes]);
}

// V1 SEIPD uses standard full-block CFB without resynchronization. Authenticate
// all bytes including the repeated prefix and MDC header before parsing anything.
const MDC = octets(0xd3, 0x14);
export async function seal(payload, key) {
  const prefix = random(16);
  const data = concat(prefix, prefix.subarray(14), payload, MDC);
  const plain = concat(data, await mdcDigest(data));
  try { return concat(octets(1), await cfb(plain, key, new Uint8Array(16), false)); }
  finally { plain.fill(0); data.fill(0); }
}

export async function open(body, key) {
  check(body[0] === 1 && body.length >= 41);
  const plain = await cfb(body.subarray(1), key, new Uint8Array(16), true);
  const hash = await mdcDigest(plain.subarray(0, -20));
  const valid = equal(hash, plain.subarray(-20)) & equal(MDC, plain.subarray(-22, -20))
    & equal(plain.subarray(14, 16), plain.subarray(16, 18));
  if (!valid) plain.fill(0);
  check(valid);
  return plain.subarray(18, -22);
}
