// Transferable v4 keys with a signing/certifying primary key and encryption subkey.
// RFC 4880 §§5.2, 5.5, 11.1, RFC 9580 §§5.2.3.3, 5.5.5.6 (v4 compatibility).
import { concat, equal, MAX_KEY_BYTES, unhex } from '../crypto/bytes.js';
import { digest } from '../crypto/hash.js';
import { edGenerate, edSign, edVerify, xGenerate } from '../crypto/curve25519.js';
import { armor, check, mpi, now, octets, packet, packets, pad, Reader, u16, u32, unarmor, utf8 } from './packets.js';
import { HASH, protect } from './symmetric.js';
import { readRsa, rsaGenerate, rsaVerify } from './rsa.js';

const ED = unhex('2b06010401da470f01');
const X = unhex('2b060104019755010501');
const publicBlock = 'PUBLIC KEY BLOCK', privateBlock = 'PRIVATE KEY BLOCK';

const keyData = bytes => concat(octets(0x99), u16(bytes.length), bytes);
const userData = bytes => concat(octets(0xb4), u32(bytes.length), bytes);
const trailer = prefix => concat(octets(4, 0xff), u32(prefix.length));
const subpacket = (tag, bytes) => concat(octets(1 + bytes.length, tag), bytes);

async function fingerprint(publicPart) {
  return digest('SHA1', keyData(publicPart));
}

async function generateKey(rsa, primary, timestamp, pass) {
  const algorithm = rsa ? 1 : primary ? 22 : 18;
  let publicFields, secret, sign;
  if (rsa) ({ publicFields, secret, sign } = await rsaGenerate());
  else {
    const pair = primary ? await edGenerate() : await xGenerate();
    const oid = primary ? ED : X;
    publicFields = concat(octets(oid.length), oid, mpi(concat(octets(64), pair.publicKey)),
      primary ? octets() : octets(3, 1, 8, 7));
    secret = mpi(primary ? pair.seed : pair.secret.reverse());
    if (primary) sign = hash => edSign(pair.seed, hash);
  }
  const publicPart = concat(octets(4), timestamp, octets(algorithm), publicFields);
  const privatePart = concat(publicPart, await protect(secret, pass));
  secret.fill(0);
  return { algorithm, publicPart, privatePart, sign };
}

async function certify(primary, id, timestamp, target, binding) {
  const type = binding ? 0x18 : 0x13;
  const rsa = primary.algorithm === 1, hash = rsa ? 8 : 10;
  const issuer = subpacket(16, id.subarray(-8));
  const preferences = binding ? octets() : concat(
    subpacket(11, octets(9, 7, 8)), subpacket(21, octets(8, 10)),
    subpacket(22, octets(0, 2, 1)), subpacket(25, octets(1)), subpacket(30, octets(1)));
  const hashed = concat(subpacket(2, timestamp), subpacket(27, octets(binding ? 12 : 3)),
    subpacket(33, concat(octets(4), id)), preferences);
  const prefix = concat(octets(4, type, primary.algorithm, hash), u16(hashed.length), hashed);
  const input = concat(keyData(primary.publicPart), target, prefix, trailer(prefix));
  const sum = await digest(HASH[hash], input);
  const signed = await primary.sign(rsa ? input : sum);
  const fields = rsa ? mpi(signed) : concat(mpi(signed.subarray(0, 32)), mpi(signed.subarray(32)));
  return packet(2, concat(prefix, u16(issuer.length), issuer, sum.subarray(0, 2), fields));
}

export async function generate(identity, type, pass = '') {
  check(type === 'rsa' || type === 'ecc', 'PGP 키 알고리즘을 선택하세요.');
  check(identity.length <= 4096 && !/[\x00-\x1f\x7f]/.test(identity), '이름과 이메일 형식을 확인하세요.');
  const value = identity.trim();
  const match = value.match(/^([^<>]*)<([^\s<>@]+@[^\s<>@]+\.[^\s<>@]+)>$/);
  check(match || !/[<>]/.test(value), '이름 <이메일> 형식으로 입력하세요.');
  const user = utf8(match ? (match[1].trim() + ' <' + match[2] + '>').trim() : value);
  check(pass.length <= MAX_KEY_BYTES && utf8(pass).length <= MAX_KEY_BYTES, '패스프레이즈는 최대 64 KiB입니다.');
  const timestamp = u32(now());
  const primary = await generateKey(type === 'rsa', true, timestamp, pass);
  const subkey = await generateKey(type === 'rsa', false, timestamp, pass);
  const id = await fingerprint(primary.publicPart);
  const self = await certify(primary, id, timestamp, userData(user), false);
  const binding = await certify(primary, id, timestamp, keyData(subkey.publicPart), true);
  const publicKey = armor(publicBlock, concat(packet(6, primary.publicPart), packet(13, user), self,
    packet(14, subkey.publicPart), binding));
  const privateKey = armor(privateBlock, concat(packet(5, primary.privatePart), packet(13, user), self,
    packet(7, subkey.privatePart), binding));
  return { publicKey, privateKey };
}

async function readKey({ tag, body }) {
  const r = new Reader(body);
  check(r.byte() === 4, 'OpenPGP v4 키만 지원합니다.');
  const created = r.uint(4), algorithm = r.byte();
  let fields;
  if ([1, 2, 3].includes(algorithm)) fields = readRsa(r);
  else {
    check(algorithm === 22 || algorithm === 18, 'Curve25519 또는 RSA PGP 키를 입력하세요.');
    const oid = r.take(r.byte()), point = r.mpi(33);
    check(equal(oid, algorithm === 22 ? ED : X) && point.length === 33 && point[0] === 64,
      '지원하지 않는 PGP 곡선 또는 공개키 형식입니다.');
    const kdf = algorithm === 18 ? r.take(r.byte()) : null;
    check(!kdf || kdf.length === 3);
    fields = { oid, publicKey: point.subarray(1), kdf };
  }
  const publicPart = body.subarray(0, r.pos);
  const id = await fingerprint(publicPart);
  check([5, 7].includes(tag) ? r.left > 0 && r.left <= 8192 : !r.left);
  return { ...fields, algorithm, created, publicPart, fingerprint: id, id: id.subarray(-8), protectedData: r.rest() };
}

function attributes(bytes) {
  const r = new Reader(bytes), result = {};
  while (r.left) {
    const size = r.length(r.byte());
    const tag = r.byte(), id = tag & 127, part = r.take(size - 1);
    if (tag & 128) check([2, 3, 9, 11, 16, 21, 22, 25, 27, 30, 33].includes(id),
      '지원하지 않는 필수 PGP 서명 항목입니다.');
    if ([2, 3, 9].includes(id)) {
      check(part.length === 4 && !(id in result));
      result[id] = new Reader(part).uint(4);
    } else if ([11, 27, 33].includes(id)) {
      check(part.length > 0 && !(id in result));
      result[id] = part;
    }
  }
  return result;
}

// Only authenticated subpackets determine key usage and expiration. Issuer IDs
// in the unhashed section never authorize a key or select its capabilities.
async function verifyCertificate(primary, target, body) {
  const r = new Reader(body);
  if (r.byte() !== 4) return null;
  const type = r.byte(), algorithm = r.byte(), hash = r.byte();
  if (algorithm !== primary.algorithm || ![8, 9, 10].includes(hash)) return null;
  const fields = r.take(r.uint(2)), prefix = body.subarray(0, r.pos);
  r.take(r.uint(2));
  const input = concat(keyData(primary.publicPart), target, prefix, trailer(prefix));
  const sum = await digest(HASH[hash], input);
  if (!equal(r.take(2), sum.subarray(0, 2))) return null;
  let valid;
  if (algorithm === 22) {
    const signature = concat(pad(r.mpi(32), 32), pad(r.mpi(32), 32));
    valid = await edVerify(primary.publicKey, signature, sum);
  } else {
    valid = await rsaVerify(primary, HASH[hash], input, r.mpi());
  }
  if (!valid || r.left) return null;
  const attrs = attributes(fields);
  if (attrs[33]) check(equal(attrs[33], concat(octets(4), primary.fingerprint)));
  check(attrs[2] != null);
  return { type, created: attrs[2], expires: attrs[3], lifetime: attrs[9], flags: attrs[27]?.[0], aes: attrs[11] };
}

function usable(key, cert, time) {
  return cert && key.created <= time && cert.created <= time
    && (!cert.expires || cert.created + cert.expires > time)
    && (!cert.lifetime || key.created + cert.lifetime > time);
}

function encryptionCapable(key, cert) {
  return [1, 2, 18].includes(key.algorithm) && (cert.flags == null || (cert.flags & 12));
}

export async function encryptionKey(text) {
  const label = text.includes('-----BEGIN PGP PUBLIC KEY BLOCK-----') ? publicBlock : privateBlock;
  const list = packets(unarmor(label, text));
  check(list[0]?.tag === (label === publicBlock ? 6 : 5));
  const primary = await readKey(list[0]);
  check([1, 3, 22].includes(primary.algorithm), '인증용 PGP 기본 키가 필요합니다.');
  const users = [], subkeys = [];
  let current, count = 0;
  for (const { tag, body } of list.slice(1)) {
    if (tag === 13) {
      current = { target: userData(body) };
      users.push(current);
    } else if (tag === 14 || tag === 7) {
      const key = await readKey({ tag, body });
      current = { key, target: keyData(key.publicPart) };
      subkeys.push(current);
    } else if (tag === 2) {
      check(++count <= 64, 'PGP 키 인증 서명 수가 한도를 넘습니다.');
      const type = body[1];
      if (type === 0x20) {
        check(!await verifyCertificate(primary, octets(), body), '폐기된 PGP 키입니다.');
        continue;
      }
      if (!current || !(current.key ? [0x18, 0x28] : [0x10, 0x11, 0x12, 0x13, 0x30]).includes(type)) continue;
      const cert = await verifyCertificate(primary, current.target, body);
      if (!cert) continue;
      if (cert.type === 0x28 || cert.type === 0x30) current.revoked = true;
      else if (!current.cert || current.cert.created <= cert.created) current.cert = cert;
    } else if (tag !== 12) {
      check(tag === 17, '하나의 PGP 키 블록을 입력하세요.');
      current = null;
    }
  }
  const time = now();
  const active = users.filter(u => !u.revoked && usable(primary, u.cert, time))
    .sort((a, b) => b.cert.created - a.cert.created)[0];
  check(active, 'PGP 기본 키의 자체 서명이 올바르지 않거나 만료되었습니다.');
  const sub = subkeys.filter(s => !s.revoked && usable(s.key, s.cert, time) && encryptionCapable(s.key, s.cert))
    .sort((a, b) => b.key.created - a.key.created)[0];
  check(sub || encryptionCapable(primary, active.cert), '사용 가능한 PGP 암호화 키가 없습니다. 하위 키 서명과 유효기간을 확인하세요.');
  const aes = active.cert.aes?.find(id => [7, 8, 9].includes(id)) ?? 7;
  return { key: sub?.key || primary, aes };
}

// Historical ciphertext remains readable after expiry. Decryption never promotes
// an expired key to a trusted recipient for new messages.
export async function privateKeys(text) {
  const list = packets(unarmor(privateBlock, text));
  check(list[0]?.tag === 5, 'PGP 개인키가 필요합니다.');
  const keys = [];
  for (const p of list) {
    if (p.tag !== 5 && p.tag !== 7) continue;
    check(keys.length < 32);
    const key = await readKey(p);
    if ([1, 2, 18].includes(key.algorithm)) keys.push(key);
  }
  return keys;
}
