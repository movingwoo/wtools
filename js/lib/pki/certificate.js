// RFC 5280. Decode only the extensions understood by the local path checker.
import { bits, check, der, oid, only, parts, readPem, small, textValue, value } from './der.js';
import { hex, equal } from '../crypto/bytes.js';
import { generalName, name, time } from './names.js';
import { publicInfo } from './keys.js';
import { signatureAlgorithm } from './signatures.js';

const USAGES = ['digitalSignature', 'nonRepudiation', 'keyEncipherment', 'dataEncipherment',
  'keyAgreement', 'keyCertSign', 'cRLSign', 'encipherOnly', 'decipherOnly'];
const EXTENSIONS = {
  '2.5.29.19': 'basicConstraints', '2.5.29.15': 'keyUsage', '2.5.29.37': 'extKeyUsage',
  '2.5.29.17': 'subjectAltName', '2.5.29.14': 'subjectKeyIdentifier', '2.5.29.35': 'authorityKeyIdentifier',
  '2.5.29.30': 'nameConstraints', '2.5.29.31': 'cRLDistributionPoints', '1.3.6.1.5.5.7.1.1': 'authorityInfoAccess',
};

export function extensions(node) {
  const seen = new Set();
  return parts(node, 48, 1, 256).map(field => {
    const fields = parts(field, 48, 2, 3);
    const id = oid(fields[0]);
    check(!seen.has(id), '중복된 확장 필드가 있습니다.');
    seen.add(id);
    const critical = fields.length === 3 && value(fields[1], 1)[0] === 255;
    return { id, critical, bytes: value(fields.at(-1), 4), extname: EXTENSIONS[id] };
  });
}

function constraints(node, critical) {
  const result = { critical };
  for (const group of parts(node, 48, 1, 2)) {
    const kind = group.tag === 160 ? 'permit' : 'exclude';
    check(!result[kind]);
    result[kind] = parts(group, kind === 'permit' ? 160 : 161, 1).map(subtree => {
      const [base, ...bounds] = parts(subtree, 48, 1, 3);
      if (base.tag !== 130 || bounds.length) return { unsupported: true };
      return generalName(base);
    });
  }
  return result;
}

function readExtensions(node) {
  const fields = node ? extensions(node) : [];
  const out = { extensions: fields, keyUsage: '', sans: [], ski: '', aki: '', aiaIssuerUrls: [], ocspUrls: [], crlUrls: [] };
  for (const { extname, bytes, critical } of fields) {
    if (!extname) continue;
    const field = der(bytes);
    switch (extname) {
      case 'basicConstraints': {
        const children = parts(field, 48, 0, 2);
        const cA = children[0]?.tag === 1 && children[0].bytes[0] === 255;
        const pathLen = children.at(-1)?.tag === 2 ? small(children.at(-1)) : undefined;
        check(children.length <= 1 || children[0].tag === 1 && pathLen !== undefined);
        check(!children.length || children[0].tag === 1);
        check(cA || pathLen === undefined);
        out.basicConstraints = { cA, pathLen };
        break;
      }
      case 'keyUsage': {
        const usage = value(field, 3);
        check(usage.length <= 3);
        out.keyUsage = USAGES.filter((_, i) => usage[1 + (i >> 3)] & (128 >> (i % 8))).join(',');
        check(out.keyUsage);
        break;
      }
      case 'extKeyUsage':
        out.extKeyUsage = parts(field, 48, 1).map(oid);
        break;
      case 'subjectAltName':
        out.sans = parts(field, 48, 1).map(generalName);
        break;
      case 'subjectKeyIdentifier':
        out.ski = hex(value(field, 4));
        break;
      case 'authorityKeyIdentifier': {
        const keyId = parts(field).find(n => n.tag === 128);
        if (keyId) out.aki = hex(keyId.bytes);
        break;
      }
      case 'nameConstraints':
        out.nameConstraints = constraints(field, critical);
        break;
      case 'authorityInfoAccess':
        for (const entry of parts(field, 48, 1, 128)) {
          const [method, location] = parts(entry, 48, 2, 2);
          if (location.tag !== 134) continue;
          const target = oid(method);
          if (target === '1.3.6.1.5.5.7.48.2') out.aiaIssuerUrls.push(textValue(location));
          if (target === '1.3.6.1.5.5.7.48.1') out.ocspUrls.push(textValue(location));
        }
        break;
      case 'cRLDistributionPoints':
        for (const point of parts(field, 48, 1, 128)) {
          const dp = parts(point, 48, 1).find(n => n.tag === 160);
          if (!dp) continue;
          const fullName = only(dp, 160);
          if (fullName.tag !== 160) continue;
          for (const item of fullName.children) if (item.tag === 134) out.crlUrls.push(textValue(item));
        }
        break;
    }
  }
  return out;
}

export function signedObject(root, embeddedAlgorithm) {
  const [body, id, sig] = parts(root, 48, 3, 3);
  if (embeddedAlgorithm) check(equal(id.raw, embeddedAlgorithm.raw), '내부·외부 서명 알고리즘이 다릅니다.');
  const algorithm = signatureAlgorithm(id);
  return { data: body.raw, algorithm, sigalg: algorithm.label, signature: bits(sig) };
}

export function certificate(bytes) {
  const root = der(bytes);
  const fields = parts(parts(root, 48, 3, 3)[0], 48, 6, 10);
  let index = 0;
  const version = fields[0].tag === 160 ? small(only(fields[index++], 160)) + 1 : 1;
  check(version <= 3);
  const [serial, algorithm, issuerNode, validity, subjectNode, spki, ...optional] = fields.slice(index);
  const issuer = name(issuerNode), subject = name(subjectNode);
  const [start, end] = parts(validity, 48, 2, 2);
  const serialBytes = value(serial, 2);
  check(serialBytes.length <= 64 && serialBytes[0] < 128);
  let last = 0, extensionNode;
  for (const item of optional) {
    check(item.tag > last && [129, 130, 163].includes(item.tag) && version >= 2);
    last = item.tag;
    if (item.tag === 163) {
      check(version === 3);
      extensionNode = only(item, 163);
    }
  }
  return {
    ...signedObject(root, algorithm), ...readExtensions(extensionNode),
    version, serial: hex(serialBytes), serialDer: serial.raw, key: publicInfo(spki),
    issuer: issuer.str, issuerCanon: issuer.canon, issuerDer: issuer.raw,
    subject: subject.str, subjectCanon: subject.canon, cn: subject.cn,
    notBefore: time(start), notAfter: time(end),
  };
}

export function parseCertificate(pem) {
  return certificate(readPem(pem, ['CERTIFICATE']).bytes);
}

export function certificateSummary(pem) {
  const { version, serial, subject, issuer, notBefore, notAfter, sigalg, key, sans, keyUsage } = parseCertificate(pem);
  return { version, serial, subject, issuer, notBefore, notAfter, sigalg, type: key.type, sans, keyUsage };
}
