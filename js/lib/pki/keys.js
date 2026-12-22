// SPKI, PKCS#8, PKCS#1 and SEC1 adapters. Private material stays in the request Worker.
import { bitString, bits, check, der, nullDer, objectId, oid, only, parts, readPem, seq, small, tlv, toPem, unsigned, value } from './der.js';
import { hex, limit, MAX_KEY_BYTES } from '../crypto/bytes.js';
import { b64ToBytes } from '../common/base64.js';

const RSA = '1.2.840.113549.1.1.1';
const EC = '1.2.840.10045.2.1';
const DSA = '1.2.840.10040.4.1';
const CURVES = {
  '1.2.840.10045.3.1.7': ['secp256r1', 'P-256', 32],
  '1.3.132.0.34': ['secp384r1', 'P-384', 48],
  '1.3.132.0.35': ['secp521r1', 'P-521', 66],
  '1.3.132.0.10': ['secp256k1', null, 32],
  '1.2.840.10045.3.1.1': ['secp192r1', null, 24],
  '1.3.132.0.33': ['secp224r1', null, 28],
};
const RSA_ID = seq(objectId(RSA), nullDer);
const PKCS8_VERSION = Uint8Array.of(2, 1, 0);
export const PKCS1 = 'RSASSA-PKCS1-v1_5';

export function webCrypto() {
  check(globalThis.crypto?.subtle, '이 작업에는 WebCrypto를 지원하는 브라우저와 HTTPS 또는 localhost 연결이 필요합니다.');
  return crypto.subtle;
}

export function publicInfo(node) {
  const [algorithm, bitNode] = parts(node, 48, 2, 2);
  const [id, params] = parts(algorithm, 48, 1, 2);
  const spki = node.raw, keyBits = limit(bits(bitNode), MAX_KEY_BYTES);
  const typeId = oid(id);
  if (typeId === RSA) {
    if (params) value(params, 5);
    const [n, e] = parts(der(keyBits), 48, 2, 2);
    const modulus = unsigned(n), exponent = unsigned(e);
    check(modulus[0] && modulus.length <= 2048 && exponent.length <= 8 && (exponent.at(-1) & 1)
      && (exponent.length > 1 || exponent[0] > 1));
    const size = (modulus.length - 1) * 8 + 32 - Math.clz32(modulus[0]);
    return { type: 'RSA', spki, keyBits, size, exponent: BigInt('0x' + hex(exponent)).toString(), modulus: hex(modulus) };
  }
  if (typeId === EC) {
    const curveId = oid(params);
    const [curveName, curve, width] = CURVES[curveId] || [curveId];
    check([2, 3, 4].includes(keyBits[0]) && (!width || keyBits.length === 1 + width * (keyBits[0] === 4 ? 2 : 1)));
    return { type: 'EC', spki, keyBits, curveName, curve, width };
  }
  if (typeId === DSA) return { type: 'DSA', spki, keyBits, params };
  return { type: typeId === '1.3.101.112' ? 'Ed25519' : typeId, spki, keyBits };
}

export function describeKey(key) {
  return {
    algorithm: key.type, size: key.size,
    detail: key.type === 'RSA' ? key.size + ' bit' : key.curveName || '-',
    spki: hex(key.spki),
    publicPem: toPem('PUBLIC KEY', key.spki),
    exponent: key.exponent,
    preview: (key.modulus || hex(key.keyBits)).slice(0, key.type === 'RSA' ? 64 : 66) + '...',
    isPrivate: !!key.privateKey || !!key.infoOnly,
  };
}

function normalizePrivate(node, label) {
  if (label === 'RSA PRIVATE KEY') return seq(PKCS8_VERSION, RSA_ID, tlv(4, node.raw));
  if (label === 'EC PRIVATE KEY') {
    const curve = only(node.children.find(n => n.tag === 0xa0), 0xa0);
    return seq(PKCS8_VERSION, seq(objectId(EC), curve.raw), tlv(4, node.raw));
  }
  return node.raw;
}

async function privateInfo(pkcs8, rsaAlgorithm) {
  const [version, algorithm, privateData] = parts(der(pkcs8), 48, 3, 4);
  check(small(version) === 0);
  const [id, params] = parts(algorithm, 48, 1, 2);
  const inner = der(value(privateData, 4));
  let spec, spki, canonical;
  if (oid(id) === RSA) {
    const fields = parts(inner, 48, 9, 9);
    check(small(fields[0]) === 0);
    for (const field of fields.slice(1)) check(unsigned(field).length <= 2048);
    spki = seq(RSA_ID, bitString(seq(fields[1].raw, fields[2].raw)));
    spec = rsaAlgorithm;
  } else {
    check(oid(id) === EC, 'RSA와 EC 개인키를 지원합니다.');
    const curveId = oid(params);
    const [curveName, namedCurve] = CURVES[curveId] || [];
    const [v, scalar, ...extras] = parts(inner, 48, 2, 4);
    check(small(v) === 1 && value(scalar, 4).length <= 66);
    const embeddedCurve = extras[0]?.tag === 0xa0;
    if (embeddedCurve) check(oid(only(extras.shift(), 0xa0)) === curveId);
    check(extras.length <= 1);
    if (extras.length) {
      const point = only(extras[0], 0xa1);
      bits(point);
      spki = seq(algorithm.raw, point.raw);
    }
    if (!namedCurve && curveName && spki) return { ...publicInfo(der(spki)), privateKey: null, infoOnly: true };
    check(namedCurve, '이 EC 곡선을 지원하지 않습니다.');
    spec = { name: 'ECDSA', namedCurve };
    if (embeddedCurve) {
      // WebKit expects the named curve only in PKCS#8's AlgorithmIdentifier.
      const stripped = seq(v.raw, scalar.raw, ...extras.map(item => item.raw));
      canonical = seq(PKCS8_VERSION, algorithm.raw, tlv(4, stripped));
      stripped.fill(0);
    }
  }
  const subtle = webCrypto();
  let privateKey;
  try { privateKey = await subtle.importKey('pkcs8', canonical || pkcs8, spec, !spki, ['sign']); }
  finally { canonical?.fill(0); }
  if (!spki) {
    // SEC1 permits omission of the embedded point. Only export when needed.
    const jwk = await subtle.exportKey('jwk', privateKey);
    delete jwk.d;
    spki = seq(algorithm.raw, tlv(3, Uint8Array.of(0, 4), b64ToBytes(jwk.x), b64ToBytes(jwk.y)));
  }
  return { ...publicInfo(der(spki)), privateKey };
}

export async function readKey(text, passphrase = '', rsaAlgorithm = { name: PKCS1, hash: 'SHA-256' }) {
  check(text.length <= MAX_KEY_BYTES * 2 && passphrase.length <= MAX_KEY_BYTES, '키 또는 패스프레이즈가 너무 큽니다.');
  const pem = readPem(text, ['PRIVATE KEY', 'ENCRYPTED PRIVATE KEY', 'RSA PRIVATE KEY', 'EC PRIVATE KEY',
    'PUBLIC KEY', 'RSA PUBLIC KEY', 'CERTIFICATE'], true);
  let bytes = limit(pem.bytes, MAX_KEY_BYTES), pkcs8;
  check(!pem.legacy || ['RSA PRIVATE KEY', 'EC PRIVATE KEY'].includes(pem.label), '지원하지 않는 PEM 헤더입니다.');
  if (pem.label === 'PUBLIC KEY') return publicInfo(der(bytes));
  if (pem.label === 'RSA PUBLIC KEY') return publicInfo(der(seq(RSA_ID, bitString(bytes))));
  if (pem.label === 'CERTIFICATE') {
    const { certificate } = await import('./certificate.js');
    return certificate(bytes).key;
  }
  try {
    if (pem.legacy || pem.label === 'ENCRYPTED PRIVATE KEY') {
      const { unlock } = await import('./encrypted.js');
      bytes = await unlock(pem, passphrase);
    }
    pkcs8 = normalizePrivate(der(bytes), pem.label);
    return await privateInfo(pkcs8, rsaAlgorithm);
  } catch (error) {
    if (error instanceof DOMException || pem.legacy || pem.label === 'ENCRYPTED PRIVATE KEY')
      throw new Error('개인키를 읽지 못했습니다. PEM 형식과 패스프레이즈를 확인하세요.');
    throw error;
  } finally { bytes.fill(0); pkcs8?.fill(0); }
}

export async function generateRsa(size) {
  check([2048, 3072, 4096].includes(size), '지원하지 않는 RSA 키 크기입니다.');
  const subtle = webCrypto();
  const pair = await subtle.generateKey({
    name: PKCS1, hash: 'SHA-256', modulusLength: size, publicExponent: Uint8Array.of(1, 0, 1),
  }, true, ['sign', 'verify']);
  const bytes = new Uint8Array(await subtle.exportKey('pkcs8', pair.privateKey));
  try {
    const spki = new Uint8Array(await subtle.exportKey('spki', pair.publicKey));
    return { privatePem: toPem('PRIVATE KEY', bytes), publicPem: toPem('PUBLIC KEY', spki) };
  } finally { bytes.fill(0); }
}
