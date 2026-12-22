// OpenPGP v4 ASCII Armor messages. RFC 4880 §§5.1, 5.6, 5.9, 5.13 and RFC 6637 §8.
import { concat, equal, random } from '../crypto/bytes.js';
import { x25519, xGenerate } from '../crypto/curve25519.js';
import { encryptionKey, privateKeys } from './keys.js';
import { armor, check, checksum, MESSAGE_LIMIT, PACKET_LIMIT, mpi, now, octets, packet, packets, pad, Reader, u32, unarmor, utf8 } from './packets.js';
import { AES_SIZE, ecdhKey, keyWrap, open, seal, unlock } from './symmetric.js';
import { rsaDecrypt, rsaEncrypt } from './rsa.js';

export { generate } from './keys.js';

async function encryptSession(key, session) {
  if (key.algorithm !== 18) return rsaEncrypt(key, session);
  const ephemeral = await xGenerate();
  const wrapKey = await ecdhKey(await x25519(ephemeral.secret, key.publicKey), key);
  ephemeral.secret.fill(0);
  try {
    const n = 8 - session.length % 8;
    const wrapped = keyWrap(wrapKey, concat(session, new Uint8Array(n).fill(n)));
    return concat(mpi(concat(octets(64), ephemeral.publicKey)), octets(wrapped.length), wrapped);
  } finally { wrapKey.fill(0); }
}

export async function encrypt(text, recipient) {
  check(text.length <= MESSAGE_LIMIT, 'PGP 평문은 최대 16 MiB입니다.');
  const data = utf8(text.replace(/\r\n|\r|\n/g, '\r\n'));
  check(data.length <= MESSAGE_LIMIT, 'PGP 평문은 줄바꿈 변환 후 UTF-8 기준 최대 16 MiB입니다.');
  const { key, aes } = await encryptionKey(recipient);
  const sessionKey = random(AES_SIZE[aes]);
  const session = concat(octets(aes), sessionKey, checksum(sessionKey));
  try {
    const wrapped = await encryptSession(key, session);
    const pkesk = packet(1, concat(octets(3), key.id, octets(key.algorithm), wrapped));
    const literal = packet(11, concat(octets(0x75, 0), u32(now()), data));
    return armor('MESSAGE', concat(pkesk, packet(18, await seal(literal, sessionKey))));
  } finally { data.fill(0); session.fill(0); sessionKey.fill(0); }
}

async function decryptSession(key, secret, input) {
  const encrypted = input.mpi();
  if (key.algorithm !== 18) {
    check(!input.left);
    return rsaDecrypt(key, secret, encrypted);
  }
  const wrapped = input.take(input.byte());
  check(!input.left && encrypted.length === 33 && encrypted[0] === 64);
  const reader = new Reader(secret);
  const scalar = pad(reader.mpi(32), 32).reverse();
  check(!reader.left && equal(await x25519(scalar), key.publicKey));
  const wrapKey = await ecdhKey(await x25519(scalar, encrypted.subarray(1)), key);
  try {
    const padded = keyWrap(wrapKey, wrapped, true);
    const n = padded.at(-1);
    check(n > 0 && n <= padded.length && equal(padded.subarray(-n), new Uint8Array(n).fill(n)));
    return padded.subarray(0, -n);
  } finally { wrapKey.fill(0); scalar.fill(0); }
}

async function authenticatedPayload(key, secret, reader, body) {
  // Always run the MDC check, even on an invalid session. Return a single
  // decryption error for key transport, padding, checksum and MDC failures.
  let session, valid = false;
  try {
    session = await decryptSession(key, secret, reader);
    valid = AES_SIZE[session[0]] === session.length - 3
      && equal(session.subarray(-2), checksum(session.subarray(1, -2)));
  } catch { /* Use a fresh dummy key for the authentication pass. */ }
  const aes = valid ? session.subarray(1, -2) : random(32);
  try {
    const plain = await open(body, aes);
    check(valid);
    return plain;
  } finally { aes.fill(0); session?.fill(0); secret.fill(0); }
}

async function decompress(body) {
  const data = body.subarray(1);
  if (body[0] === 0) return data;
  const options = { maxOutputLength: Math.min(PACKET_LIMIT, Math.max(65536, data.length * 200)) };
  if (body[0] === 1 || body[0] === 2) {
    const { inflateRaw, unzlib } = await import('../archive/deflate.js');
    return (body[0] === 1 ? inflateRaw : unzlib)(data, options);
  }
  if (body[0] === 3) return (await import('../archive/bzip2.js')).decompress(data, options);
  throw new Error('지원하지 않는 PGP 압축 형식입니다.');
}

async function messageText(data) {
  for (let depth = 0; depth <= 3; depth++) {
    const list = packets(data);
    if (list.length === 1 && list[0].tag === 8) {
      check(depth < 3, 'PGP 압축 중첩 한도를 넘습니다.');
      data = await decompress(list[0].body);
      continue;
    }
    // The UI decrypts literal data only. A signature conveys no verified sender here.
    check(list.every(p => [2, 4, 11].includes(p.tag)));
    const literals = list.filter(p => p.tag === 11);
    check(literals.length === 1, 'PGP 메시지에는 평문 하나가 필요합니다.');
    const reader = new Reader(literals[0].body);
    check([0x62, 0x74, 0x75].includes(reader.byte()));
    reader.take(reader.byte() + 4);
    check(reader.left <= MESSAGE_LIMIT, 'PGP 평문은 최대 16 MiB입니다.');
    return new TextDecoder().decode(reader.rest()).replace(/\r\n/g, '\n');
  }
}

export async function decrypt(text, privateKey, pass = '') {
  const list = packets(unarmor('MESSAGE', text)).filter(p => p.tag !== 10);
  const last = list.pop();
  check(last?.tag === 18 && last.body[0] === 1 && list.length && list.every(p => p.tag === 1 || p.tag === 3),
    '무결성 검사가 있는 OpenPGP v4 공개키 암호문만 지원합니다.');
  const keys = await privateKeys(privateKey);
  let attempts = 0;
  for (const { tag, body } of list) {
    if (tag !== 1 || body[0] !== 3) continue;
    const id = body.subarray(1, 9), algorithm = body[9];
    const anonymous = equal(id, new Uint8Array(8));
    for (const key of keys) {
      if (key.algorithm !== algorithm || (!anonymous && !equal(key.id, id))) continue;
      check(++attempts <= 4, 'PGP 수신자 키 시도 한도를 넘습니다.');
      const secret = await unlock(key.protectedData, pass);
      let payload;
      try { payload = await authenticatedPayload(key, secret, new Reader(body.subarray(10)), last.body); }
      catch { continue; }
      try { return await messageText(payload); }
      finally { payload.fill(0); }
    }
  }
  throw new Error('PGP 복호화에 실패했습니다. 수신자 키와 메시지 무결성을 확인하세요.');
}
