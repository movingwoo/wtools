// Standards, independent oracles, resource limits and misuse tests for the crypto replacement.
import { readFileSync } from 'node:fs';
import { createHash, createHmac, createCipheriv, createDecipheriv } from 'node:crypto';
import { test, expect, openTool, ioSection, fillInputs, clickAction, setOption } from './helpers.js';

const compatibility = JSON.parse(readFileSync(new URL('./crypto-compat-vectors.json', import.meta.url), 'utf8'));
const pattern = (length, seed = length) => Uint8Array.from({ length }, (_, i) => (i * 29 + seed) & 255);
const hashNames = ['MD5', 'SHA1', 'SHA224', 'SHA256', 'SHA384', 'SHA512', 'SHA3-224', 'SHA3-256', 'SHA3-384', 'SHA3-512', 'RIPEMD160'];
const sizes = [0, 1, 55, 56, 63, 64, 65, 111, 112, 127, 128, 129, 135, 136, 143, 144, 167, 168, 1024 * 1024 + 1];

test('crypto: streaming hashes and HMAC match Node at padding/key boundaries', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  const expected = [];
  for (const name of hashNames) for (const size of sizes) expected.push(createHash(name).update(pattern(size)).digest('hex'));
  const expectedMac = [];
  for (const name of hashNames) for (const size of [0, 1, 63, 64, 65, 127, 128, 129, 145, 257])
    expectedMac.push(createHmac(name, pattern(size)).update(pattern(257)).digest('hex'));
  const result = await page.evaluate(async ({ names, sizes }) => {
    const { createHash, digest, hmac } = await import('/js/lib/crypto/hash.js');
    const { hex } = await import('/js/lib/crypto/bytes.js');
    const pattern = (length) => Uint8Array.from({ length }, (_, i) => (i * 29 + length) & 255);
    const hashes = [], macs = [], nativeMacs = [];
    for (const name of names) for (const size of sizes) {
      const input = pattern(size), before = hex(input.subarray(0, 32));
      const hash = await createHash(name);
      for (let i = 0; i < size; i += 97) hash.update(input.subarray(i, i + 97));
      const actual = hex(hash.digest());
      if (actual !== hex(hash.digest()) || actual !== hex(await digest(name, input))) throw new Error('Streaming/native mismatch');
      if (before !== hex(input.subarray(0, 32))) throw new Error('Input mutated');
      try { hash.update(new Uint8Array()); throw new Error('Update accepted after finish'); }
      catch (error) { if (error.message === 'Update accepted after finish') throw error; }
      hashes.push(actual);
    }
    for (const name of names) for (const size of [0, 1, 63, 64, 65, 127, 128, 129, 145, 257]) {
      const key = pattern(size), before = hex(key);
      macs.push(hex(await hmac(name, pattern(257), key, { native: false })));
      nativeMacs.push(hex(await hmac(name, pattern(257), key)));
      if (hex(key) !== before) throw new Error('Key mutated');
    }
    return { hashes, macs, nativeMacs };
  }, { names: hashNames, sizes });
  expect(result.hashes).toEqual(expected);
  expect(result.macs).toEqual(expectedMac);
  expect(result.nativeMacs).toEqual(expectedMac);
});

test('crypto: 1,560 frozen CryptoJS cipher contracts, legacy key words and CTR wrap', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  const fingerprints = await page.evaluate(async ({ sizes, vectors }) => {
    const { cipher } = await import('/js/lib/crypto/cipher.js');
    const { legacyKey } = await import('/js/lib/crypto/legacy.js');
    const { createHash } = await import('/js/lib/crypto/hash.js');
    const { hex } = await import('/js/lib/crypto/bytes.js');
    const pattern = (length, seed = length) => Uint8Array.from({ length }, (_, i) => (i * 29 + seed) & 255);
    const output = [];
    for (const { algorithm, mode, keyLength } of vectors) {
      const raw = pattern(keyLength), key = algorithm === 'AES' ? raw : legacyKey(algorithm, raw);
      const iv = pattern(algorithm === 'AES' ? 16 : 8, 42); iv.fill(255, iv.length - 4);
      const hash = await createHash('SHA256');
      for (const size of sizes) {
        const settings = { algorithm, mode, key, iv: mode === 'ECB' ? new Uint8Array() : iv, legacy: true };
        const encoded = await cipher({ ...settings, data: pattern(size), native: false });
        const native = await cipher({ ...settings, data: pattern(size) });
        if (hex(encoded) !== hex(native)) throw new Error('Native cipher mismatch');
        const decoded = await cipher({ ...settings, data: encoded, decrypt: true, native: false });
        hash.update(encoded).update(decoded);
      }
      output.push(hex(hash.digest()));
    }
    return output;
  }, compatibility);
  expect(fingerprints).toEqual(compatibility.vectors.map(({ sha256 }) => sha256));
});

test('crypto: FIPS 197, DES and published Blowfish block vectors', async ({ page }) => {
  await page.goto('/');
  // FIPS 197 Appendix C; DES classic KAT; Schneier's published Blowfish vectors.
  const vectors = [
    ['AES', '000102030405060708090a0b0c0d0e0f', '00112233445566778899aabbccddeeff', '69c4e0d86a7b0430d8cdb78070b4c55a'],
    ['AES', '000102030405060708090a0b0c0d0e0f1011121314151617', '00112233445566778899aabbccddeeff', 'dda97ca4864cdfe06eaf70a0ec0d7191'],
    ['AES', '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f', '00112233445566778899aabbccddeeff', '8ea2b7ca516745bfeafc49904b496089'],
    ['DES', '133457799bbcdff1', '0123456789abcdef', '85e813540f0ab405'],
    ['Blowfish', '0000000000000000', '0000000000000000', '4ef997456198dd78'],
    ['Blowfish', 'ffffffffffffffff', 'ffffffffffffffff', '51866fd5b85ecb8a'],
    ['Blowfish', '3000000000000000', '1000000000000001', '7d856f9a613063f2'],
  ];
  expect(await page.evaluate(async (vectors) => {
    const { createCipher } = await import('/js/lib/crypto/cipher.js');
    const { hex, unhex } = await import('/js/lib/crypto/bytes.js');
    return Promise.all(vectors.map(async ([name, key, plain]) => {
      const engine = await createCipher(name, unhex(key)), block = unhex(plain);
      engine.encrypt(block); const encrypted = hex(block); engine.decrypt(block);
      const result = [encrypted, hex(block)]; engine.destroy(); return result;
    }));
  }, vectors)).toEqual(vectors.map(([, , plain, encrypted]) => [encrypted, plain]));
});

test('crypto: OpenSSL EVP_BytesToKey salt, mode and AES key size interoperate with Node', async ({ page }) => {
  await page.goto('/');
  const cases = [];
  for (const keyLength of [16, 24, 32]) for (const mode of ['CBC', 'CFB', 'CTR', 'OFB', 'ECB']) {
    const salt = pattern(8), password = Buffer.from('비밀번호 🌱'), plain = Buffer.from('OpenSSL compatible 비밀');
    let material = Buffer.alloc(0), previous = Buffer.alloc(0);
    while (material.length < keyLength + 16) {
      previous = createHash('md5').update(previous).update(password).update(salt).digest();
      material = Buffer.concat([material, previous]);
    }
    const cipher = createCipheriv(`aes-${keyLength * 8}-${mode.toLowerCase()}`, material.subarray(0, keyLength), mode === 'ECB' ? null : material.subarray(keyLength, keyLength + 16));
    cases.push({ keyLength, mode, expected: Buffer.concat([Buffer.from('Salted__'), salt, cipher.update(plain), cipher.final()]).toString('hex') });
  }
  expect(await page.evaluate(async (cases) => {
    const { openssl } = await import('/js/lib/crypto/openssl.js');
    const { hex } = await import('/js/lib/crypto/bytes.js');
    const encoder = new TextEncoder(), result = [];
    for (const { keyLength, mode } of cases) {
      const settings = { keyBits: keyLength * 8, mode, password: encoder.encode('비밀번호 🌱'), salt: Uint8Array.from({ length: 8 }, (_, i) => (i * 29 + 8) & 255) };
      const encoded = await openssl({ ...settings, data: encoder.encode('OpenSSL compatible 비밀') });
      const decoded = await openssl({ ...settings, data: encoded, decrypt: true });
      if (new TextDecoder().decode(decoded) !== 'OpenSSL compatible 비밀') throw new Error('OpenSSL decrypt mismatch');
      result.push(hex(encoded));
    }
    return result;
  }, cases)).toEqual(cases.map(({ expected }) => expected));
});

test('crypto: malformed lengths, PKCS7, envelopes and resource limits fail closed', async ({ page }) => {
  await page.goto('/');
  const errors = await page.evaluate(async () => {
    const { cipher, createCipher } = await import('/js/lib/crypto/cipher.js');
    const { openssl } = await import('/js/lib/crypto/openssl.js');
    const { processAes } = await import('/js/lib/crypto/aes-envelope.js');
    const { digest, hmac } = await import('/js/lib/crypto/hash.js');
    const { MAX_CRYPTO_BYTES, MAX_KEY_BYTES } = await import('/js/lib/crypto/bytes.js');
    const errors = [];
    const rejected = async (operation) => { try { await operation(); errors.push('ACCEPTED'); } catch (error) { errors.push(error.message); } };
    for (const algorithm of ['AES', 'DES', 'TripleDES', 'Blowfish']) {
      const blockSize = algorithm === 'AES' ? 16 : 8;
      const key = new Uint8Array(algorithm === 'AES' ? 16 : algorithm === 'TripleDES' ? 24 : 8);
      const engine = await createCipher(algorithm, key);
      for (let n = 0; n <= 255; n++) {
        if (n === 1) continue;
        const block = new Uint8Array(blockSize); block[blockSize - 1] = n;
        engine.encrypt(block);
        await rejected(() => cipher({ algorithm, mode: 'ECB', key, iv: new Uint8Array(), data: block, decrypt: true, native: false }));
      }
      engine.destroy();
      for (let length = 1; length < blockSize; length++) await rejected(() => cipher({ algorithm, key, iv: new Uint8Array(blockSize), data: new Uint8Array(length), decrypt: true }));
    }
    for (let length = 0; length < 16; length++) await rejected(() => openssl({ data: new Uint8Array(length), password: new Uint8Array([1]), decrypt: true }));
    const options = { keyMode: 'raw', keySize: '128', mode: 'CBC', bundle: 'package', ofmt: 'base64' };
    for (const value of ['null', '[]', '{}', '{', '{"v":1,"alg":"AES-CBC","keyBits":128,"kdf":"PBKDF2-SHA256","iterations":10000001}'])
      await rejected(() => processAes({ text: btoa(value), key: '00'.repeat(16), iv: '' }, options, 'dec'));
    await rejected(() => digest('MD5', new Uint8Array(MAX_CRYPTO_BYTES + 1)));
    await rejected(() => hmac('SHA256', new Uint8Array(), new Uint8Array(MAX_KEY_BYTES + 1)));
    await rejected(() => cipher({ key: new Uint8Array(16), iv: new Uint8Array(16), data: new Uint8Array(MAX_CRYPTO_BYTES + 1) }));
    return errors;
  });
  expect(errors.length).toBeGreaterThan(1000);
  expect(errors).not.toContain('ACCEPTED');
  expect(errors.every((message) => /[가-힣]/.test(message))).toBe(true);
});

test('crypto: maximum plaintext retains padding/envelope room and streaming memory stays bounded', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { cipher } = await import('/js/lib/crypto/cipher.js');
    const { openssl } = await import('/js/lib/crypto/openssl.js');
    const { createHash } = await import('/js/lib/crypto/hash.js');
    const { MAX_CRYPTO_BYTES, hex, unhex } = await import('/js/lib/crypto/bytes.js');
    const input = new Uint8Array(MAX_CRYPTO_BYTES), key = new Uint8Array(16), iv = new Uint8Array(16);
    const start = performance.now();
    const encrypted = await cipher({ data: input, key, iv });
    const decrypted = await cipher({ data: encrypted, key, iv, decrypt: true });
    const envelope = await openssl({ data: input, password: new Uint8Array([1]) });
    const restored = await openssl({ data: envelope, password: new Uint8Array([1]), decrypt: true });
    const hash = await createHash('SHA512');
    const chunk = input.subarray(0, 2 * 1024 * 1024);
    for (let i = 0; i < 16; i++) hash.update(chunk);
    const hexDecoded = unhex(hex(input));
    return { encrypted: encrypted.length, decrypted: decrypted.length, envelope: envelope.length, restored: restored.length,
      hexLength: hexDecoded.length, nonzero: decrypted.some((b) => b) || restored.some((b) => b) || hexDecoded.some((b) => b),
      hashBuffer: hash.block.length, hashWords: hash.words.length, elapsed: performance.now() - start };
  });
  expect(result).toMatchObject({ encrypted: 16777232, decrypted: 16777216, envelope: 16777248, restored: 16777216, hexLength: 16777216, nonzero: false, hashBuffer: 128, hashWords: 160 });
  expect(result.elapsed).toBeLessThan(30_000);
});

test('crypto: Worker cancellation, caller buffer ownership and route cleanup', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { runCrypto } = await import('/js/lib/crypto/worker-client.js');
    const controller = new AbortController(), input = new Uint8Array(1024 * 1024);
    const operation = runCrypto('hash-all', { data: input }, controller.signal);
    controller.abort();
    let name;
    try { await operation; } catch (error) { name = error.name; }
    const result = await runCrypto('digest', { name: 'SHA256', data: input });
    return { name, length: input.byteLength, result: result.length };
  });
  expect(result).toEqual({ name: 'AbortError', length: 1024 * 1024, result: 32 });
  await page.evaluate(() => {
    const Original = Worker;
    globalThis.workerBalance = 0;
    globalThis.Worker = class extends Original {
      constructor(...args) { super(...args); globalThis.workerBalance++; }
      terminate() { globalThis.workerBalance--; super.terminate(); }
    };
  });
  await page.evaluate(() => { location.hash = '#/tool/aes'; });
  const io = ioSection(page);
  await fillInputs(io, ['route-exit', 'password', '']);
  await clickAction(io, '암호화');
  await expect.poll(() => page.evaluate(() => globalThis.workerBalance)).toBe(1);
  await page.evaluate(() => { location.hash = '#/'; });
  await expect.poll(() => page.evaluate(() => globalThis.workerBalance)).toBe(0);
});

for (const id of ['des', 'tripledes', 'blowfish']) {
  test(`crypto: ${id} OpenSSL Hex preserves salt and empty plaintext`, async ({ page }) => {
    await openTool(page, id);
    const io = ioSection(page), out = io.locator('textarea.out');
    await setOption(io, '암호문 형식', 'hex');
    await setOption(io, '레거시 새 암호화 허용', true);
    await fillInputs(io, ['', '비밀번호']);
    await clickAction(io, '암호화');
    await expect(out).toHaveValue(/^53616c7465645f5f[0-9a-f]+$/);
    const encrypted = await out.inputValue();
    await fillInputs(io, [encrypted]);
    await clickAction(io, '복호화');
    await expect(io).toHaveAttribute('aria-busy', 'false');
    await expect(out).toHaveValue('');
    await expect(io.locator('.io-status')).not.toContainText('실패');
  });
}

test.describe('crypto: first engine load failure', () => {
  // Deliberately failed module fetch; UI must show Korean guidance and permit retry.
  test.use({ allowConsoleErrors: ['Failed to load resource'] });
  test('AES reports a Korean error and a fresh Worker retries successfully', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Playwright routes do not intercept Worker module imports in these engines.');
    await openTool(page, 'aes');
    const io = ioSection(page);
    await page.route('**/js/lib/crypto/aes-envelope.js', (route) => route.abort());
    await clickAction(io, '암호화');
    await expect(io.locator('textarea.out')).toHaveValue('⚠ 암호 구현을 불러오지 못했습니다. 연결을 확인하고 다시 시도하세요.');
    await page.unroute('**/js/lib/crypto/aes-envelope.js');
    await clickAction(io, '암호화');
    await expect(io.locator('textarea.out')).toHaveValue(/^[A-Za-z0-9+/=]+$/);
  });
});

test('crypto: large JWT signing Worker ends on route exit', async ({ page }) => {
  await openTool(page, 'jwt');
  await page.evaluate(() => {
    const Original = Worker;
    globalThis.workerBalance = 0;
    globalThis.Worker = class extends Original {
      constructor(...args) { super(...args); globalThis.workerBalance++; }
      terminate() { globalThis.workerBalance--; super.terminate(); }
    };
  });
  // Hold the Worker entry point so route cleanup, not computation speed, decides the result.
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  await page.route('**/js/workers/crypto.js', async (route) => { await gate; await route.continue().catch(() => {}); });
  try {
    const io = ioSection(page, 1);
    await fillInputs(io, [JSON.stringify({ value: 'x'.repeat(70 * 1024) }), 'secret']);
    await clickAction(io, 'JWT 생성');
    await expect.poll(() => page.evaluate(() => globalThis.workerBalance)).toBe(1);
    await page.evaluate(() => { location.hash = '#/'; });
    await expect.poll(() => page.evaluate(() => globalThis.workerBalance)).toBe(0);
  } finally { release(); await page.unrouteAll({ behavior: 'wait' }); }
});

test('crypto: bcrypt matches Go and the previous engine at UTF-8 and NUL boundaries', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { hashBcrypt, verifyBcrypt } = await import('/js/lib/crypto/bcrypt.js');
    const { hex, unhex } = await import('/js/lib/crypto/bytes.js');
    const utf8 = text => new TextEncoder().encode(text);
    const key = utf8('allmine'), salt = unhex('0065c9654b13e3c714efec85201e6df31e00').subarray(1, 17);
    const hash = hashBcrypt(key, 10, { salt });
    const zero = new Uint8Array(16);
    const boundary = hashBcrypt(utf8('한'.repeat(24)), 4, { salt: zero });
    return {
      hash, key: hex(key), salt: hex(salt),
      empty: hashBcrypt(utf8(''), 4, { salt: zero }),
      nul: hashBcrypt(utf8('a\0b'), 4, { salt: zero }),
      boundary,
      before: verifyBcrypt(utf8('한'.repeat(23) + 'ab'), boundary),
      after: verifyBcrypt(utf8('한'.repeat(24) + 'x'), boundary),
      partial: hashBcrypt(utf8('한'.repeat(23) + 'ab🎁'), 4, { salt: zero }),
    };
  });
  expect(result).toEqual({
    // golang.org/x/crypto/bcrypt TestBcryptingIsCorrect.
    hash: '$2a$10$XajjQvNhvvRt5GSeFk1xFeyqRrsxkhBkUiQeg0dt.wU1qD4aFDcga',
    key: '616c6c6d696e65', salt: '65c9654b13e3c714efec85201e6df31e',
    // Fixed zero salt for compatibility fixtures only.
    empty: '$2a$04$......................w74bL5gU7LSJClZClCa.Pkz14aTv/XO',
    nul: '$2a$04$......................K57FuF8SmTqT01ikAqOGGXW9QYefs8O',
    boundary: '$2a$04$......................ByIa655iB3tkvKiVG6kfHXU0yHy5nj2',
    before: false, after: true,
    partial: '$2a$04$......................LR7MbBTmQ.HyM8hDIVy18rUlWTGPdDe',
  });
});

test('crypto: bcrypt rejects malformed, noncanonical or excessive parameters before expansion', async ({ page }) => {
  await page.goto('/');
  const errors = await page.evaluate(async () => {
    const { hashBcrypt, verifyBcrypt } = await import('/js/lib/crypto/bcrypt.js');
    const key = new TextEncoder().encode('temporary-test-value');
    const hash = '$2a$04$......................ini1L2hXWkegMV822DC6vks..mWmZHK';
    const invalid = [
      hash.slice(0, -1), hash + '.', hash.replace('$04$', '$03$'), hash.replace('$04$', '$32$'),
      hash.replace('$04$', '$4a$'), hash.replace('..', '-.'), hash.replace('..ini', '.Aini'),
      hash.slice(0, -1) + 'L', hash.replace('$04$', '$31$'), 'x'.repeat(1024 * 1024),
    ];
    const actions = [
      ...invalid.map(value => () => verifyBcrypt(key, value)),
      ...[3, 4.5, 16, NaN].map(cost => () => hashBcrypt(key, cost)),
      ...[15, 17].map(length => () => hashBcrypt(key, 4, { salt: new Uint8Array(length) })),
      () => hashBcrypt(new Uint8Array(65537), 4),
    ];
    return actions.map(action => {
      try { action(); return false; }
      catch (error) { return /[가-힣]/.test(error.message) && !error.message.includes('temporary-test-value'); }
    });
  });
  expect(errors.every(Boolean)).toBe(true);
});

for (const [algorithm, label, slow, fast, progress, prefix] of [
  ['bcrypt', 'bcrypt Cost', 15, 4, /bcrypt 계산 중… \d+%/, /^\$2a\$04\$/],
  ['argon2id', 'Argon2 메모리(MiB)', 64, 1, /Argon2 계산 중… \d+%/, /^\$argon2id\$v=19\$m=1024,t=3,p=1\$/],
]) test(`crypto: ${algorithm} progress, cancellation, retry and route cleanup`, async ({ page }) => {
  const external = [];
  page.on('request', req => { if (new URL(req.url()).hostname === 'cdn.jsdelivr.net') external.push(req.url()); });
  await openTool(page, 'password-hash');
  await page.evaluate(() => {
    const NativeWorker = Worker;
    globalThis.passwordWorkers = 0;
    globalThis.Worker = class extends NativeWorker {
      constructor(...args) { super(...args); globalThis.passwordWorkers++; }
      terminate() { globalThis.passwordWorkers--; super.terminate(); }
    };
  });
  const workers = () => page.evaluate(() => globalThis.passwordWorkers);
  const io = ioSection(page), out = io.locator('textarea.out');
  await setOption(io, '알고리즘', algorithm);
  await setOption(io, label, slow);
  await clickAction(io, '해시 생성');
  await expect(io.locator('.io-status')).toContainText(progress);
  await clickAction(io, '취소');
  await expect(out).toHaveValue('작업이 취소되었습니다.');
  expect(await workers()).toBe(0);
  await setOption(io, label, fast);
  await clickAction(io, '해시 생성');
  await expect(out).toHaveValue(prefix);
  expect(await workers()).toBe(0);
  await setOption(io, label, slow);
  await clickAction(io, '해시 생성');
  await expect.poll(workers).toBe(1);
  await page.evaluate(() => { location.hash = '#/'; });
  await expect.poll(workers).toBe(0);
  expect(external).toEqual([]);
});

test('crypto: RFC 7693 and BLAKE3 keyed and unkeyed tree vectors', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { blake2b, blake2s } = await import('/js/lib/crypto/blake2.js');
    const { blake3 } = await import('/js/lib/crypto/blake3.js');
    const { hex } = await import('/js/lib/crypto/bytes.js');
    const abc = new TextEncoder().encode('abc');
    const key = new TextEncoder().encode('whats the Elvish word for friend');
    const input = Uint8Array.from({ length: 5121 }, (_, i) => i % 251);
    return [blake2b(abc), blake2s(abc), blake3(input.subarray(0, 1025), 64), blake3(input, 64, key)].map(hex);
  });
  // RFC 7693 appendices A/B and BLAKE3-team test_vectors.json.
  expect(result).toEqual([
    'ba80a53f981c4d0d6a2797b69f12f6e94c212f14685ac4b74b12bb6fdbffa2d17d87c5392aab792dc252d5de4533cc9518d38aa8dbf1925ab92386edd4009923',
    '508c5e8c327c14e2e1a72ba34eeb452f37458b209ed63a294d999b4c86675982',
    'd00278ae47eb27b34faecf67b4fe263f82d5412916c1ffd97c8cb7fb814b8444f4c4a22b4b399155358a994e52bf255de60035742ec71bd08ac275a1b51cc6bf',
    '6ccf1c34753e7a044db80798ecd0782a8f76f33563accaddbfbb2e0ea4b2d0240d07e63f13667a8d1490e5e04f13eb617aea16a8c8a5aaed1ef6fbde1b0515e3',
  ]);
});

test('crypto: xxHash length boundaries, leading zeros and Zstandard content checksum', async ({ page }) => {
  // Python xxhash with default seed, displayed most significant byte first.
  const cases = [
    [1, 'e934a84adb052768', 'c44bdff4074eecdb', 'a6cd5e9392000f6ac44bdff4074eecdb'],
    [5, 'dd0274386e26030c', 'b075753a84ca0fbe', '9434532106a7c141c920d2347a85929b'],
    [9, '67d85784a7c78c5b', 'e9612598145bb9dc', '16c769d83e4aebce907931979dca3746'],
    [128, '7a7fe14647b9ab92', '85c6174c7ff4c46b', '14792fc3af88dc6c05321a0b64d67b41'],
    [129, '0ba25dfd6e891fcf', 'ec7642b431ba3e5a', 'dd5e74ac6b45f54ebc30b63382b09a3b'],
    [240, '012947f0da6a27b1', '375a384d957fe865', '65b5be86da5540e7c92b68e16f83bbb6'],
    [241, '8d643f23bf2808e1', '02e8cd95421c6d02', '1da1cb61bcb8a2a102e8cd95421c6d02'],
    [1024, '138e26c65048ce29', 'e5d78bafa45b2aa5', 'd0ac1f7b93bf57b9e5d78bafa45b2aa5'],
    [1025, 'cfd73aedd2d6a39d', 'e95c42288f28186e', '2882ebca04ec915ce95c42288f28186e'],
  ];
  await page.goto('/');
  const results = await page.evaluate(async sizes => {
    const { modernHashes } = await import('/js/lib/crypto/modern.js');
    const { compress } = await import('/js/lib/archive/zstd-encode.js');
    return sizes.map(size => {
      const input = Uint8Array.from({ length: size + 3 }, (_, i) => (i - 3) % 251).subarray(3);
      const frame = compress(input);
      const checksum = new DataView(frame.buffer, frame.byteOffset + frame.length - 4).getUint32(0, true);
      return [...modernHashes(input).slice(5).map(row => row[1]), checksum];
    });
  }, cases.map(([size]) => size));
  expect(results).toEqual(cases.map(([, h64, h3, h128]) => [h64, h3, h128, parseInt(h64.slice(-8), 16)]));
});

test('crypto: Argon2d, Argon2i and Argon2id RFC 9106 section 5 vectors and independent PHC', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { deriveArgon2, verifyArgon2, hashArgon2 } = await import('/js/lib/crypto/argon2.js');
    const { hex } = await import('/js/lib/crypto/bytes.js');
    const pattern = (length, byte) => new Uint8Array(length).fill(byte);
    const tags = ['argon2d', 'argon2i', 'argon2id'].map(variant => hex(deriveArgon2(pattern(32, 1), pattern(16, 2), {
      variant, memory: 32, iterations: 3, lanes: 4, secret: pattern(8, 3), associatedData: pattern(12, 4),
    })));
    // argon2-cffi, non-multiple memory, embedded NUL and a tag longer than one BLAKE2b output.
    const encoded = '$argon2id$v=19$m=1027,t=2,p=3$MTIzNDU2Nzg$hksPDng17VD/bswINjs4HtIrza9oE6G6n1IdGdL/7idLW33S/cxlVGoRmOwOczQRuk3LNH1Jgjy83UyLO6UPaTw';
    const password = new TextEncoder().encode('abc\0def');
    const make = () => hashArgon2(password, { memoryMiB: 1, iterations: 1, lanes: 16 });
    return { tags, valid: verifyArgon2(password, encoded), wrong: verifyArgon2(password.subarray(0, 3), encoded),
      fresh: make().split('$')[4] !== make().split('$')[4] };
  });
  expect(result).toEqual({ tags: [
    '512b391b6f1162975371d30919734294f868e3be3984f3c1a13a4db9fabe4acb',
    'c814d9d1dc7f37aa13f0d77f2494bda1c8de6b016dd388d29952a4c4672b6ce8',
    '0d640df58d78766c08c037a34a8b53c9d01ef0452d75b65eb52520e96b01e659',
  ], valid: true, wrong: false, fresh: true });
});

test('crypto: Argon2 rejects excessive costs and malformed PHC input before matrix allocation', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { hashArgon2, verifyArgon2 } = await import('/js/lib/crypto/argon2.js');
    const password = new TextEncoder().encode('temporary-test-value');
    const record = '$argon2id$v=19$m=1024,t=2,p=2$MDEyMzQ1Njc4OWFiY2RlZg$AoEKtKxT/TenfyPX4UrZSnDnmZtGjHgNh6KE7aHJu9Q';
    const invalid = [
      record.replace('v=19', 'v=16'), record.replace('argon2id', 'argon2x'), record + '=',
      record.replace('m=1024', 'm=15'), record.replace('m=1024', 'm=1048577'), record.replace('m=1024', 'm=1e9'),
      record.replace('t=2', 't=0'), record.replace('t=2', 't=21'), record.replace('p=2', 'p=17'),
      record.replace('p=2', 'p=0'), record.replace('p=2', 'p=02'), record.replace('Zg$', 'Zh$'),
      record.replace(/MDEy[^$]+/, 'YQ'), record.replace(/AoEK.+/, 'YQ'), record.slice(0, -1) + 'R',
      record.replace('AoEK', 'x'.repeat(99000)), record + 'x'.repeat(200000),
    ];
    const actions = [
      ...invalid.map(encoded => () => verifyArgon2(password, encoded)),
      ...[{ memoryMiB: 0 }, { memoryMiB: 1025 }, { memoryMiB: 1.5 }, { iterations: 0.5 }, { lanes: 1.5 },
        { variant: 'invalid' }].map(opts => () => hashArgon2(password, opts)),
      () => hashArgon2(new Uint8Array(65537)),
    ];
    const Original = Uint32Array;
    let allocations = 0;
    // Never reserve a large buffer even if the validation regresses.
    globalThis.Uint32Array = class extends Original {
      constructor(n) {
        if (n >= 1024) { allocations++; throw new RangeError(); }
        super(n);
      }
    };
    try {
      const errors = actions.map(action => {
        try { action(); return false; }
        catch (error) { return /[가-힣]/.test(error.message) && !/temporary-test-value|MDEy/.test(error.message); }
      });
      const before = allocations;
      let allocationError;
      try { hashArgon2(password, { memoryMiB: 1024, iterations: 20, lanes: 16 }); }
      catch (error) { allocationError = error.message; }
      return [errors.every(Boolean), before, allocations, allocationError];
    } finally { globalThis.Uint32Array = Original; }
  });
  expect(result).toEqual([true, 0, 1, expect.stringContaining('메모리를 할당하지 못했습니다')]);
});

test('crypto: large modern hash Worker can be cancelled and retried without detaching input', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { runCrypto } = await import('/js/lib/crypto/worker-client.js');
    const { MAX_CRYPTO_BYTES } = await import('/js/lib/crypto/bytes.js');
    const data = new Uint8Array(MAX_CRYPTO_BYTES).fill(42), key = new Uint8Array(32).fill(7);
    const stop = new AbortController();
    let progress = 0, cancelled = false, limited = false;
    try {
      await runCrypto('hash-modern', { data, key }, stop.signal, percent => {
        progress = percent;
        stop.abort();
      });
    } catch (error) { cancelled = error.name === 'AbortError'; }
    try { await runCrypto('hash-modern', { data: new Uint8Array(MAX_CRYPTO_BYTES + 1), key }); }
    catch (error) { limited = /바이트/.test(error.message); }
    const messages = [];
    const rows = await runCrypto('hash-modern', { data: data.slice(0, 10), key }, undefined, v => messages.push(v));
    return [cancelled, limited, data.length, data[0], key[31], progress > 0, messages, rows.length];
  });
  expect(result).toEqual([true, true, 16777216, 42, 7, true, [12, 25, 37, 50, 62, 75, 87, 100], 8]);
});

test('Ed25519 RFC 8032, X25519 RFC 7748, WebCrypto와 자체 구현', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { edGenerate, edPublic, edSign, edVerify, x25519 } = await import('/js/lib/crypto/curve25519.js');
    const { hex, unhex, equal } = await import('/js/lib/crypto/bytes.js');
    const publicKey = unhex('d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a');
    const signature = unhex('e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155'
      + '5fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b');
    const input = new Uint8Array();
    const u = new Uint8Array(32);
    u[0] = 9;
    const pair = await edGenerate();
    const expected = await edSign(pair.seed, input);
    const results = [];
    for (const fallback of [false, true]) {
      if (fallback) Object.defineProperty(crypto, 'subtle', { configurable: true, value: undefined });
      const signed = await edSign(pair.seed, input);
      const altered = signature.slice();
      altered[63] = 255;
      results.push([
        await edVerify(publicKey, signature, input),
        await edVerify(publicKey, signature, u),
        await edVerify(publicKey, altered, input),
        await edVerify(new Uint8Array(32), signature, input),
        equal(signed, expected), equal(await edPublic(pair.seed), pair.publicKey),
        hex(await x25519(u, u)),
      ]);
    }
    return results;
  });
  for (const row of result) expect(row).toEqual([true, false, false, false, true, true,
    '422c8e7a6227d7bca1350b3e2bb7279f7897b87bb6854b783c60e80311ae3079']);
});

test('OpenPGP RFC 3394 키 래핑, CRC-24, S2K와 AES-CFB를 Node로 교차 검증한다', async ({ page }) => {
  await page.goto('/');
  const expectedKey = createHash('sha256').update(Buffer.alloc(65536, Buffer.from('12345678비밀번호'))).digest();
  const actual = await page.evaluate(async () => {
    const { keyWrap, s2k, seal } = await import('/js/lib/pgp/symmetric.js');
    const { crc24, utf8 } = await import('/js/lib/pgp/packets.js');
    const { hex, unhex } = await import('/js/lib/crypto/bytes.js');
    const kek = unhex('000102030405060708090a0b0c0d0e0f');
    const data = unhex('00112233445566778899aabbccddeeff');
    const wrapped = keyWrap(kek, data), restored = keyWrap(kek, wrapped, true);
    const key = await s2k('비밀번호', 3, 8, utf8('12345678'), 96, 32);
    const sealed = await seal(data, key);
    return { wrapped: hex(wrapped), restored: hex(restored), crc: hex(crc24(utf8('123456789'))),
      derived: hex(key), encrypted: hex(sealed) };
  });
  expect(actual.wrapped).toBe('1fa68b0a8112b447aef34bd8fb5a7b829d3e862371d2cfe5');
  expect(actual.restored).toBe('00112233445566778899aabbccddeeff');
  expect(actual.crc).toBe('21cf02');
  expect(actual.derived).toBe(expectedKey.toString('hex'));
  const encrypted = Buffer.from(actual.encrypted, 'hex');
  expect(encrypted[0]).toBe(1);
  const decipher = createDecipheriv('aes-256-cfb', expectedKey, Buffer.alloc(16));
  const plain = Buffer.concat([decipher.update(encrypted.subarray(1)), decipher.final()]);
  expect(plain.subarray(14, 16)).toEqual(plain.subarray(16, 18));
  expect(plain.subarray(18, -20).toString('hex')).toBe(actual.restored + 'd314');
  expect(plain.subarray(-20)).toEqual(createHash('sha1').update(plain.subarray(0, -20)).digest());
});

test('OpenPGP 위조 키·메시지, 초과 길이, 잘린 패킷과 잘못된 키를 거부한다', async ({ page }) => {
  await page.goto('/');
  const errors = await page.evaluate(async () => {
    const pgp = await import('/js/lib/pgp/openpgp.js');
    const { armor, unarmor, packets, packet, MESSAGE_LIMIT, KEY_LIMIT } = await import('/js/lib/pgp/packets.js');
    const { concat } = await import('/js/lib/crypto/bytes.js');
    const { publicKey, privateKey } = await pgp.generate('테스트', 'ecc');
    const text = '민감한 평문 🔐';
    const encrypted = await pgp.encrypt(text, publicKey);
    const other = await pgp.generate('다른 키', 'ecc');
    const changePacket = (label, input, index) => {
      const list = packets(unarmor(label, input));
      const { body } = list[index];
      body[body.length - 1] ^= 1;
      return armor(label, concat(...list.map(({ tag, body }) => packet(tag, body))));
    };
    const badCrc = encrypted.replace(/\n=([A-Za-z0-9+/])/, (_, first) => '\n=' + (first === 'A' ? 'B' : 'A'));
    const errors = [];
    for (const action of [
      () => pgp.encrypt(text, changePacket('PUBLIC KEY BLOCK', publicKey, 2)),
      () => pgp.encrypt(text, changePacket('PUBLIC KEY BLOCK', publicKey, 4)),
      () => pgp.decrypt(changePacket('MESSAGE', encrypted, 0), privateKey),
      () => pgp.decrypt(changePacket('MESSAGE', encrypted, 1), privateKey),
      () => pgp.decrypt(badCrc, privateKey),
      () => pgp.decrypt(encrypted, other.privateKey),
      () => pgp.decrypt(encrypted.slice(0, -10), privateKey),
      () => pgp.encrypt('a'.repeat(MESSAGE_LIMIT + 1), publicKey),
      () => pgp.encrypt(text, 'a'.repeat(KEY_LIMIT + 1)),
      () => packets(Uint8Array.of(0xcb, 255, 255, 255, 255, 255, 0)),
      () => pgp.encrypt(text, ''),
      () => pgp.decrypt('', privateKey),
    ]) {
      try { await action(); errors.push(''); }
      catch (error) { errors.push(error.message); }
    }
    return errors;
  });
  for (const message of errors) {
    expect(message).toMatch(/[가-힣]/);
    expect(message).not.toMatch(/민감한|BEGIN PGP|테스트/);
  }
  expect(errors[2]).toBe(errors[3]);
  expect(errors[4]).toContain('체크섬');
});

test('OpenPGP 키 생성 취소·재시도·화면 이탈 시 Worker를 정리한다', async ({ page }) => {
  await openTool(page, 'pgp-keygen');
  await page.evaluate(() => {
    const OriginalWorker = Worker;
    globalThis.activeWorkers = 0;
    globalThis.Worker = class extends OriginalWorker {
      constructor(...args) { super(...args); globalThis.activeWorkers++; }
      terminate() { globalThis.activeWorkers--; super.terminate(); }
    };
  });
  const io = ioSection(page);
  const count = () => page.evaluate(() => globalThis.activeWorkers);
  await setOption(io, '알고리즘', 'rsa');
  await clickAction(io, '키 생성');
  await clickAction(io, '취소');
  await expect(io.locator('textarea.out')).toHaveValue('작업이 취소되었습니다.');
  expect(await count()).toBe(0);
  await setOption(io, '알고리즘', 'ecc');
  await clickAction(io, '키 생성');
  await expect(io.locator('textarea.out')).toHaveValue(/END PGP PRIVATE KEY BLOCK/);
  expect(await count()).toBe(0);
  await setOption(io, '알고리즘', 'rsa');
  await clickAction(io, '키 생성');
  await expect.poll(count).toBe(1);
  await page.evaluate(() => { location.hash = '#/'; });
  await expect.poll(count).toBe(0);
});
