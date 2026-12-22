// Distinguished names, GeneralNames and UTC validity intervals (RFC 5280).
import { check, objectId, oid, parts, seq, textValue, tlv, utf8 } from './der.js';
import { hex } from '../crypto/bytes.js';

const ATTR = {
  '2.5.4.3': 'CN', '2.5.4.4': 'SN', '2.5.4.5': 'serialNumber', '2.5.4.6': 'C',
  '2.5.4.7': 'L', '2.5.4.8': 'ST', '2.5.4.9': 'street', '2.5.4.10': 'O', '2.5.4.11': 'OU',
  '2.5.4.12': 'title', '2.5.4.42': 'GN', '2.5.4.46': 'dnQualifier',
  '1.2.840.113549.1.9.1': 'E', '0.9.2342.19200300.100.1.25': 'DC', '0.9.2342.19200300.100.1.1': 'UID',
};

export function name(node) {
  const rdns = parts(node).map(set => parts(set, 49, 1).map(pair => {
    const [id, val] = parts(pair, 48, 2, 2);
    const key = oid(id);
    const text = [12, 18, 19, 20, 22, 26, 30].includes(val.tag) ? textValue(val) : '#' + hex(val.raw);
    return { key, type: ATTR[key] || key, text };
  }));
  const str = rdns.map(rdn => '/' + rdn.map(({ type, text }) =>
    type + '=' + text.replace(/[\\+/]/g, '\\$&')).join('+')).join('');
  // Match structurally. Delimiters embedded in values must not join two RDNs.
  const canon = JSON.stringify(rdns.map(rdn => rdn.map(({ key, text }) =>
    JSON.stringify([key, text.trim().replace(/\s+/g, ' ').toLowerCase()])).sort()));
  return { str, canon, cn: rdns.flat().find(field => field.type === 'CN')?.text || '', raw: node.raw };
}

export function encodeName(fields) {
  return seq(...fields.map(([type, text]) => {
    const attr = Object.keys(ATTR).find(key => ATTR[key] === type);
    check(attr && text.length <= 1024, '주체 필드의 종류와 길이를 확인하세요.');
    const country = type === 'C';
    return tlv(49, seq(objectId(attr), tlv(country ? 19 : 12, utf8(country ? text.toUpperCase() : text))));
  }));
}

export function time(node) {
  check(node?.tag === 23 || node?.tag === 24);
  const raw = textValue(node);
  const m = /^(\d{2}|\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\.(\d{1,9}))?Z$/.exec(raw);
  check(m && (node.tag === 23 ? m[1].length === 2 && !m[7] : m[1].length === 4), 'ASN.1 UTC 시각을 확인하세요.');
  let year = Number(m[1]);
  if (node.tag === 23) year += year >= 50 ? 1900 : 2000;
  const date = new Date(Date.UTC(year, +m[2] - 1, +m[3], +m[4], +m[5], +m[6], +((m[7] || '') + '000').slice(0, 3)));
  check(date.getUTCFullYear() === year && date.getUTCMonth() === +m[2] - 1 && date.getUTCDate() === +m[3]
    && date.getUTCHours() === +m[4] && date.getUTCMinutes() === +m[5] && date.getUTCSeconds() === +m[6],
  '올바른 날짜와 시각을 입력하세요.');
  return date;
}

function ipText(bytes) {
  if (bytes.length === 4) return bytes.join('.');
  check(bytes.length === 16, 'SAN IP 주소 길이를 확인하세요.');
  const words = hex(bytes).match(/.{4}/g).join(':');
  return new URL('https://[' + words + ']/').hostname.slice(1, -1);
}

function ipBytes(ip) {
  const message = 'SAN의 IP 주소가 올바르지 않습니다.';
  if (!ip.includes(':')) {
    check(/^(?:0|[1-9]\d{0,2})(?:\.(?:0|[1-9]\d{0,2})){3}$/.test(ip), message);
    const octets = ip.split('.').map(Number);
    check(octets.every(n => n < 256), message);
    return Uint8Array.from(octets);
  }
  check(/^[\da-f:.]+$/i.test(ip), message);
  let normalized;
  try { normalized = new URL('https://[' + ip + ']/').hostname.slice(1, -1); }
  catch { throw new Error(message); }
  const [left, right] = normalized.split('::');
  const head = left ? left.split(':') : [], tail = right ? right.split(':') : [];
  const groups = [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail];
  return Uint8Array.from(groups.flatMap(group => [parseInt(group, 16) >> 8, parseInt(group, 16) & 255]));
}

export function generalName(node) {
  if (node.tag === 135) return { ip: ipText(node.bytes) };
  const type = { 129: 'rfc822', 130: 'dns', 134: 'uri' }[node.tag];
  if (!type) return { tag: node.number, hex: hex(node.bytes) };
  const text = textValue(node);
  check(text.length && !/[\0-\x1f\x7f]/.test(text), '인증서 대체 이름의 문자를 확인하세요.');
  return { [type]: text };
}

export function encodeSans(sans) {
  check(sans.length <= 1024, 'SAN은 최대 1024개입니다.');
  return seq(...sans.map(item => {
    if (item.ip) return tlv(135, ipBytes(item.ip));
    const text = item.dns || item.rfc822;
    check(/^[\x21-\x7e]{1,1024}$/.test(text), 'DNS 이름과 이메일은 ASCII로 입력하세요.');
    return tlv(item.dns ? 130 : 129, utf8(text));
  }));
}
