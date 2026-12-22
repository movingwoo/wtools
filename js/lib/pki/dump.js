import { check, der, fromHex, oid, readPem, textValue } from './der.js';
import { hex } from '../crypto/bytes.js';

const OIDS = {
  '1.2.840.113549.1.1.1': 'rsaEncryption', '1.2.840.113549.1.1.5': 'SHA1withRSA',
  '1.2.840.113549.1.1.10': 'rsassaPss', '1.2.840.113549.1.1.11': 'SHA256withRSA',
  '1.2.840.113549.1.1.12': 'SHA384withRSA', '1.2.840.113549.1.1.13': 'SHA512withRSA',
  '1.2.840.113549.1.9.1': 'emailAddress', '1.2.840.113549.1.9.14': 'extensionRequest',
  '1.2.840.10045.2.1': 'ecPublicKey', '1.2.840.10045.3.1.7': 'secp256r1',
  '1.3.132.0.34': 'secp384r1', '1.3.132.0.35': 'secp521r1',
  '1.2.840.10045.4.3.2': 'SHA256withECDSA', '1.2.840.10045.4.3.3': 'SHA384withECDSA',
  '1.2.840.10045.4.3.4': 'SHA512withECDSA', '1.2.840.10040.4.1': 'dsa',
  '2.5.4.3': 'commonName', '2.5.4.6': 'countryName', '2.5.4.7': 'localityName',
  '2.5.4.8': 'stateOrProvinceName', '2.5.4.10': 'organizationName', '2.5.4.11': 'organizationalUnitName',
  '2.5.29.14': 'subjectKeyIdentifier', '2.5.29.15': 'keyUsage', '2.5.29.17': 'subjectAltName',
  '2.5.29.19': 'basicConstraints', '2.5.29.31': 'cRLDistributionPoints', '2.5.29.35': 'authorityKeyIdentifier',
  '2.5.29.37': 'extKeyUsage', '1.3.6.1.5.5.7.1.1': 'authorityInfoAccess',
};
const STRINGS = { 12: 'UTF8String', 18: 'NumericString', 19: 'PrintableString', 20: 'TeletexString',
  22: 'IA5String', 26: 'VisibleString', 30: 'BMPString' };
function preview(bytes) {
  if (bytes.length <= 32) return hex(bytes);
  return `${hex(bytes.subarray(0, 16))}..(total ${bytes.length}bytes)..${hex(bytes.subarray(-16))}`;
}

export function dump(text) {
  const bytes = text.trimStart().startsWith('-----BEGIN') ? readPem(text).bytes : fromHex(text);
  const lines = [];
  let budget = 4 * 1024 * 1024, embeddedBudget = bytes.length * 3;
  function visit(node, depth) {
    check(depth <= 32 && lines.length < 50000, 'ASN.1 출력 깊이 또는 항목 수가 제한을 넘습니다.');
    const { tag, bytes: body } = node;
    let line, embedded;
    if (tag === 48) line = 'SEQUENCE';
    else if (tag === 49) line = 'SET';
    else if (tag === 1) line = 'BOOLEAN ' + !!body[0];
    else if (tag === 2) line = 'INTEGER ' + preview(body);
    else if (tag === 5) line = 'NULL';
    else if (tag === 6) {
      const id = oid(node), digits = id.replaceAll('.', ' ');
      line = 'ObjectIdentifier ' + (OIDS[id] ? `${OIDS[id]} (${digits})` : digits);
    } else if (tag === 10) line = 'ENUMERATED ' + preview(body);
    else if (STRINGS[tag]) line = STRINGS[tag] + " '" + textValue(node) + "'";
    else if (tag === 23 || tag === 24) line = (tag === 23 ? 'UTCTime ' : 'GeneralizedTime ') + textValue(node);
    else if (tag === 3 || tag === 4) {
      const payload = tag === 3 ? body.subarray(1) : body;
      if ((tag === 4 || !body[0]) && payload.length >= 2 && payload.length <= embeddedBudget) {
        embeddedBudget -= payload.length;
        try { embedded = der(payload); } catch { /* Opaque bit and octet strings are valid. */ }
      }
      line = (tag === 3 ? 'BITSTRING' : 'OCTETSTRING') + (embedded ? ', encapsulates' : ' ' + preview(body));
    } else {
      line = (tag & 192) === 128 ? '[' + node.number + ']' : 'TAG ' + tag.toString(16);
      if (!(tag & 32)) line += ' ' + preview(body);
    }
    budget -= line.length + 2 * depth + 1;
    check(budget >= 0, 'ASN.1 출력이 너무 큽니다.');
    lines.push('  '.repeat(depth) + line + '\n');
    if (embedded) visit(embedded, depth + 1);
    for (const child of node.children) visit(child, depth + 1);
  }
  visit(der(bytes), 0);
  return lines.join('');
}
