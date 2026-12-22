// FIPS 186-4 section 4.7, legacy verification only. All operands are public.
import { der, parts, unsigned, check } from './der.js';
import { hex } from '../crypto/bytes.js';

function number(node, max) {
  const bytes = unsigned(node);
  check(bytes.length <= max);
  return BigInt('0x' + hex(bytes));
}

function power(base, exponent, modulus) {
  let result = 1n;
  for (; exponent; exponent >>= 1n) {
    if (exponent & 1n) result = result * base % modulus;
    base = base * base % modulus;
  }
  return result;
}

export async function verifyDsa(key, hash, data, signature) {
  try {
    const [pNode, qNode, gNode] = parts(key.params, 48, 3, 3);
    const p = number(pNode, 384), q = number(qNode, 32);
    const g = number(gNode, 384), y = number(der(key.keyBits), 384);
    const [rNode, sNode] = parts(der(signature), 48, 2, 2);
    const r = number(rNode, 32), s = number(sNode, 32);
    if (r < 1n || r >= q || s < 1n || s >= q) return false;
    const length = p.toString(2).length, bits = q.toString(2).length;
    if (!['1024/160', '2048/224', '2048/256', '3072/256'].includes(length + '/' + bits)) return false;
    if (g <= 1n || g >= p || y <= 1n || y >= p || (p - 1n) % q !== 0n) return false;
    if (power(g, q, p) !== 1n || power(y, q, p) !== 1n) return false;
    const digest = new Uint8Array(await crypto.subtle.digest(hash, data));
    const z = BigInt('0x' + hex(digest.subarray(0, bits / 8)));
    const w = power(s, q - 2n, q);
    if (s * w % q !== 1n) return false;
    const v = power(g, z * w % q, p) * power(y, r * w % q, p) % p % q;
    return v === r;
  } catch { return false; }
}
