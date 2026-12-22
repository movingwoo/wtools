// OpenPGP v4 wire types, RFC 4880 §§3, 4, 6. Readers never advance past the packet.
import { concat, equal, MAX_CRYPTO_BYTES } from '../crypto/bytes.js';
import { b64ToBytes, bytesToB64 } from '../common/base64.js';

export const octets = (...args) => Uint8Array.of(...args);
export const u16 = n => octets(n >>> 8, n);
export const u32 = n => octets(n >>> 24, n >>> 16, n >>> 8, n);
export const utf8 = text => new TextEncoder().encode(text);
export const now = () => Math.floor(Date.now() / 1000);
export const MESSAGE_LIMIT = MAX_CRYPTO_BYTES;
export const PACKET_LIMIT = MESSAGE_LIMIT + 1024 * 1024;
export const KEY_LIMIT = 1024 * 1024;

export function check(condition, message = 'OpenPGP 패킷 형식이나 길이가 올바르지 않습니다.') {
  if (!condition) throw new Error(message);
}

export function pad(bytes, length) {
  check(bytes.length <= length);
  const result = new Uint8Array(length);
  result.set(bytes, length - bytes.length);
  return result;
}

function bitLength(bytes) {
  return bytes.length ? (bytes.length - 1) * 8 + 32 - Math.clz32(bytes[0]) : 0;
}

export function mpi(bytes) {
  let start = 0;
  while (start < bytes.length && !bytes[start]) start++;
  const body = bytes.subarray(start);
  check(body.length <= 8191);
  return concat(u16(bitLength(body)), body);
}

export class Reader {
  constructor(data) { this.data = data; this.pos = 0; }
  get left() { return this.data.length - this.pos; }
  take(n) {
    check(Number.isSafeInteger(n) && n >= 0 && n <= this.left);
    this.pos += n;
    return this.data.subarray(this.pos - n, this.pos);
  }
  rest() { return this.take(this.left); }
  byte() { return this.take(1)[0]; }
  uint(n) {
    let value = 0;
    for (const byte of this.take(n)) value = value * 256 + byte;
    return value;
  }
  mpi(max = 1024) {
    const bits = this.uint(2);
    check(bits <= max * 8);
    const body = this.take(Math.ceil(bits / 8));
    check((!bits || body[0]) && bitLength(body) === bits);
    return body;
  }
  length(first) {
    if (first < 192) return first;
    if (first === 255) return this.uint(4);
    return (first - 192) * 256 + this.byte() + 192;
  }
}

function length(n) {
  if (n < 192) return octets(n);
  if (n < 8384) return octets(192 + ((n - 192) >>> 8), n - 192);
  return concat(octets(255), u32(n));
}

export function packet(tag, body) {
  return concat(octets(0xc0 | tag), length(body.length), body);
}

export function packets(data) {
  const reader = new Reader(data), result = [];
  while (reader.left) {
    check(result.length < 256, 'OpenPGP 패킷 수가 한도를 넘습니다.');
    const header = reader.byte();
    check(header & 128);
    if (!(header & 64)) {
      const kind = header & 3;
      const n = kind === 3 ? reader.left : reader.uint(1 << kind);
      result.push({ tag: (header >> 2) & 15, body: reader.take(n) });
      continue;
    }
    const tag = header & 63, parts = [];
    let first = reader.byte();
    while (first >= 224 && first < 255) {
      check([8, 9, 11, 18].includes(tag) && parts.length < 32768);
      const size = 2 ** (first & 31);
      check(parts.length || size >= 512);
      parts.push(reader.take(size));
      first = reader.byte();
    }
    const tail = reader.take(reader.length(first));
    result.push({ tag, body: parts.length ? concat(...parts, tail) : tail });
  }
  return result;
}

export function checksum(bytes) {
  let sum = 0;
  for (const b of bytes) sum = (sum + b) & 0xffff;
  return u16(sum);
}

export function crc24(bytes) {
  let value = 0xb704ce;
  for (const b of bytes) {
    value ^= b << 16;
    for (let i = 0; i < 8; i++) value = (value << 1) ^ (value & 0x800000 ? 0x1864cfb : 0);
  }
  return octets(value >> 16, value >> 8, value);
}

export function armor(label, data) {
  const encoded = bytesToB64(data).replace(/.{64}/g, '$&\n').trimEnd();
  return '-----BEGIN PGP ' + label + '-----\n\n' + encoded + '\n=' + bytesToB64(crc24(data))
    + '\n-----END PGP ' + label + '-----\n';
}

export function unarmor(label, text) {
  const message = label === 'MESSAGE';
  check(typeof text === 'string' && text.length <= (message ? 2 * MAX_CRYPTO_BYTES : KEY_LIMIT),
    'PGP 메시지 또는 키가 입력 한도를 넘습니다.');
  const start = '-----BEGIN PGP ' + label + '-----', end = '-----END PGP ' + label + '-----';
  const input = text.trim().replace(/\r\n?/g, '\n');
  const begin = input.indexOf(start), finish = input.indexOf(end);
  check(begin >= 0 && finish > begin && (!message || (begin === 0 && finish + end.length === input.length)),
    message ? 'PGP MESSAGE 형식의 암호문을 입력하세요.' : '올바른 PGP 키 블록을 입력하세요.');
  const block = input.slice(begin + start.length, finish);
  const header = block.slice(0, 16385).match(/^[ \t]*\n(?:[^\n:]+:[^\n]*\n)*[ \t]*\n/);
  check(header && header[0].length <= 16384, 'PGP ASCII Armor 헤더가 올바르지 않습니다.');
  let content = block.slice(header[0].length).trim();
  const crc = content.match(/\n=([A-Za-z0-9+/]{4})$/);
  if (crc) content = content.slice(0, crc.index);
  check(content.length && !/[^A-Za-z0-9+/=\s]/.test(content));
  const base64 = content.replace(/\s/g, '');
  check(/^[A-Za-z0-9+/]+={0,2}$/.test(base64) && base64.length <= Math.ceil(PACKET_LIMIT / 3) * 4);
  // Bound the intermediate binary string and character array on large messages.
  const chunks = [];
  for (let i = 0; i < base64.length; i += 65536) chunks.push(b64ToBytes(base64.slice(i, i + 65536)));
  const data = concat(...chunks);
  check(data.length && data.length <= PACKET_LIMIT);
  if (crc) check(equal(crc24(data), b64ToBytes(crc[1])), 'PGP ASCII Armor 체크섬이 일치하지 않습니다.');
  return data;
}
