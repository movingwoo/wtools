// X.690 DER. A single bounded input buffer backs every view, including signed data.
import { concat, limit, unhex } from '../crypto/bytes.js';
import { b64ToBytes, bytesToB64 } from '../common/base64.js';

export const MAX_DER = 4 * 1024 * 1024;
export const utf8 = (text) => new TextEncoder().encode(text);
export function check(ok, message = 'ASN.1 DER 구조 또는 값이 올바르지 않습니다.') {
  if (!ok) throw new Error(message);
}

export function fromHex(text) {
  check(text.length <= MAX_DER * 4, 'Hex 입력이 너무 큽니다.');
  const bytes = limit(unhex(text.replace(/:/g, '')), MAX_DER);
  check(bytes.length, 'Hex 데이터를 입력하세요.');
  return bytes;
}

const LABEL = /^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,62}[A-Za-z0-9]$|^[A-Za-z0-9]$/;
export function toPem(label, bytes) {
  check(LABEL.test(label) && !label.includes('--'), 'PEM 헤더를 확인하세요.');
  const b64 = bytesToB64(limit(bytes, MAX_DER));
  check(b64, 'PEM으로 변환할 데이터가 없습니다.');
  return `-----BEGIN ${label}-----\n${b64.match(/.{1,64}/g).join('\n')}\n-----END ${label}-----`;
}

export function readPem(input, labels, allowLegacy = false) {
  check(input.length <= MAX_DER * 2, 'PEM 입력이 너무 큽니다.');
  const match = /^-----BEGIN (.{1,64}?)-----[ \t]*\r?\n([\s\S]*?)\r?\n-----END \1-----$/.exec(input.trim());
  check(match && LABEL.test(match[1]) && !match[1].includes('--') && (!labels || labels.includes(match[1])),
    'PEM 시작·종료 헤더와 형식을 확인하세요.');
  let body = match[2], legacy;
  if (allowLegacy && body.startsWith('Proc-Type:')) {
    const header = /^Proc-Type: 4,ENCRYPTED\r?\nDEK-Info: ([A-Z0-9-]+),([0-9a-fA-F]+)\r?\n\r?\n/.exec(body);
    check(header, '암호화된 PEM 헤더를 확인하세요.');
    legacy = { name: header[1], iv: unhex(header[2]) };
    body = body.slice(header[0].length);
  }
  const b64 = body.replace(/\s/g, '');
  check(/^[A-Za-z0-9+/]+={0,2}$/.test(b64), 'PEM 본문이 올바른 Base64가 아닙니다.');
  return { label: match[1], bytes: limit(b64ToBytes(b64), MAX_DER), legacy };
}

export function der(input) {
  limit(input, MAX_DER);
  let pos = 0, count = 0;
  function read(end, depth) {
    check(depth <= 32 && ++count <= 120000, 'ASN.1 중첩 깊이 또는 항목 수가 제한을 넘습니다.');
    check(pos + 2 <= end);
    const start = pos, tag = input[pos++];
    check(tag !== 0 && tag !== 32);
    let number = tag & 31;
    if (number === 31) {
      number = 0;
      check(input[pos] !== 0x80);
      do {
        check(pos < end && number < 0x1000000);
        number = number * 128 + (input[pos] & 127);
      } while (input[pos++] & 128);
      check(number >= 31 && pos < end);
    }
    let length = input[pos++];
    if (length & 128) {
      const width = length & 127;
      check(width > 0 && width <= 4 && pos + width <= end && input[pos] !== 0);
      length = 0;
      for (let i = 0; i < width; i++) length = length * 256 + input[pos++];
      check(length >= 128);
    }
    const stop = pos + length;
    check(stop <= end);
    const bytes = input.subarray(pos, stop), raw = input.subarray(start, stop);
    const children = [];
    if ((tag & 192) === 0) {
      if ([16, 17].includes(number)) check(tag & 32);
      if ([1, 2, 3, 4, 5, 6, 10, 12, 18, 19, 20, 22, 23, 24, 26, 28, 30].includes(number)) check(!(tag & 32));
      if (tag === 1) check(length === 1 && (bytes[0] === 0 || bytes[0] === 255));
      if (tag === 2 || tag === 10) check(length && (length === 1 ||
        !((bytes[0] === 0 && bytes[1] < 128) || (bytes[0] === 255 && bytes[1] >= 128))));
      if (tag === 3) check(length && bytes[0] < 8 && (!bytes[0] || (length > 1 && !(bytes.at(-1) & ((1 << bytes[0]) - 1)))));
      if (tag === 5) check(!length);
      if (tag === 6) check(length && !(bytes.at(-1) & 128)
        && !bytes.some((byte, i) => byte === 128 && !(bytes[i - 1] & 128)));
    }
    if (tag & 32) {
      while (pos < stop) children.push(read(stop, depth + 1));
    } else pos = stop;
    return { tag, number, bytes, raw, children };
  }
  const root = read(input.length, 0);
  check(pos === input.length, 'ASN.1 구조 뒤에 추가 데이터가 있습니다.');
  return root;
}

export function value(node, tag) {
  check(node?.tag === tag);
  return node.bytes;
}

export function parts(node, tag = 0x30, min = 0, max = Infinity) {
  value(node, tag);
  check(node.children.length >= min && node.children.length <= max);
  return node.children;
}

export function only(node, tag) {
  return parts(node, tag, 1, 1)[0];
}

export function bits(node) {
  const bytes = value(node, 3);
  check(bytes.length > 1 && bytes[0] === 0);
  return bytes.subarray(1);
}

export function unsigned(node) {
  const bytes = value(node, 2);
  check(bytes[0] < 128);
  return bytes.length > 1 && bytes[0] === 0 ? bytes.subarray(1) : bytes;
}

export function small(node) {
  const bytes = unsigned(node);
  check(bytes.length <= 4);
  return bytes.reduce((n, b) => n * 256 + b, 0);
}

export function oid(node) {
  const bytes = value(node, 6);
  check(bytes.length <= 128);
  const numbers = [];
  let n = 0n;
  for (const byte of bytes) {
    check(byte !== 128 || n !== 0n);
    n = n * 128n + BigInt(byte & 127);
    if (byte & 128) continue;
    if (!numbers.length) {
      const first = n < 40n ? 0n : n < 80n ? 1n : 2n;
      numbers.push(first);
      n -= first * 40n;
    }
    numbers.push(n);
    n = 0n;
  }
  return numbers.join('.');
}

export function textValue(node) {
  const bytes = node.bytes;
  if (node.tag === 30) check(bytes.length % 2 === 0);
  if (node.tag === 20) return new TextDecoder('latin1').decode(bytes);
  if ([18, 19, 22, 23, 24, 26].includes(node.tag) || (node.tag & 192) === 128) check(bytes.every(b => b < 128));
  try { return new TextDecoder(node.tag === 30 ? 'utf-16be' : 'utf-8', { fatal: true }).decode(bytes); }
  catch { throw new Error('ASN.1 문자열 인코딩을 확인하세요.'); }
}

export function tlv(tag, ...items) {
  const size = items.reduce((n, bytes) => n + bytes.length, 0);
  check(size <= MAX_DER);
  const len = [];
  if (size < 128) len.push(size);
  else {
    for (let n = size; n; n >>>= 8) len.unshift(n & 255);
    len.unshift(128 | len.length);
  }
  return concat(Uint8Array.of(tag, ...len), ...items);
}
export const seq = (...items) => tlv(0x30, ...items);
export const bitString = (bytes) => tlv(3, Uint8Array.of(0), bytes);
export const nullDer = tlv(5);

export function integer(bytes) {
  let i = 0;
  while (i < bytes.length - 1 && bytes[i] === 0) i++;
  return tlv(2, bytes[i] >= 128 ? Uint8Array.of(0) : new Uint8Array(), bytes.subarray(i));
}

// Only used with local, known OIDs.
export function objectId(id) {
  const [a, b, ...rest] = id.split('.').map(Number);
  const out = [];
  for (let n of [40 * a + b, ...rest]) {
    const bytes = [n & 127];
    while ((n = Math.floor(n / 128))) bytes.unshift(128 | (n & 127));
    out.push(...bytes);
  }
  return tlv(6, Uint8Array.from(out));
}
