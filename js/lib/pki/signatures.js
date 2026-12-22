import { check, der, integer, nullDer, objectId, oid, only, parts, seq, small, unsigned, utf8, value } from './der.js';
import { PKCS1, readKey, webCrypto } from './keys.js';
import { limit } from '../crypto/bytes.js';
import { bytesToB64, b64ToBytes } from '../common/base64.js';

const SIGNATURES = {
  '1.2.840.113549.1.1.5': ['RSA', 'SHA-1'],
  '1.2.840.113549.1.1.11': ['RSA', 'SHA-256'],
  '1.2.840.113549.1.1.12': ['RSA', 'SHA-384'],
  '1.2.840.113549.1.1.13': ['RSA', 'SHA-512'],
  '1.2.840.10045.4.1': ['EC', 'SHA-1'],
  '1.2.840.10045.4.3.2': ['EC', 'SHA-256'],
  '1.2.840.10045.4.3.3': ['EC', 'SHA-384'],
  '1.2.840.10045.4.3.4': ['EC', 'SHA-512'],
  '1.2.840.10040.4.3': ['DSA', 'SHA-1'],
  '2.16.840.1.101.3.4.3.2': ['DSA', 'SHA-256'],
};
const PSS = '1.2.840.113549.1.1.10';
const DIGESTS = {
  '1.3.14.3.2.26': 'SHA-1', '2.16.840.1.101.3.4.2.1': 'SHA-256',
  '2.16.840.1.101.3.4.2.2': 'SHA-384', '2.16.840.1.101.3.4.2.3': 'SHA-512',
};
function digestName(node) {
  const [id, params] = parts(node, 48, 1, 2);
  if (params) value(params, 5);
  const hash = DIGESTS[oid(id)];
  check(hash, '지원하지 않는 서명 해시입니다.');
  return hash;
}

function pssParameters(node) {
  let hash = 'SHA-1', mgf = 'SHA-1', saltLength = 20, last = -1;
  for (const field of parts(node, 48, 0, 4)) {
    const index = field.tag - 0xa0;
    check(index > last && index <= 3);
    last = index;
    const param = only(field, field.tag);
    if (index === 0) hash = digestName(param);
    if (index === 1) {
      const [id, alg] = parts(param, 48, 2, 2);
      check(oid(id) === '1.2.840.113549.1.1.8');
      mgf = digestName(alg);
    }
    if (index === 2) saltLength = small(param);
    if (index === 3) check(small(param) === 1);
  }
  check(hash === mgf && saltLength <= 2048, '지원하지 않는 RSA-PSS 매개변수입니다.');
  return { type: 'RSA', hash, saltLength, label: hash.replace('-', '') + 'withRSAandMGF1' };
}

export function signatureAlgorithm(node) {
  const [id, params] = parts(node, 48, 1, 2);
  const algorithm = oid(id);
  if (algorithm === PSS) return pssParameters(params);
  const [type, hash] = SIGNATURES[algorithm] || [];
  if (!type) return { label: algorithm };
  if (params) value(params, 5);
  return { type, hash, label: hash.replace('-', '') + 'with' + (type === 'EC' ? 'ECDSA' : type) };
}

function ecRaw(signature, width) {
  const pair = parts(der(signature), 48, 2, 2);
  const raw = new Uint8Array(2 * width);
  pair.forEach((field, index) => {
    const bytes = unsigned(field);
    check(bytes[0] && bytes.length <= width);
    raw.set(bytes, width * (index + 1) - bytes.length);
  });
  return raw;
}

function algorithms(key, { type, hash, saltLength }) {
  check(key.type === type, '키 종류와 서명 알고리즘이 일치하지 않습니다.');
  if (type === 'EC') {
    check(key.curve, '이 EC 곡선은 서명에 사용할 수 없습니다.');
    return [{ name: 'ECDSA', namedCurve: key.curve }, { name: 'ECDSA', hash }];
  }
  check(type === 'RSA', '지원하지 않는 서명 알고리즘입니다.');
  const name = saltLength === undefined ? PKCS1 : 'RSA-PSS';
  return [{ name, hash }, { name, saltLength }];
}

export async function verifySigned(key, algorithm, data, signature, raw = false) {
  if (!algorithm.type || algorithm.type !== key.type) return false;
  const subtle = webCrypto();
  if (key.type === 'DSA') {
    const { verifyDsa } = await import('./dsa.js');
    return verifyDsa(key, algorithm.hash, data, signature);
  }
  try {
    const [spec, params] = algorithms(key, algorithm);
    const publicKey = await subtle.importKey('spki', key.spki, spec, false, ['verify']);
    if (key.type === 'EC' && !raw) signature = ecRaw(signature, key.width);
    if (key.type === 'EC' && signature.length !== 2 * key.width) return false;
    return await subtle.verify(params, publicKey, signature, data);
  } catch { return false; }
}

// CertificationRequest uses DER ECDSA-Sig-Value. JWS uses fixed-width r || s.
export async function signCsr(key, data) {
  const ec = key.type === 'EC';
  const id = ec ? seq(objectId('1.2.840.10045.4.3.2')) : seq(objectId('1.2.840.113549.1.1.11'), nullDer);
  const raw = new Uint8Array(await webCrypto().sign(ec ? { name: 'ECDSA', hash: 'SHA-256' } : PKCS1, key.privateKey, data));
  const signature = ec ? seq(integer(raw.subarray(0, key.width)), integer(raw.subarray(key.width))) : raw;
  check(await verifySigned(key, signatureAlgorithm(der(id)), data, signature), '개인키와 공개키가 일치하지 않습니다.');
  return { id, signature };
}

export async function messageSignature({ alg, pem, message, signature, jwt }) {
  check(/^(?:RS|PS|ES)(?:256|384|512)$/.test(alg) || (!jwt && alg === 'RS1' && signature !== undefined),
    '지원하지 않는 서명 알고리즘입니다.');
  const hash = 'SHA-' + alg.slice(2);
  const type = alg.startsWith('ES') ? 'EC' : 'RSA';
  const saltLength = alg.startsWith('PS') ? Number(alg.slice(2)) / 8 : undefined;
  const key = await readKey(pem, '', { name: saltLength ? 'RSA-PSS' : PKCS1, hash });
  check(key.type === type, '키 종류와 서명 알고리즘이 일치하지 않습니다.');
  if (type === 'EC') check(key.curve === (alg === 'ES512' ? 'P-521' : 'P-' + alg.slice(2)),
    'EC 곡선과 JWT 알고리즘이 일치하지 않습니다.');
  const data = limit(utf8(message));
  const algorithm = { type, hash, saltLength };
  if (signature !== undefined) {
    if (signature.length > 4096 || (jwt && !/^[A-Za-z0-9_-]+$/.test(signature))) return false;
    const given = b64ToBytes(signature);
    return verifySigned(key, algorithm, data, given, true);
  }
  check(key.privateKey, '서명에 사용할 개인키 PEM을 입력하세요.');
  const [, params] = algorithms(key, algorithm);
  const result = new Uint8Array(await webCrypto().sign(params, key.privateKey, data));
  const encoded = bytesToB64(result);
  return jwt ? encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : encoded;
}
