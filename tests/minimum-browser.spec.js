import { test, expect } from '@playwright/test';

test('구형 기준 엔진에서 홈과 지연 로드 도구가 동작한다', async ({ page, browserName }) => {
  const toolRequests = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/js/tools/')) toolRequests.push(request.url());
  });
  await page.goto('/');
  await expect(page.locator('.home h1')).toHaveText('W-Tools');
  expect(toolRequests).toEqual([]);
  await page.goto('/#/tool/base64');
  await expect(page.locator('.tool-header h1')).toHaveText('Base64 인코딩/디코딩');
  const io = page.locator('#content .io');
  await io.locator('textarea.mono:not(.out)').fill('최소 브라우저');
  await io.getByRole('button', { name: '인코딩' }).click();
  await expect(io.locator('textarea.out')).not.toHaveValue('');
  const features = await page.evaluate(() => ({
    webcrypto: !!globalThis.crypto?.subtle,
    worker: typeof Worker === 'function',
    canvas: !!document.createElement('canvas').getContext('2d'),
    imageBitmap: typeof createImageBitmap === 'function',
  }));
  expect(features, `${browserName} 핵심 API`).toEqual({
    webcrypto: true, worker: true, canvas: true, imageBitmap: true,
  });
});

test('구형 기준 엔진에서 자체 DEFLATE·ZIP과 압축 Worker가 동작한다', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const codec = await import('/js/lib/archive/deflate.js');
    const source = new TextEncoder().encode('최소 브라우저 DEFLATE 왕복 '.repeat(100));
    const decoder = new TextDecoder();
    const formats = {};
    for (const format of ['gzip', 'zlib', 'raw-deflate']) {
      const packed = await codec.compress(source, { format, level: 1, preferNative: false });
      const unpacked = await codec.decompress(packed, {
        format, maxOutputLength: source.length, preferNative: false,
      });
      formats[format] = decoder.decode(unpacked);
    }

    const worker = new Worker('/js/workers/archive-codec.js', { type: 'module' });
    const request = (payload, transfer = []) => new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.presentation || data.output);
      worker.onerror = ({ message }) => reject(new Error(message));
      worker.postMessage(payload, transfer);
    });
    const workerInput = source.slice();
    const packed = await request({ codec: 'gzip', action: 'comp', bytes: workerInput, level: 1 },
      [workerInput.buffer]);
    const unpacked = await request({
      codec: 'gzip', action: 'decomp', bytes: packed, level: 1, maxOutputLength: source.length,
    }, [packed.buffer]);
    const lzmaInput = source.slice();
    const lzmaPacked = await request({ codec: 'lzma', action: 'comp', bytes: lzmaInput, level: 5 },
      [lzmaInput.buffer]);
    const { bytesToB64 } = await import('/js/lib/common/base64.js');
    const lzmaText = await request({ codec: 'lzma', action: 'decomp', presentation: {
      text: bytesToB64(lzmaPacked), ifmt: 'base64', ofmt: 'text',
    } });
    const lzmaOutput = await request({
      codec: 'lzma', action: 'decomp', bytes: lzmaPacked, maxOutputLength: source.length,
    }, [lzmaPacked.buffer]);
    const brotliPacked = await request({ codec: 'brotli', action: 'comp', bytes: source.slice(), level: 11 });
    const brotliText = await request({ codec: 'brotli', action: 'decomp',
      presentation: { text: bytesToB64(brotliPacked), ifmt: 'base64', ofmt: 'text' },
    });
    const brotliOutput = await request({ codec: 'brotli', action: 'decomp', bytes: brotliPacked,
    }, [brotliPacked.buffer]);
    const additional = {};
    for (const codec of ['zstd', 'lz4']) {
      const packed = await request({ codec, action: 'comp', bytes: source.slice(), level: 3 });
      additional[codec] = decoder.decode(await request({ codec, action: 'decomp', bytes: packed,
        maxOutputLength: source.length }));
    }
    const bzip2 = Uint8Array.from(atob('QlpoOTFBWSZTWc+dPa0AAA1RgAAQQAAKZ9yAIABQpgAAr/VKGNTGopTTa6VMMsvW0rWhDTbLimEpshx8h+LuSKcKEhnzp7Wg'), (char) => char.charCodeAt(0));
    additional.bzip2 = decoder.decode(await request({ codec: 'bzip2', action: 'decomp', bytes: bzip2 }));
    worker.terminate();

    const { runZipWorker } = await import('/js/lib/archive/zip-worker-client.js');
    const zipInput = source.slice();
    const archive = await runZipWorker('create', {
      entries: [{ name: '한글.txt', data: zipInput }], level: 6,
    });
    const [zipEntry] = await runZipWorker('extract', { bytes: archive });
    return {
      formats, additional,
      worker: decoder.decode(unpacked),
      lzma: decoder.decode(lzmaOutput),
      brotli: decoder.decode(brotliOutput),
      brotliPreview: brotliText.preview,
      brotliDownload: await brotliText.blob.text(),
      lzmaPreview: lzmaText.preview,
      lzmaDownload: await lzmaText.blob.text(),
      zip: { name: zipEntry.name, text: decoder.decode(zipEntry.data) },
    };
  });
  const expected = '최소 브라우저 DEFLATE 왕복 '.repeat(100);
  expect(result).toEqual({
    formats: { gzip: expected, zlib: expected, 'raw-deflate': expected },
    additional: { zstd: expected, lz4: expected, bzip2: 'hello wtools compression test\n'.repeat(3) },
    worker: expected,
    lzma: expected,
    brotli: expected,
    brotliPreview: expected,
    brotliDownload: expected,
    lzmaPreview: expected,
    lzmaDownload: expected,
    zip: { name: '한글.txt', text: expected },
  });
});

test('구형 기준 엔진에서 자체 암호·해시와 모듈 Worker가 동작한다', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { digest, hmac } = await import('/js/lib/crypto/hash.js');
    const { cipher } = await import('/js/lib/crypto/cipher.js');
    const { hex, unhex } = await import('/js/lib/crypto/bytes.js');
    const { runCrypto } = await import('/js/lib/crypto/worker-client.js');
    const input = new TextEncoder().encode('abc');
    return {
      sha512: hex(await digest('SHA512', input, { native: false })),
      keccak: hex(await digest('Keccak-256', new Uint8Array())),
      hmac: hex(await hmac('SHA256', input, new TextEncoder().encode('key'), { native: false })),
      aes192: hex(await cipher({ mode: 'ECB', padding: false, data: unhex('00112233445566778899aabbccddeeff'), key: unhex('000102030405060708090a0b0c0d0e0f1011121314151617'), iv: new Uint8Array() })),
      worker: hex(await runCrypto('digest', { name: 'MD5', data: input })),
    };
  });
  expect(result).toEqual({
    sha512: 'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
    keccak: 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470',
    hmac: '9c196e32dc0175f86f4b1cb89289d6619de6bee699e4c378e68309ed97a1a6ab',
    aes192: 'dda97ca4864cdfe06eaf70a0ec0d7191',
    worker: '900150983cd24fb0d6963f7d28e17f72',
  });
});

test('구형 기준 엔진에서 PKI Worker로 RSA 키 생성·서명과 CSR 검사를 수행한다', async ({ page }) => {
  await page.goto('/');
  const actual = await page.evaluate(async () => {
    const { runPki } = await import('/js/lib/pki/client.js');
    const { privatePem, publicPem } = await runPki('rsa', { size: 2048 });
    const params = { alg: 'RS256', message: '공개키 서명' };
    const signature = await runPki('signature', { ...params, pem: privatePem });
    const verified = await runPki('signature', { ...params, pem: publicPem, signature });
    const pem = await runPki('createCsr', { pem: privatePem, fields: [['CN', 'example.test']], sans: [] });
    const csr = await runPki('parseCsr', { pem });
    return [verified, csr.valid, csr.subject];
  });
  expect(actual).toEqual([true, true, '/CN=example.test']);
});

test('구형 기준 엔진에서 bcrypt Worker로 해시를 생성하고 기존 해시를 검증한다', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { runCrypto } = await import('/js/lib/crypto/worker-client.js');
    const key = new TextEncoder().encode('abc');
    const hash = await runCrypto('bcrypt', { operation: 'generate', key, cost: 4 });
    const encoded = '$2b$05$REsIoahl/gTCW2IfuL98FOFRLWn4zcKsxN2IlEulQfA5j/Q5SWYsm';
    const valid = await runCrypto('bcrypt', { operation: 'verify', key, encoded });
    return [hash, valid, Array.from(key)];
  });
  expect(result).toEqual([expect.stringMatching(/^\$2a\$04\$/), true, [97, 98, 99]]);
});

test('구형 기준 엔진에서 자체 BLAKE·xxHash와 Argon2 Worker를 실행한다', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { runCrypto } = await import('/js/lib/crypto/worker-client.js');
    const data = new Uint8Array([0, 1, 255]), key = new TextEncoder().encode('한글🤎');
    const rows = await runCrypto('hash-modern', { data, key: new Uint8Array() });
    const encoded = '$argon2id$v=19$m=1024,t=2,p=2$MDEyMzQ1Njc4OWFiY2RlZg$AoEKtKxT/TenfyPX4UrZSnDnmZtGjHgNh6KE7aHJu9Q';
    const valid = await runCrypto('argon2', { operation: 'verify', key, encoded });
    return [rows[3][1], rows[7][1], valid, Array.from(data), new TextDecoder().decode(key)];
  });
  expect(result).toEqual(['70ab40eda5eeffb135a717da0e93105247eb379e241511deb3475c33843b2992',
    'a13aef1444e657458af97d207880c972', true, [0, 1, 255], '한글🤎']);
});

test('구형 기준 엔진에서 Ed25519와 OpenPGP v4 Worker를 실행한다', async ({ page }) => {
  await page.goto('/');
  const actual = await page.evaluate(async () => {
    const { runCrypto } = await import('/js/lib/crypto/worker-client.js');
    const { equal } = await import('/js/lib/crypto/bytes.js');
    const { seed, publicKey } = await runCrypto('ed-gen', {});
    const data = new TextEncoder().encode('한글');
    const signature = await runCrypto('ed-sign', { key: seed, data });
    const verified = await runCrypto('ed-verify', { key: publicKey, data, signature });
    const restored = await runCrypto('ed-public', { key: seed });
    const keys = await runCrypto('pgp-gen', { type: 'ecc', text: '테스트 <test@example.org>', pass: '' });
    const text = await runCrypto('pgp-enc', { key: keys.publicKey, text: '비밀 메시지' });
    return [verified, equal(publicKey, restored), await runCrypto('pgp-dec', { key: keys.privateKey, text })];
  });
  expect(actual).toEqual([true, true, '비밀 메시지']);
});
