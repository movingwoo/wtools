// Ed25519 키의 DER은 길이가 고정이라 앞부분을 상수로 붙였다 떼면 된다 (RFC 8410).
import { concat, unhex } from './bytes.js';

const SPKI = unhex('302a300506032b6570032100');
const PKCS8 = unhex('302e020100300506032b657004220420');

export function edDer(raw, isPrivate) {
  if (raw.length !== 32) throw new Error('Ed25519 키는 32바이트여야 합니다.');
  return concat(isPrivate ? PKCS8 : SPKI, raw);
}

export function readEdDer(der, isPrivate) {
  const prefix = isPrivate ? PKCS8 : SPKI;
  if (der.length !== prefix.length + 32 || prefix.some((b, i) => der[i] !== b)) return null;
  return der.slice(prefix.length);
}
