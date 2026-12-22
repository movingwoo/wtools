// RFC 2986 and PKCS#9 extensionRequest.
import { bitString, check, der, objectId, oid, only, parts, readPem, seq, small, tlv, toPem } from './der.js';
import { extensions, signedObject } from './certificate.js';
import { describeKey, publicInfo, readKey } from './keys.js';
import { encodeName, encodeSans, generalName, name } from './names.js';
import { signCsr, verifySigned } from './signatures.js';

const REQUEST = '1.2.840.113549.1.9.14';

export async function createCsr({ pem, pass, fields, sans }) {
  let key;
  try { key = await readKey(pem, pass); }
  catch { throw new Error('개인키를 읽지 못했습니다. PEM 형식과 패스프레이즈를 확인하세요.'); }
  check(!key.infoOnly, 'CSR 서명에 지원하지 않는 EC 곡선입니다.');
  check(key.privateKey, 'CSR 생성에는 개인키가 필요합니다. 공개키나 인증서를 입력하지 마세요.');
  if (key.type === 'RSA') check(key.size >= 2048, '새 CSR에는 2048비트 이상의 RSA 키를 사용하세요.');
  const attributes = [];
  if (sans.length) {
    const san = seq(objectId('2.5.29.17'), tlv(4, encodeSans(sans)));
    attributes.push(seq(objectId(REQUEST), tlv(49, seq(san))));
  }
  const data = seq(Uint8Array.of(2, 1, 0), encodeName(fields), key.spki, tlv(160, ...attributes));
  const { id, signature } = await signCsr(key, data);
  return toPem('CERTIFICATE REQUEST', seq(data, id, bitString(signature)));
}

export async function parseCsr(pem) {
  const root = der(readPem(pem, ['CERTIFICATE REQUEST', 'NEW CERTIFICATE REQUEST']).bytes);
  const { algorithm, data, signature } = signedObject(root);
  const [version, subject, spki, attributes] = parts(root.children[0], 48, 3, 4);
  check(small(version) === 0);
  const key = publicInfo(spki);
  let sans = [], requested = false;
  for (const attribute of attributes ? parts(attributes, 160) : []) {
    const [id, set] = parts(attribute, 48, 2, 2);
    if (oid(id) !== REQUEST) continue;
    check(!requested);
    requested = true;
    for (const field of extensions(only(set, 49))) {
      if (field.extname === 'subjectAltName') sans = parts(der(field.bytes), 48, 1).map(generalName);
    }
  }
  const valid = await verifySigned(key, algorithm, data, signature);
  return { valid, subject: name(subject).str, sans, sigalg: algorithm.label, key: describeKey(key) };
}
