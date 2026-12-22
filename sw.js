// sw.js — 최소 앱 셸만 사전 캐시하고, 도구·엔진은 첫 사용 후 runtime 캐시에 저장한다.
const CACHE_PREFIX = 'wtools-';
// scripts/update_cache_version.py가 앱 셸 내용의 SHA-256 앞 12자리와 일치시킨다.
const CACHE_REVISION = '2da6c11fc2c3';
const CACHE_NAME = CACHE_PREFIX + 'shell-' + CACHE_REVISION;
const RUNTIME_CACHE_NAME = CACHE_PREFIX + 'runtime-' + CACHE_REVISION;
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './sw.js',
  './css/style.css',
  './assets/favicon-192.png',
  './assets/favicon-512.png',
  './assets/favicon-512-maskable.png',
  './js/core.js',
  './js/lib/common/base64.js',
  './js/lib/common/runtime-resources.js',
  './js/main.js',
  './js/runtime-cache.js',
  './js/tool-manifest.js',
  './js/theme.js',
];
const RUNTIME_ASSETS = [
  './js/lib/pki/certificate.js',
  './js/lib/pki/chain.js',
  './js/lib/pki/client.js',
  './js/lib/pki/csr.js',
  './js/lib/pki/der.js',
  './js/lib/pki/dsa.js',
  './js/lib/pki/dump.js',
  './js/lib/pki/encrypted.js',
  './js/lib/pki/keys.js',
  './js/lib/pki/names.js',
  './js/lib/pki/revocation.js',
  './js/lib/pki/signatures.js',
  './js/workers/pki.js',
  './assets/data/emoji.json',
  './assets/data/network-reference.json',
  './assets/data/brotli-dictionary.bin',
  './assets/data/figlet/Banner.flf',
  './assets/data/figlet/Big.flf',
  './assets/data/figlet/Block.flf',
  './assets/data/figlet/Doom.flf',
  './assets/data/figlet/Ghost.flf',
  './assets/data/figlet/Shadow.flf',
  './assets/data/figlet/Slant.flf',
  './assets/data/figlet/Small.flf',
  './assets/data/figlet/Speed.flf',
  './assets/data/figlet/Standard.flf',
  './assets/eff-short-wordlist-1.txt',
  './js/lib/pgp/keys.js',
  './js/lib/pgp/openpgp.js',
  './js/lib/pgp/packets.js',
  './js/lib/pgp/rsa.js',
  './js/lib/pgp/symmetric.js',
  './js/lib/archive/brotli-encode.js',
  './js/lib/archive/brotli-decode.js',
  './js/lib/archive/brotli-tables.js',
  './js/lib/archive/codec-io.js',
  './js/lib/archive/bzip2.js',
  './js/lib/archive/bzip2-random.js',
  './js/lib/archive/lz4.js',
  './js/lib/archive/xxhash32.js',
  './js/lib/archive/xxhash64.js',
  './js/lib/archive/zstd-encode.js',
  './js/lib/archive/zstd-decode.js',
  './js/lib/archive/zstd-entropy.js',
  './js/lib/archive/deflate.js',
  './js/lib/archive/lzma.js',
  './js/lib/archive/lzma-io.js',
  './js/lib/archive/zip.js',
  './js/lib/archive/zip-worker-client.js',
  './js/lib/code/syntax-highlighter.js',
  './js/lib/code/formatter.js',
  './js/lib/code/sql-formatter.js',
  './js/lib/data/yaml.js',
  './js/lib/data/toml.js',
  './js/lib/data/jsonpath.js',
  './js/lib/data/jmespath.js',
  './js/lib/data/json-schema.js',
  './js/lib/crypto/md4.js',
  './js/lib/diff/myers.js',
  './js/lib/media/image-data.js',
  './js/lib/media/gif.js',
  './js/lib/markdown/parser.js',
  './js/lib/network/user-agent.js',
  './js/lib/qr/encoder.js',
  './js/lib/qr/decoder.js',
  './js/lib/text/figlet.js',
  './js/tools/archive.js',
  './js/tools/cryptotools.js',
  './js/tools/dataformat.js',
  './js/tools/datetime.js',
  './js/tools/devfmt-format.js',
  './js/tools/devfmt-convert.js',
  './js/tools/devfmt-diff.js',
  './js/tools/devfmt-reference.js',
  './js/tools/encoding.js',
  './js/tools/hashing.js',
  './js/tools/mathtools.js',
  './js/tools/media.js',
  './js/tools/network.js',
  './js/tools/pki.js',
  './js/tools/stringtools.js',
  './js/workers/archive-codec.js',
  './js/workers/zip.js',
  './js/workers/code-format.js',
  './js/workers/file-hash.js',
  './js/workers/gif-encode.js',
  './js/workers/jsonpath.js',
  './js/workers/jmespath.js',
  './js/workers/json-schema.js',
  './js/workers/markdown-render.js',
  './js/workers/qr-decode.js',
  './js/workers/text-diff.js',
  './js/workers/toml.js',
  './js/workers/yaml.js',
  './js/lib/crypto/aes.js',
  './js/lib/crypto/curve25519.js',
  './js/lib/crypto/ed-keys.js',
  './js/workers/public-key.js',
  './js/lib/crypto/hash64.js',
  './js/lib/crypto/hash-base.js',
  './js/lib/crypto/blowfish-constants.js',
  './js/lib/crypto/keccak.js',
  './js/lib/crypto/openssl.js',
  './js/lib/crypto/md2.js',
  './js/lib/crypto/legacy.js',
  './js/lib/crypto/bytes.js',
  './js/lib/crypto/worker-client.js',
  './js/lib/crypto/des.js',
  './js/lib/crypto/cipher.js',
  './js/lib/crypto/hash.js',
  './js/lib/crypto/hash32.js',
  './js/lib/crypto/blowfish.js',
  './js/lib/crypto/bcrypt.js',
  './js/lib/crypto/argon2.js',
  './js/lib/crypto/blake2.js',
  './js/lib/crypto/blake3.js',
  './js/lib/crypto/xxh3.js',
  './js/lib/crypto/modern.js',
  './js/workers/modern-hash.js',
  './js/lib/crypto/pbkdf2.js',
  './js/workers/password-hash.js',
  './js/lib/crypto/aes-envelope.js',
  './js/workers/crypto.js',
];

const shellUrls = new Set(APP_SHELL.map((ref) => new URL(ref, self.registration.scope).href));
const assetUrls = new Set([...APP_SHELL, ...RUNTIME_ASSETS].map((ref) => new URL(ref, self.registration.scope).href));
const cacheFor = (request) => caches.open(shellUrls.has(request.url) ? CACHE_NAME : RUNTIME_CACHE_NAME);

function canonicalRequest(request) {
  const url = new URL(request.url);
  // The router retries failed imports with this sole cache-busting parameter.
  if (/^\?retry=\d+$/.test(url.search)) {
    url.search = '';
    if (assetUrls.has(url.href)) return new Request(url, request);
  }
  return request;
}

async function cacheUsedAssets(urls) {
  const allowed = new Set();
  for (const value of urls.slice(0, assetUrls.size)) {
    try {
      const request = canonicalRequest(new Request(value));
      if (assetUrls.has(request.url)) allowed.add(request.url);
    } catch { /* Ignore invalid resource metadata. */ }
  }
  const queue = [...allowed];
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (next < queue.length) {
      const request = new Request(queue[next++]);
      const cache = await cacheFor(request);
      if (await cache.match(request)) continue;
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response);
      } catch { /* Offline setup may be retried by using the asset online. */ }
    }
  }));
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(APP_SHELL.map(async (ref) => {
      const request = new Request(new URL(ref, self.registration.scope), { cache: 'reload' });
      const response = await fetch(request);
      if (!response.ok) throw new Error(`앱 셸을 가져오지 못했습니다: ${ref}`);
      await cache.put(request, response);
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // Previous versions also created external caches. Drop all obsolete W-Tools caches.
    await Promise.all(keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME && key !== RUNTIME_CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data?.type === 'CACHE_USED_ASSETS' && Array.isArray(event.data.urls))
    event.waitUntil(cacheUsedAssets(event.data.urls));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;
  const cacheKey = canonicalRequest(request);
  const listed = assetUrls.has(cacheKey.url);
  if (!listed && request.mode !== 'navigate') return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (request.mode === 'navigate' && response.status === 404) {
        const fallback = await caches.match(new URL('./index.html', self.registration.scope));
        if (fallback) return fallback;
      }
      if (listed && response.ok) {
        const cache = await cacheFor(cacheKey);
        await cache.put(cacheKey, response.clone());
      }
      return response;
    } catch (error) {
      const cached = listed && await caches.match(cacheKey);
      if (cached) return cached;
      if (request.mode === 'navigate') {
        const fallback = await caches.match(new URL('./index.html', self.registration.scope));
        if (fallback) return fallback;
      }
      return new Response('오프라인 캐시에서 요청한 자산을 찾지 못했습니다. (SWN001) 새로고침 후 다시 시도하세요.', {
        status: 503,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*',
          'X-WTools-Error': 'SWN001',
        },
      });
    }
  })());
});
