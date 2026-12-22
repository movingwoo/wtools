// Local verification only. The UI is the sole owner of optional HTTP requests.
import { bits, check, der, nullDer, objectId, oid, only, parts, readPem, seq, small, tlv, value } from './der.js';
import { equal, hex } from '../crypto/bytes.js';
import { certificate, extensions, signedObject } from './certificate.js';
import { name, time } from './names.js';
import { signatureAlgorithm, verifySigned } from './signatures.js';

function checkExtensions(wrapper, tag, crl = false) {
  if (!wrapper) return;
  const node = tag === 48 ? wrapper : only(wrapper, tag);
  for (const field of extensions(node)) {
    check(!field.critical, '현재 처리할 수 없는 필수 확장 필드입니다.');
    if (crl) check(!['2.5.29.27', '2.5.29.28', '2.5.29.29'].includes(field.id),
      '델타 CRL 또는 범위가 제한된 CRL은 지원하지 않습니다.');
  }
}

export function readCrl(input, label) {
  const bytes = typeof input === 'string' ? readPem(input, ['X509 CRL', 'CRL']).bytes : input;
  const root = der(bytes);
  const fields = parts(parts(root, 48, 3, 3)[0], 48, 3, 7);
  let i = 0;
  if (fields[0].tag === 2) check(small(fields[i++]) === 1);
  const signed = signedObject(root, fields[i++]);
  const issuer = name(fields[i++]);
  const thisUpdate = time(fields[i++]);
  const nextUpdate = [23, 24].includes(fields[i]?.tag) ? time(fields[i++]) : null;
  const revoked = new Set();
  if (fields[i]?.tag === 48) {
    for (const entry of fields[i++].children) {
      const [serial, date, ext] = parts(entry, 48, 2, 3);
      time(date);
      checkExtensions(ext, 48, true);
      revoked.add(hex(value(serial, 2)));
    }
  }
  if (fields[i]) checkExtensions(fields[i++], 160, true);
  check(i === fields.length);
  return { ...signed, issuer: issuer.canon, label, thisUpdate, nextUpdate, revoked };
}

export async function checkCrlForCertificate(crl, child, parent) {
  if (crl.issuer !== parent.subjectCanon) return null;
  if (parent.keyUsage && !parent.keyUsage.split(',').includes('cRLSign'))
    return { status: '검증 실패', problem: `${parent.subject} 인증서에 CRL 서명용 cRLSign Key Usage가 없습니다.` };
  if (!await verifySigned(parent.key, crl.algorithm, crl.data, crl.signature))
    return { status: '검증 실패', problem: `${crl.label}의 서명이 발급자 인증서와 맞지 않습니다.` };
  const now = new Date();
  if (crl.thisUpdate > now)
    return { status: '검증 실패', problem: `${crl.label}의 thisUpdate가 올바르지 않습니다.` };
  if (crl.nextUpdate && crl.nextUpdate < now)
    return { status: '만료된 CRL', problem: `${crl.label}의 nextUpdate가 지나 최신 폐기 상태를 보장할 수 없습니다.` };
  return crl.revoked.has(child.serial)
    ? { status: '폐기됨', problem: `${child.subject} 인증서가 ${crl.label}에 폐기된 것으로 기록되어 있습니다.` }
    : { status: '폐기되지 않음', good: true };
}

// RFC 6960 section 4.1.1. SHA-1 identifies the issuer, independent of the signature.
const SHA1 = '1.3.14.3.2.26';
const sha1 = async bytes => new Uint8Array(await crypto.subtle.digest('SHA-1', bytes));

export async function ocspRequest(child, parent) {
  const issuer = await sha1(child.issuerDer), key = await sha1(parent.key.keyBits);
  const id = seq(seq(objectId(SHA1), nullDer), tlv(4, issuer), tlv(4, key), child.serialDer);
  return { body: seq(seq(seq(seq(id)))), issuer, key, serial: child.serialDer };
}

function singleResponse(node, expected) {
  const [id, status, update, ...extras] = parts(node, 48, 3, 5);
  const [hashAlgorithm, issuer, key, serial] = parts(id, 48, 4, 4);
  const [hashId, params] = parts(hashAlgorithm, 48, 1, 2);
  if (oid(hashId) !== SHA1 || !equal(serial.raw, expected.serial)
    || !equal(value(issuer, 4), expected.issuer) || !equal(value(key, 4), expected.key)) return null;
  if (params) value(params, 5);
  const thisUpdate = time(update);
  const nextUpdate = extras[0]?.tag === 160 ? time(only(extras.shift(), 160)) : null;
  check(extras.length <= 1);
  checkExtensions(extras[0], 161);
  if (status.tag === 161) {
    const [revokedAt] = parts(status, 161, 1, 2);
    time(revokedAt);
  } else check([128, 130].includes(status.tag) && !status.bytes.length);
  return { thisUpdate, nextUpdate, status: status.tag === 128 ? 'good' : status.tag === 161 ? 'revoked' : 'unknown' };
}

async function authorized(responder, parent, id, now) {
  if (id.tag === 161) {
    if (name(only(id, 161)).canon !== responder.subjectCanon) return false;
  } else {
    const hash = value(only(id, 162), 4);
    if (!equal(hash, await sha1(responder.key.keyBits))) return false;
  }
  if (responder === parent) return true;
  return responder.issuerCanon === parent.subjectCanon
    && responder.notBefore <= now && now <= responder.notAfter
    && responder.extKeyUsage?.includes('1.3.6.1.5.5.7.3.9')
    && (!responder.keyUsage || responder.keyUsage.split(',').includes('digitalSignature'))
    && await verifySigned(parent.key, responder.algorithm, responder.data, responder.signature);
}

export async function verifyOcsp(bytes, parent, expected) {
  const [code, response] = parts(der(bytes), 48, 1, 2);
  const status = value(code, 10);
  check(status.length === 1 && status[0] === 0, 'OCSP 응답 상태가 성공이 아닙니다.');
  const [id, encoded] = parts(only(response, 160), 48, 2, 2);
  check(oid(id) === '1.3.6.1.5.5.7.48.1.1', '기본 OCSP 응답 형식이 아닙니다.');
  const [body, sigAlg, signature, certs] = parts(der(value(encoded, 4)), 48, 3, 4);
  const algorithm = signatureAlgorithm(sigAlg);
  const fields = parts(body, 48, 3, 5);
  let i = 0;
  if (fields[0].tag === 160) check(small(only(fields[i++], 160)) === 0);
  const responderId = fields[i++], producedAt = time(fields[i++]);
  const matches = parts(fields[i++], 48, 1, 1024).map(n => singleResponse(n, expected)).filter(Boolean);
  check(matches.length === 1, 'OCSP 응답의 CertID가 검사한 인증서와 일치하지 않습니다.');
  check(i + 1 >= fields.length);
  checkExtensions(fields[i], 161);

  const now = new Date(), skew = 5 * 60 * 1000;
  const responders = [parent];
  if (certs) {
    for (const node of parts(only(certs, 160), 48, 1, 20)) responders.push(certificate(node.raw));
  }
  let verified = false;
  for (const responder of responders) {
    if (await authorized(responder, parent, responderId, now)
      && await verifySigned(responder.key, algorithm, body.raw, bits(signature))) {
      verified = true;
      break;
    }
  }
  check(verified, 'OCSP 응답자 권한 또는 응답 서명을 검증하지 못했습니다.');
  const [single] = matches;
  check(producedAt.getTime() <= now.getTime() + skew, 'OCSP producedAt이 올바르지 않습니다.');
  check(single.thisUpdate.getTime() <= now.getTime() + skew, 'OCSP thisUpdate가 올바르지 않습니다.');
  if (single.nextUpdate) check(single.nextUpdate >= single.thisUpdate && single.nextUpdate.getTime() >= now.getTime() - skew,
    'OCSP nextUpdate가 지나 응답이 만료되었습니다.');
  return single.status;
}
