// RFC 8032 §§5.1, 7.1 and RFC 7748 §5. BigInt has no constant-time guarantee.
// Use the platform where available. Never retry a rejected signature as a different algorithm.
import { concat, equal, limit, random, unhex } from './bytes.js';
import { edDer, readEdDer } from './ed-keys.js';
import { b64ToBytes } from '../common/base64.js';
import { createHash } from './hash.js';

const P = (1n << 255n) - 19n;
const L = (1n << 252n) + 27742317777372353535851937790883648493n;
const D = 37095705934669439343138083508754565189542113879843219016388785533085940283555n;
const SQRT_MINUS_ONE = 19681161376707505956807079304988542015446066515923890162744021073123829784752n;
const mod = n => (n % P + P) % P;
const choose = (a, b, bit) => a ^ ((a ^ b) & -bit);
const origin = [0n, 1n, 1n, 0n];
const baseX = 15112221349535400772501151409588531511454012693041857206046113283949847762202n;
const baseY = 46316835694926478169428394003475163141307993866256225615783033603165251855960n;
const base = [baseX, baseY, 1n, mod(baseX * baseY)];

function little(bytes) {
  let value = 0n;
  for (let i = bytes.length - 1; i >= 0; i--) value = (value << 8n) | BigInt(bytes[i]);
  return value;
}

function encode(value) {
  const bytes = new Uint8Array(32);
  for (let i = 0; i < bytes.length; i++, value >>= 8n) bytes[i] = Number(value & 255n);
  return bytes;
}

function clamp(bytes) {
  bytes[0] &= 248;
  bytes[31] = (bytes[31] & 127) | 64;
  return bytes;
}

// Exponents are public constants for field inversion and square roots.
function power(x, e) {
  let result = 1n;
  for (; e; e >>= 1n) {
    if (e & 1n) result = mod(result * x);
    x = mod(x * x);
  }
  return result;
}
const inverse = x => power(x, P - 2n);

// Complete extended twisted Edwards addition.
function add([x, y, z, t], [u, v, w, s]) {
  const a = mod((y - x) * (v - u)), b = mod((y + x) * (v + u));
  const c = mod(2n * D * t * s), d = mod(2n * z * w);
  return [mod((b - a) * (d - c)), mod((d + c) * (b + a)),
    mod((d - c) * (d + c)), mod((b - a) * (b + a))];
}

function multiply(point, scalar) {
  let out = origin;
  for (let i = 254n; i >= 0n; i--) {
    const doubled = add(out, out), sum = add(doubled, point);
    const bit = (scalar >> i) & 1n;
    out = doubled.map((v, j) => choose(v, sum[j], bit));
  }
  return out;
}

function pack([x, y, z]) {
  const iz = inverse(z);
  return encode(mod(y * iz) | ((mod(x * iz) & 1n) << 255n));
}

function unpack(bytes) {
  const value = little(bytes), sign = value >> 255n, y = value & ((1n << 255n) - 1n);
  if (y >= P) return null;
  const yy = mod(y * y);
  const xx = mod((yy - 1n) * inverse(mod(D * yy + 1n)));
  let x = power(xx, (P + 3n) / 8n);
  if (mod(x * x) !== xx) x = mod(x * SQRT_MINUS_ONE);
  if (mod(x * x) !== xx || (!x && sign)) return null;
  if ((x & 1n) !== sign) x = P - x;
  const point = [x, y, 1n, mod(x * y)];
  // Reject small-order points on both paths, including the identity.
  const twice = add(point, point), four = add(twice, twice);
  return add(four, four)[0] === 0n ? null : point;
}

async function sha512(...parts) {
  if (globalThis.crypto?.subtle) return new Uint8Array(await crypto.subtle.digest('SHA-512', concat(...parts)));
  const hash = await createHash('SHA512');
  try {
    for (const part of parts) hash.update(part);
    return hash.digest();
  } finally { hash.destroy(); }
}

async function platform(operation, fallback) {
  if (globalThis.crypto?.subtle) {
    try { return await operation(crypto.subtle); }
    catch (error) { if (error.name !== 'NotSupportedError') throw error; }
  }
  return fallback();
}

// Some WebKit builds expose Ed25519 but reject even the RFC 8032 §7.1
// empty-message signature. Probe with public data before choosing the path.
// A false result on a user's signature must always remain a rejection.
let emptySupport;
async function edOperation(message, operation, fallback) {
  return platform(async subtle => {
    if (!message.length) {
      emptySupport ??= (async () => {
        const pub = unhex('d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a');
        const sig = unhex('e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155'
          + '5fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b');
        const key = await subtle.importKey('raw', pub, 'Ed25519', false, ['verify']);
        return subtle.verify('Ed25519', key, sig, new Uint8Array());
      })();
      if (!await emptySupport) return fallback();
    }
    return operation(subtle);
  }, fallback);
}

function check32(value) {
  if (!(value instanceof Uint8Array) || value.length !== 32) throw new Error('곡선 키는 32바이트여야 합니다.');
  return value;
}

async function expanded(seed) {
  const h = clamp(await sha512(seed));
  const scalar = little(h.subarray(0, 32)), prefix = h.slice(32);
  h.fill(0);
  return { scalar, prefix, publicKey: pack(multiply(base, scalar)) };
}

export function edPublic(seed) {
  check32(seed);
  return platform(async subtle => {
    const key = await subtle.importKey('pkcs8', edDer(seed, true), 'Ed25519', true, ['sign']);
    return check32(b64ToBytes((await subtle.exportKey('jwk', key)).x));
  }, async () => (await expanded(seed)).publicKey);
}

export function edGenerate() {
  return platform(async subtle => {
    const pair = await subtle.generateKey('Ed25519', true, ['sign', 'verify']);
    const seed = readEdDer(new Uint8Array(await subtle.exportKey('pkcs8', pair.privateKey)), true);
    return { seed: check32(seed), publicKey: check32(new Uint8Array(await subtle.exportKey('raw', pair.publicKey))) };
  }, async () => {
    const seed = random(32);
    return { seed, publicKey: await edPublic(seed) };
  });
}

export function edSign(seed, message) {
  check32(seed);
  limit(message);
  return edOperation(message, async subtle => {
    const key = await subtle.importKey('pkcs8', edDer(seed, true), 'Ed25519', false, ['sign']);
    return new Uint8Array(await subtle.sign('Ed25519', key, message));
  }, async () => {
    const { scalar, prefix, publicKey } = await expanded(seed);
    const r = little(await sha512(prefix, message)) % L;
    prefix.fill(0);
    const R = pack(multiply(base, r));
    const k = little(await sha512(R, publicKey, message)) % L;
    return concat(R, encode((r + k * scalar) % L));
  });
}

export async function edVerify(publicKey, signature, message) {
  check32(publicKey);
  limit(message);
  if (signature.length !== 64) throw new Error('Ed25519 서명은 64바이트여야 합니다.');
  const R = signature.subarray(0, 32), s = little(signature.subarray(32));
  const a = unpack(publicKey), r = unpack(R);
  if (!a || !r || s >= L) return false;
  return edOperation(message, async subtle => {
    const key = await subtle.importKey('raw', publicKey, 'Ed25519', false, ['verify']);
    return subtle.verify('Ed25519', key, signature, message);
  }, async () => {
    const k = little(await sha512(R, publicKey, message)) % L;
    return equal(pack(multiply(base, s)), pack(add(r, multiply(a, k))));
  });
}

const X_PKCS8 = unhex('302e020100300506032b656e04220420');
const X_BASE = encode(9n);

function ladder(secret, peer) {
  const k = little(clamp(new Uint8Array(secret))), u = little(peer) & ((1n << 255n) - 1n);
  let x = 1n, z = 0n, v = u, w = 1n, previous = 0n;
  for (let i = 254n; i >= 0n; i--) {
    const bit = (k >> i) & 1n, swap = previous ^ bit;
    [x, v] = [choose(x, v, swap), choose(v, x, swap)];
    [z, w] = [choose(z, w, swap), choose(w, z, swap)];
    previous = bit;
    const a = x + z, b = x - z, aa = mod(a * a), bb = mod(b * b), e = aa - bb;
    const da = mod((v - w) * a), cb = mod((v + w) * b);
    v = mod((da + cb) ** 2n);
    w = mod(u * (da - cb) ** 2n);
    x = mod(aa * bb);
    z = mod(e * (aa + 121665n * e));
  }
  // Clamping sets the last bit to zero, so the final swap is a no-op.
  return encode(mod(x * inverse(z)));
}

export async function x25519(secret, peer = X_BASE) {
  check32(secret);
  check32(peer);
  const shared = await platform(async subtle => {
    const key = await subtle.importKey('pkcs8', concat(X_PKCS8, secret), 'X25519', false, ['deriveBits']);
    const pub = await subtle.importKey('raw', peer, 'X25519', false, []);
    return new Uint8Array(await subtle.deriveBits({ name: 'X25519', public: pub }, key, 256));
  }, () => ladder(secret, peer));
  if (equal(shared, new Uint8Array(32))) throw new Error('유효하지 않은 X25519 공개키입니다.');
  return shared;
}

export async function xGenerate() {
  const secret = clamp(random(32));
  return { secret, publicKey: await x25519(secret) };
}
