// 서비스 워커 무결성·오프라인 캐시 전용 테스트. 일반 spec과 달리 등록을 허용한다.
import { readFileSync } from 'node:fs';
import { test as base, expect } from '@playwright/test';
import { cdnCache } from './cdn-cache.js';
import { brotliDictionaryStream } from './fixtures.js';

const test = base.extend({ ...cdnCache });
test.use({ allowServiceWorker: true });

const EXTERNAL_URL = 'https://cdn.jsdelivr.net/npm/tweetnacl@1.0.3/nacl-fast.min.js';
const REMOVED_BCRYPT_URL = 'https://cdn.jsdelivr.net/npm/bcryptjs@2.4.3/dist/bcrypt.min.js';
const REMOVED_HASH_URL = 'https://cdn.jsdelivr.net/npm/hash-wasm@4.12.0/dist/index.umd.js';
const REMOVED_FFLATE_URL = 'https://cdn.jsdelivr.net/npm/fflate@0.8.2/umd/index.js';
const REMOVED_FFLATE_083_URL = 'https://cdn.jsdelivr.net/npm/fflate@0.8.3/umd/index.js';
const REMOVED_PAKO_URL = 'https://cdn.jsdelivr.net/npm/pako@2.1.0/dist/pako.min.js';
const REMOVED_YAML_URL = 'https://cdn.jsdelivr.net/npm/js-yaml@4.3.1/dist/js-yaml.min.js';
const REMOVED_MARKED_URL = 'https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js';
const REMOVED_HIGHLIGHT_URL = 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js';
const REMOVED_HIGHLIGHT_CSS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github-dark-dimmed.min.css';
const REMOVED_BEAUTIFY_JS_URL = 'https://cdn.jsdelivr.net/npm/js-beautify@1.15.1/js/lib/beautify.min.js';
const REMOVED_BEAUTIFY_CSS_URL = 'https://cdn.jsdelivr.net/npm/js-beautify@1.15.1/js/lib/beautify-css.min.js';
const REMOVED_BEAUTIFY_HTML_URL = 'https://cdn.jsdelivr.net/npm/js-beautify@1.15.1/js/lib/beautify-html.min.js';
const REMOVED_SQL_FORMATTER_URL = 'https://cdn.jsdelivr.net/npm/sql-formatter@15.3.2/dist/sql-formatter.min.js';
const REMOVED_JSONPATH_URL = 'https://unpkg.com/jsonpath-plus@10.3.0/dist/index-browser-umd.min.cjs';
const REMOVED_JMESPATH_URL = 'https://cdn.jsdelivr.net/npm/jmespath@0.16.0/jmespath.min.js';
const REMOVED_Z_SCHEMA_URL = 'https://cdn.jsdelivr.net/npm/z-schema@12.4.0/umd/ZSchema.min.js';
const DEFLATE_ENGINE_PATH = '/js/lib/archive/deflate.js';
const ZIP_ENGINE_PATH = '/js/lib/archive/zip.js';
const ZIP_WORKER_PATH = '/js/workers/zip.js';
const TOML_ENGINE_PATH = '/js/lib/data/toml.js';
const JSONPATH_ENGINE_PATH = '/js/lib/data/jsonpath.js';
const JMESPATH_ENGINE_PATH = '/js/lib/data/jmespath.js';
const JSON_SCHEMA_ENGINE_PATH = '/js/lib/data/json-schema.js';
const emojiLock = JSON.parse(readFileSync(new URL('../scripts/emoji-data-lock.json', import.meta.url), 'utf8'));
const emojiCount = Object.values(emojiLock.groupCounts).reduce((sum, count) => sum + count, 0);

async function waitForControl(page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (navigator.serviceWorker.controller) return;
    await new Promise((resolve) => {
      navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true });
      if (navigator.serviceWorker.controller) resolve();
    });
  });
}

// Existing multi-tool offline regressions explicitly warm the release inventory.
// Separate shell/crypto tests below exercise real first-use caching without this helper.
async function warmRuntimeAssets(page) {
  await page.evaluate(async () => {
    const source = await (await fetch('/sw.js')).text();
    const inventory = source.match(/const RUNTIME_ASSETS = \[(.*?)\];/s)[1];
    const paths = [...inventory.matchAll(/'([^']+)'/g)].map((match) => match[1]);
    let next = 0;
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (next < paths.length) {
        const path = paths[next++], response = await fetch(path);
        if (!response.ok) throw new Error(`Runtime warm failed (${response.status}): ${path}`);
        await response.arrayBuffer();
      }
    }));
  });
}

test('Brotli 제3자 코덱 캐시를 제거하고 자체 코덱·사전이 오프라인에서 동작한다', async ({ page, context }) => {
  const removed = ['/assets/vendor/brotli-compress-1.3.3.mjs', '/assets/vendor/brotli-decompress-1.3.3.mjs'];
  await page.goto('/404.html');
  await page.evaluate(async (paths) => {
    const cache = await caches.open('wtools-shell-obsolete-brotli');
    for (const path of paths) await cache.put(path, new Response('obsolete Brotli codec'));
  }, removed);
  await page.goto('/');
  await waitForControl(page);
  await warmRuntimeAssets(page);
  expect(await page.evaluate(async (paths) => ({
    removed: await Promise.all(paths.map(async (path) => !!await caches.match(path))),
    engine: !!await caches.match('/js/lib/archive/brotli-encode.js'),
    decoder: !!await caches.match('/js/lib/archive/brotli-decode.js'),
    dictionary: !!await caches.match('/assets/data/brotli-dictionary.bin'),
    io: !!await caches.match('/js/lib/archive/codec-io.js'),
  }), removed)).toEqual({ removed: [false, false], engine: true, decoder: true, dictionary: true, io: true });
  await context.setOffline(true);
  await page.goto('/#/tool/brotli');
  const io = page.locator('#content .io').first();
  await io.locator('textarea.mono:not(.out)').fill('오프라인 Brotli 🎁');
  await io.getByRole('button', { name: '압축', exact: true }).click();
  await expect(io.locator('textarea.out')).toHaveValue(/원본/);
  const packed = (await io.locator('textarea.out').inputValue()).split('\n')[0];
  await io.getByLabel('입력 형식').selectOption('base64');
  await io.getByLabel('출력 형식').selectOption('text');
  await io.locator('textarea.mono:not(.out)').fill(packed);
  await io.getByRole('button', { name: '해제', exact: true }).click();
  await expect(io.locator('textarea.out')).toHaveValue('오프라인 Brotli 🎁');
  await io.locator('textarea.mono:not(.out)').fill(brotliDictionaryStream().toString('base64'));
  await io.getByRole('button', { name: '해제', exact: true }).click();
  await expect(io.locator('textarea.out')).toHaveValue('timex');
});

test.describe('Brotli 오프라인 사전 무결성', () => {
  // A deliberately corrupted cached response must fail Fetch's SRI check.
  test.use({ allowConsoleErrors: ['Failed to find a valid digest', 'Failed to load resource'] });
  test('변조된 사전 캐시를 거부하고 온라인 재시도로 복구한다', async ({ page, context }) => {
    await page.goto('/#/tool/brotli');
    await waitForControl(page);
  await warmRuntimeAssets(page);
    await page.evaluate(async () => {
      const name = (await caches.keys()).find((key) => key.startsWith('wtools-runtime-'));
      const cache = await caches.open(name);
      await cache.put('/assets/data/brotli-dictionary.bin', new Response(new Uint8Array(122784)));
    });
    const io = page.locator('#content .io').first();
    await io.getByLabel('입력 형식').selectOption('base64');
    await io.getByLabel('출력 형식').selectOption('text');
    await io.locator('textarea.mono:not(.out)').fill(brotliDictionaryStream().toString('base64'));
    await context.setOffline(true);
    await io.getByRole('button', { name: '해제', exact: true }).click();
    await expect(io.locator('textarea.out')).toHaveValue(/Brotli 표준 사전을 불러오지 못했습니다/);
    await expect(io.getByRole('button', { name: /전체 결과 다운로드/ })).toBeHidden();
    await context.setOffline(false);
    await io.getByRole('button', { name: '해제', exact: true }).click();
    await expect(io.locator('textarea.out')).toHaveValue('timex');
    await context.setOffline(true);
    await io.getByRole('button', { name: '해제', exact: true }).click();
    await expect(io.locator('textarea.out')).toHaveValue('timex');
  });
});

test('LZMA CDN 캐시를 제거하고 자체 Worker 코덱이 오프라인에서 압축·해제한다', async ({ page, context }) => {
  const removed = 'https://cdn.jsdelivr.net/npm/lzma@2.3.2/src/lzma_worker.min.js';
  await page.goto('/404.html');
  await page.evaluate(async (url) => {
    const cache = await caches.open('wtools-external-v16');
    await cache.put(url, new Response('obsolete LZMA library'));
  }, removed);
  await page.goto('/');
  await waitForControl(page);
  await warmRuntimeAssets(page);
  const state = await page.evaluate(async (url) => ({
    keys: await caches.keys(), removed: !!await caches.match(url),
    engine: !!await caches.match('/js/lib/archive/lzma.js'),
    io: !!await caches.match('/js/lib/archive/lzma-io.js'),
  }), removed);
  expect(state.keys).not.toContain('wtools-external-v16');
  expect(state.removed).toBe(false);
  expect(state.engine).toBe(true);
  expect(state.io).toBe(true);
  await context.setOffline(true);
  await page.goto('/#/tool/lzma');
  const io = page.locator('#content .io');
  await io.locator('textarea.mono:not(.out)').fill('오프라인 LZMA 🎁');
  await io.getByRole('button', { name: '압축', exact: true }).click();
  await expect(io.locator('textarea.out')).not.toHaveValue('');
  const packed = (await io.locator('textarea.out').inputValue()).split('\n')[0];
  await io.getByLabel('입력 형식').selectOption('base64');
  await io.getByLabel('출력 형식').selectOption('text');
  await io.locator('textarea.mono:not(.out)').fill(packed);
  await io.getByRole('button', { name: '해제', exact: true }).click();
  await expect(io.locator('textarea.out')).toHaveValue('오프라인 LZMA 🎁');
});

test('설치 시 검증된 자산만 캐시하고 이전 버전 캐시를 삭제한다', async ({ page, context }) => {
  await page.goto('/404.html');
  await page.evaluate(async ({
    externalUrl, removedFflateUrl, removedPakoUrl, removedYamlUrl, removedJsonPathUrl,
    removedJmesPathUrl, removedZSchemaUrl, removedFflate083Url,
  }) => {
    await caches.open('wtools-shell-v0');
    await caches.open('wtools-external-v0');
    const response = await fetch(externalUrl);
    const oldCache = await caches.open('wtools-external-v2');
    await oldCache.put(externalUrl, response.clone());
    await caches.open('wtools-external-v3');
    const olderCache = await caches.open('wtools-external-v4');
    await olderCache.put(externalUrl, response.clone());
    const previousCache = await caches.open('wtools-external-v5');
    await previousCache.put(externalUrl, response.clone());
    await previousCache.put('https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js',
      new Response('stale marked response', { status: 200 }));
    const latestCache = await caches.open('wtools-external-v6');
    await latestCache.put(externalUrl, response.clone());
    await latestCache.put('https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/highlight.min.js',
      new Response('stale highlight response', { status: 200 }));
    await latestCache.put('https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github-dark-dimmed.min.css',
      new Response('stale highlight theme', { status: 200 }));
    const formatterCache = await caches.open('wtools-external-v7');
    await formatterCache.put(externalUrl, response.clone());
    await formatterCache.put('https://cdn.jsdelivr.net/npm/js-beautify@1.15.1/js/lib/beautify.min.js',
      new Response('stale JavaScript beautifier', { status: 200 }));
    await formatterCache.put('https://cdn.jsdelivr.net/npm/js-beautify@1.15.1/js/lib/beautify-css.min.js',
      new Response('stale CSS beautifier', { status: 200 }));
    await formatterCache.put('https://cdn.jsdelivr.net/npm/js-beautify@1.15.1/js/lib/beautify-html.min.js',
      new Response('stale HTML beautifier', { status: 200 }));
    const sqlFormatterCache = await caches.open('wtools-external-v8');
    await sqlFormatterCache.put(externalUrl, response.clone());
    await sqlFormatterCache.put('https://cdn.jsdelivr.net/npm/sql-formatter@15.3.2/dist/sql-formatter.min.js',
      new Response('stale SQL formatter', { status: 200 }));
    const yamlCache = await caches.open('wtools-external-v9');
    await yamlCache.put(externalUrl, response.clone());
    await yamlCache.put(removedYamlUrl, new Response('stale YAML parser', { status: 200 }));
    const jsonPathCache = await caches.open('wtools-external-v10');
    await jsonPathCache.put(externalUrl, response.clone());
    await jsonPathCache.put(removedJsonPathUrl, new Response('stale JSONPath parser', { status: 200 }));
    const jmesPathCache = await caches.open('wtools-external-v11');
    await jmesPathCache.put(externalUrl, response.clone());
    await jmesPathCache.put(removedJmesPathUrl, new Response('stale JMESPath parser', { status: 200 }));
    const jsonSchemaCache = await caches.open('wtools-external-v12');
    await jsonSchemaCache.put(externalUrl, response.clone());
    await jsonSchemaCache.put(removedZSchemaUrl, new Response('stale JSON Schema validator', { status: 200 }));
    const deflateCache = await caches.open('wtools-external-v13');
    await deflateCache.put(externalUrl, response.clone());
    await deflateCache.put(removedPakoUrl, new Response('stale pako response', { status: 200 }));
    const vulnerableFflateCache = await caches.open('wtools-external-v14');
    await vulnerableFflateCache.put(removedFflateUrl,
      new Response('stale vulnerable fflate response', { status: 200 }));
    const removedFflateCache = await caches.open('wtools-external-v15');
    await removedFflateCache.put(removedFflate083Url,
      new Response('stale removed fflate response', { status: 200 }));
  }, {
    externalUrl: EXTERNAL_URL,
    removedFflateUrl: REMOVED_FFLATE_URL,
    removedPakoUrl: REMOVED_PAKO_URL,
    removedYamlUrl: REMOVED_YAML_URL,
    removedJsonPathUrl: REMOVED_JSONPATH_URL,
    removedJmesPathUrl: REMOVED_JMESPATH_URL,
    removedZSchemaUrl: REMOVED_Z_SCHEMA_URL,
    removedFflate083Url: REMOVED_FFLATE_083_URL,
  });

  await page.goto('/');
  await waitForControl(page);
  await warmRuntimeAssets(page);
  const state = await page.evaluate(async ({
    externalUrl, removedMarkedUrl, removedHighlightUrl, removedHighlightCssUrl,
    removedBeautifyJsUrl, removedBeautifyCssUrl, removedBeautifyHtmlUrl, removedSqlFormatterUrl,
    removedFflateUrl, removedFflate083Url, removedPakoUrl, removedYamlUrl, removedJsonPathUrl, removedJmesPathUrl,
    removedZSchemaUrl,
    deflateEnginePath, zipEnginePath, zipWorkerPath,
    tomlEnginePath, jsonPathEnginePath, jmesPathEnginePath, jsonSchemaEnginePath,
  }) => {
    const keys = await caches.keys();
    const shellName = keys.find((key) => key.startsWith('wtools-shell-'));
    const runtimeName = keys.find((key) => key.startsWith('wtools-runtime-'));
    const runtime = await caches.open(runtimeName);
    const deflateEngine = await runtime.match(deflateEnginePath);
    const zipEngine = await runtime.match(zipEnginePath);
    const zipWorker = await runtime.match(zipWorkerPath);
    const tomlEngine = await runtime.match(tomlEnginePath);
    const jsonPathEngine = await runtime.match(jsonPathEnginePath);
    const jmesPathEngine = await runtime.match(jmesPathEnginePath);
    const jsonSchemaEngine = await runtime.match(jsonSchemaEnginePath);
    const external = await caches.open('wtools-external-v21');
    return {
      keys,
      deflateEngineCached: !!deflateEngine,
      zipEngineCached: !!zipEngine,
      zipWorkerCached: !!zipWorker,
      tomlEngineCached: !!tomlEngine,
      jsonPathEngineCached: !!jsonPathEngine,
      jmesPathEngineCached: !!jmesPathEngine,
      jsonSchemaEngineCached: !!jsonSchemaEngine,
      externalCached: !!await external.match(externalUrl),
      removedMarkedCached: !!await external.match(removedMarkedUrl),
      removedHighlightCached: !!await external.match(removedHighlightUrl),
      removedHighlightCssCached: !!await external.match(removedHighlightCssUrl),
      removedBeautifyJsCached: !!await external.match(removedBeautifyJsUrl),
      removedBeautifyCssCached: !!await external.match(removedBeautifyCssUrl),
      removedBeautifyHtmlCached: !!await external.match(removedBeautifyHtmlUrl),
      removedSqlFormatterCached: !!await external.match(removedSqlFormatterUrl),
      removedFflateCached: !!await external.match(removedFflateUrl),
      removedFflate083Cached: !!await external.match(removedFflate083Url),
      removedPakoCached: !!await external.match(removedPakoUrl),
      removedYamlCached: !!await external.match(removedYamlUrl),
      removedJsonPathCached: !!await external.match(removedJsonPathUrl),
      removedJmesPathCached: !!await external.match(removedJmesPathUrl),
      removedZSchemaCached: !!await external.match(removedZSchemaUrl),
      shellName,
    };
  }, {
    externalUrl: EXTERNAL_URL,
    removedMarkedUrl: REMOVED_MARKED_URL,
    removedHighlightUrl: REMOVED_HIGHLIGHT_URL,
    removedHighlightCssUrl: REMOVED_HIGHLIGHT_CSS_URL,
    removedBeautifyJsUrl: REMOVED_BEAUTIFY_JS_URL,
    removedBeautifyCssUrl: REMOVED_BEAUTIFY_CSS_URL,
    removedBeautifyHtmlUrl: REMOVED_BEAUTIFY_HTML_URL,
    removedSqlFormatterUrl: REMOVED_SQL_FORMATTER_URL,
    removedFflateUrl: REMOVED_FFLATE_URL,
    removedFflate083Url: REMOVED_FFLATE_083_URL,
    removedPakoUrl: REMOVED_PAKO_URL,
    removedYamlUrl: REMOVED_YAML_URL,
    removedJsonPathUrl: REMOVED_JSONPATH_URL,
    removedJmesPathUrl: REMOVED_JMESPATH_URL,
    removedZSchemaUrl: REMOVED_Z_SCHEMA_URL,
    deflateEnginePath: DEFLATE_ENGINE_PATH,
    zipEnginePath: ZIP_ENGINE_PATH,
    zipWorkerPath: ZIP_WORKER_PATH,
    tomlEnginePath: TOML_ENGINE_PATH,
    jsonPathEnginePath: JSONPATH_ENGINE_PATH,
    jmesPathEnginePath: JMESPATH_ENGINE_PATH,
    jsonSchemaEnginePath: JSON_SCHEMA_ENGINE_PATH,
  });
  expect(state.keys).not.toContain('wtools-shell-v0');
  expect(state.keys).not.toContain('wtools-external-v0');
  expect(state.keys).not.toContain('wtools-external-v2');
  expect(state.keys).not.toContain('wtools-external-v3');
  expect(state.keys).not.toContain('wtools-external-v4');
  expect(state.keys).not.toContain('wtools-external-v5');
  expect(state.keys).not.toContain('wtools-external-v6');
  expect(state.keys).not.toContain('wtools-external-v7');
  expect(state.keys).not.toContain('wtools-external-v8');
  expect(state.keys).not.toContain('wtools-external-v9');
  expect(state.keys).not.toContain('wtools-external-v10');
  expect(state.keys).not.toContain('wtools-external-v11');
  expect(state.keys).not.toContain('wtools-external-v12');
  expect(state.keys).not.toContain('wtools-external-v13');
  expect(state.keys).not.toContain('wtools-external-v14');
  expect(state.keys).not.toContain('wtools-external-v15');
  expect(state.shellName).toMatch(/^wtools-shell-[0-9a-f]{12}$/);
  expect(state.deflateEngineCached).toBe(true);
  expect(state.zipEngineCached).toBe(true);
  expect(state.zipWorkerCached).toBe(true);
  expect(state.tomlEngineCached).toBe(true);
  expect(state.jsonPathEngineCached).toBe(true);
  expect(state.jmesPathEngineCached).toBe(true);
  expect(state.jsonSchemaEngineCached).toBe(true);
  expect(state.externalCached).toBe(true);
  expect(state.removedMarkedCached).toBe(false);
  expect(state.removedHighlightCached).toBe(false);
  expect(state.removedHighlightCssCached).toBe(false);
  expect(state.removedBeautifyJsCached).toBe(false);
  expect(state.removedBeautifyCssCached).toBe(false);
  expect(state.removedBeautifyHtmlCached).toBe(false);
  expect(state.removedSqlFormatterCached).toBe(false);
  expect(state.removedFflateCached).toBe(false);
  expect(state.removedFflate083Cached).toBe(false);
  expect(state.removedPakoCached).toBe(false);
  expect(state.removedYamlCached).toBe(false);
  expect(state.removedJsonPathCached).toBe(false);
  expect(state.removedJmesPathCached).toBe(false);
  expect(state.removedZSchemaCached).toBe(false);

  await context.setOffline(true);
  const externalStatus = await page.evaluate((url) => fetch(url).then((response) => response.status), EXTERNAL_URL);
  expect(externalStatus).toBe(200);

  await page.evaluate(() => { location.hash = '#/tool/gzip'; });
  const gzip = page.locator('#content .io').first();
  await gzip.locator('textarea.mono:not(.out)').fill('오프라인 DEFLATE');
  await gzip.getByRole('button', { name: '압축', exact: true }).click();
  await expect(gzip).toHaveAttribute('aria-busy', 'false');
  const packed = (await gzip.locator('textarea.out').inputValue()).split('\n')[0];
  await gzip.getByLabel('입력 형식').selectOption('base64');
  await gzip.getByLabel('출력 형식').selectOption('text');
  await gzip.locator('textarea.mono:not(.out)').fill(packed);
  await gzip.getByRole('button', { name: '해제', exact: true }).click();
  await expect(gzip.locator('textarea.out')).toHaveValue('오프라인 DEFLATE');

  await page.evaluate(() => { location.hash = '#/tool/data-convert'; });
  const content = page.locator('#content');
  await expect(content.locator('.tool-header h1')).toHaveText('JSON ↔ YAML ↔ XML ↔ CSV ↔ TOML ↔ ENV');
  const io = content.locator('.io');
  await io.getByLabel('입력 포맷').selectOption('toml');
  await io.getByLabel('출력 포맷').selectOption('json');
  await io.locator('textarea.mono:not(.out)').fill('name = "offline"');
  await expect(io.locator('textarea.out')).toHaveValue('{\n  "name": "offline"\n}');
  await io.getByLabel('입력 포맷').selectOption('yaml');
  await io.locator('textarea.mono:not(.out)').fill('base: &base\n  enabled: true\nitem:\n  <<: *base\n  name: offline');
  await expect(io.locator('textarea.out')).toHaveValue('{\n  "base": {\n    "enabled": true\n  },\n  "item": {\n    "enabled": true,\n    "name": "offline"\n  }\n}');

  await page.evaluate(() => { location.hash = '#/tool/json-query'; });
  const jsonQuery = page.locator('#content .io');
  const jsonQueryInputs = jsonQuery.locator('textarea.mono:not(.out)');
  await jsonQueryInputs.nth(0).fill('{"items":[{"name":"offline","ok":true},{"name":"skip","ok":false}]}');
  await jsonQueryInputs.nth(1).fill('$.items[?@.ok==true].name');
  await expect(jsonQuery.locator('textarea.out')).toHaveValue('[\n  "offline"\n]');

  await jsonQuery.getByLabel('문법').selectOption('jmespath');
  await jsonQueryInputs.nth(1).fill('items[?ok].name');
  await expect(jsonQuery.locator('textarea.out')).toHaveValue('[\n  "offline"\n]');

  await page.evaluate(() => { location.hash = '#/tool/json-schema'; });
  const jsonSchema = page.locator('#content .io');
  const jsonSchemaInputs = jsonSchema.locator('textarea.mono:not(.out)');
  await jsonSchemaInputs.nth(0).fill('{"name":"offline"}');
  await jsonSchemaInputs.nth(1).fill('{"type":"object","required":["name"],"properties":{"name":{"const":"offline"}}}');
  await jsonSchema.getByRole('button', { name: '검증', exact: true }).click();
  await expect(jsonSchema.locator('textarea.out')).toHaveValue('✔ JSON 데이터가 스키마에 맞습니다.');

  await page.evaluate(() => { location.hash = '#/tool/markdown-html'; });
  const markdown = page.locator('#content .io');
  await markdown.locator('textarea.mono:not(.out)').fill('**오프라인**');
  await markdown.getByRole('button', { name: 'HTML 코드', exact: true }).click();
  await expect(markdown.locator('.out-html')).toContainText('<strong>오프라인</strong>');
  const workerHtml = await page.evaluate(() => new Promise((resolve, reject) => {
    const worker = new Worker('/js/workers/markdown-render.js', { type: 'module' });
    worker.addEventListener('message', ({ data }) => {
      worker.terminate();
      if (data.error) reject(new Error(data.error));
      else resolve(data.html);
    }, { once: true });
    worker.addEventListener('error', reject, { once: true });
    worker.postMessage({ text: '# Worker 오프라인' });
  }));
  expect(workerHtml).toBe('<h1>Worker 오프라인</h1>\n');

  await page.evaluate(() => { location.hash = '#/tool/syntax-highlight'; });
  const syntax = page.locator('#content .io');
  await syntax.getByLabel('언어').selectOption('javascript');
  await syntax.locator('textarea.mono:not(.out)').fill('const offline = true;');
  await expect(syntax.locator('.syntax-highlight code')).toHaveText('const offline = true;');
  await expect(syntax.locator('.syn-keyword')).toHaveText('const');

  await page.evaluate(() => { location.hash = '#/tool/code-format'; });
  const formatter = page.locator('#content .io');
  await formatter.getByLabel('언어').selectOption('js');
  await formatter.locator('textarea.mono:not(.out)').fill('const value={url:"https://example.com/a//b",items:[1,2]};');
  await formatter.getByRole('button', { name: '포맷', exact: true }).click();
  await expect(formatter.locator('textarea.out')).toHaveValue(/url: "https:\/\/example\.com\/a\/\/b"/);
  await formatter.getByLabel('언어').selectOption('sql');
  await formatter.locator('textarea.mono:not(.out)').fill('select id,name from users where active=true');
  await formatter.getByRole('button', { name: '포맷', exact: true }).click();
  await expect(formatter.locator('textarea.out')).toHaveValue('SELECT\n  id,\n  name\nFROM\n  users\nWHERE\n  active = TRUE');
  const workerFormatted = await page.evaluate(() => new Promise((resolve, reject) => {
    const worker = new Worker('/js/workers/code-format.js', { type: 'module' });
    worker.addEventListener('message', ({ data }) => {
      worker.terminate();
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    }, { once: true });
    worker.addEventListener('error', reject, { once: true });
    worker.postMessage({ text: '.a{color:red}', lang: 'css', action: 'fmt', indentSize: 2 });
  }));
  expect(workerFormatted).toBe('.a {\n  color: red\n}');
});

test('오프라인에서 직접 도구 URL 새로고침과 navigation fallback을 복구한다', async ({ page, context }) => {
  await page.goto('/#/tool/base64');
  await waitForControl(page);
  await warmRuntimeAssets(page);
  await expect(page.locator('#content .tool-header h1')).toHaveText('Base64 인코딩/디코딩');

  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('#content .tool-header h1')).toHaveText('Base64 인코딩/디코딩');

  await page.evaluate(() => { location.hash = '#/tool/emoji-picker'; });
  const emoji = page.locator('#content .tool-body');
  await expect(emoji.locator('.note[role="status"]')).toContainText(`${emojiCount.toLocaleString('ko-KR')}개`);
  await emoji.getByPlaceholder('검색 (예: 하트, fire, 웃음)').fill('rocket');
  await expect(emoji.locator('button[title="로켓"]')).toBeVisible();

  await page.goto('/#/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#content .home h1')).toHaveText('W-Tools');

  // 앱 셸에 없는 navigation 요청은 캐시된 index.html로 돌아오고 해시 라우팅을 유지해야 한다.
  await page.goto('/offline-navigation#/tool/data-convert', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#content .tool-header h1')).toHaveText('JSON ↔ YAML ↔ XML ↔ CSV ↔ TOML ↔ ENV');
  await expect(page.locator('#content .io')).toBeVisible();
});

test('대기 중인 새 Worker를 적용하면 페이지를 정확히 한 번 새로고침한다', async ({ page }) => {
  await page.addInitScript(() => {
    const count = Number(sessionStorage.getItem('wtools-update-test-loads') || '0') + 1;
    sessionStorage.setItem('wtools-update-test-loads', String(count));
  });
  await page.goto('/');
  await waitForControl(page);

  // 같은 scope에 쿼리가 다른 스크립트 URL을 등록해 실제 updatefound/waiting 흐름을 만든다.
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.register('/sw.js?update-flow=1', { updateViaCache: 'none' });
    if (registration.waiting) return;
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('새 Worker가 대기 상태가 되지 않았습니다.')), 10_000);
      const watch = (worker) => worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && registration.waiting) {
          clearTimeout(timeout);
          resolve();
        }
      });
      registration.addEventListener('updatefound', () => watch(registration.installing));
      watch(registration.installing);
    });
  });

  const notice = page.locator('#update-notice');
  await expect(notice).toBeVisible();
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'load' }),
    notice.getByRole('button', { name: '새 버전 적용' }).click(),
  ]);
  await expect.poll(() => page.evaluate(() => Number(sessionStorage.getItem('wtools-update-test-loads'))))
    .toBe(2);
  await page.waitForTimeout(1_000);
  expect(await page.evaluate(() => Number(sessionStorage.getItem('wtools-update-test-loads')))).toBe(2);
});

test('변조된 제3자 응답과 캐시를 폐기하고 한국어 오류를 반환한다', async ({ page }) => {
  await page.goto('/');
  await waitForControl(page);
  const result = await page.evaluate(async () => {
    await import('/js/sw-integrity.js');
    const { verifiedCached, fetchVerified, IntegrityError, integrityErrorResponse } = globalThis.WTOOLS_INTEGRITY;
    const integrity = globalThis.WTOOLS_DEPENDENCIES.cdn.tweetnacl.integrity;
    const altered = () => new Response('globalThis.altered = true;', {
      headers: { 'Content-Type': 'application/javascript' },
    });
    let cachedDeleted = false;
    const corruptCache = {
      match: async () => altered(),
      delete: async () => { cachedDeleted = true; },
    };
    const cached = await verifiedCached(corruptCache, 'https://example.com/library.js', integrity);

    let fetchedDeleted = false;
    let putCalled = false;
    const networkCache = {
      put: async () => { putCalled = true; },
      delete: async () => { fetchedDeleted = true; },
    };
    let integrityError = false;
    try {
      await fetchVerified(networkCache, 'https://example.com/library.js', integrity, async () => altered());
    } catch (error) {
      integrityError = error instanceof IntegrityError;
    }
    const response = integrityErrorResponse();
    return {
      status: response.status,
      body: await response.text(),
      errorCode: response.headers.get('X-WTools-Error'),
      cacheControl: response.headers.get('Cache-Control'),
      cached,
      cachedDeleted,
      fetchedDeleted,
      putCalled,
      integrityError,
    };
  });
  expect(result.status).toBe(502);
  expect(result.body).toContain('무결성 검증에 실패했습니다');
  expect(result.errorCode).toBe('WTI001');
  expect(result.cacheControl).toBe('no-store');
  expect(result.cached).toBeNull();
  expect(result.cachedDeleted).toBe(true);
  expect(result.fetchedDeleted).toBe(true);
  expect(result.putCalled).toBe(false);
  expect(result.integrityError).toBe(true);
});

test('제3자 모듈 재시도 URL도 원본 경로의 무결성을 검증한다', async ({ page, context }) => {
  await page.goto('/');
  await waitForControl(page);
  await context.setOffline(true);
  const result = await page.evaluate(async () => {
    const entry = Object.values(globalThis.WTOOLS_DEPENDENCIES.vendored)[0];
    const path = '/' + entry.path;
    const shell = (await caches.keys()).find((key) => key.startsWith('wtools-shell-'));
    const cache = await caches.open(shell.replace('wtools-shell-', 'wtools-runtime-'));
    await cache.put(path, new Response('altered vendor'));
    const response = await fetch(path + '?retry=123');
    return { status: response.status, error: response.headers.get('X-WTools-Error'), cached: !!await cache.match(path) };
  });
  expect(result).toEqual({ status: 502, error: 'WTI001', cached: false });
});

test('3단계 제3자 코덱 캐시를 제거하고 자체 Zstandard·Bzip2·LZ4가 오프라인에서 동작한다', async ({ page, context }) => {
  const removed = ['fzstd-0.1.1.mjs', 'lz4js-0.2.0.mjs', 'seek-bzip-2.0.0.mjs',
    'zstd-compress-0.0.27.mjs', 'zstd-wasm-0.0.27.wasm'].map((name) => '/assets/vendor/' + name);
  await page.goto('/404.html');
  await page.evaluate(async (paths) => {
    const cache = await caches.open('wtools-shell-phase3-obsolete');
    for (const path of paths) await cache.put(path, new Response('obsolete codec'));
  }, removed);
  await page.goto('/'); await waitForControl(page);
  await warmRuntimeAssets(page);
  expect(await page.evaluate(async (paths) => Promise.all(paths.map(async (path) => !!await caches.match(path))), removed))
    .toEqual(removed.map(() => false));
  await context.setOffline(true);
  for (const codec of ['zstd', 'lz4', 'bzip2']) {
    await page.goto(`/#/tool/${codec}`); await page.reload();
    const io = page.locator('#content .io').first();
    let packed = 'QlpoOTFBWSZTWc+dPa0AAA1RgAAQQAAKZ9yAIABQpgAAr/VKGNTGopTTa6VMMsvW0rWhDTbLimEpshx8h+LuSKcKEhnzp7Wg';
    if (codec !== 'bzip2') {
      await io.locator('textarea.mono:not(.out)').fill('오프라인 🎁');
      await io.getByRole('button', { name: '압축', exact: true }).click();
      await expect(io.locator('textarea.out')).toHaveValue(/원본/);
      packed = (await io.locator('textarea.out').inputValue()).split('\n')[0];
    }
    await io.getByLabel('입력 형식').selectOption('base64');
    await io.getByLabel('출력 형식').selectOption('text');
    await io.locator('textarea.mono:not(.out)').fill(packed);
    await io.getByRole('button', { name: '해제', exact: true }).click();
    await expect(io.locator('textarea.out')).toHaveValue(codec === 'bzip2' ? 'hello wtools compression test\n'.repeat(3) : '오프라인 🎁');
  }
});

test('CryptoJS 제거: 최소 shell, 첫 사용 후 해시·파일 Worker 오프라인 실행', async ({ page, context }) => {
  const removedUrl = 'https://cdnjs.cloudflare.com/ajax/libs/crypto-js/4.2.0/crypto-js.min.js';
  const removedPath = '/assets/vendor/crypto-js-4.2.0.min.js';
  await page.goto('/404.html');
  await page.evaluate(async ({ removedUrl, removedPath }) => {
    await (await caches.open('wtools-external-v17')).put(removedUrl, new Response('obsolete crypto'));
    await (await caches.open('wtools-shell-before-crypto')).put(removedPath, new Response('obsolete worker crypto'));
  }, { removedUrl, removedPath });
  await page.goto('/'); await waitForControl(page);
  const state = await page.evaluate(async ({ removedUrl, removedPath }) => ({
    global: typeof globalThis.CryptoJS,
    removed: !!await caches.match(removedUrl) || !!await caches.match(removedPath),
    engine: !!await caches.match('/js/lib/crypto/hash32.js'),
    tool: !!await caches.match('/js/tools/hashing.js'),
    shell: (await (await caches.open((await caches.keys()).find((key) => key.startsWith('wtools-shell-')))).keys()).map((request) => new URL(request.url).pathname),
  }), { removedUrl, removedPath });
  expect(state.global).toBe('undefined'); expect(state.removed).toBe(false);
  expect(state.engine).toBe(false); expect(state.tool).toBe(false);
  expect(state.shell).toContain('/index.html');
  expect(state.shell.some((path) => /\/tools\/|\/workers\/|\/crypto\/|\/vendor\//.test(path))).toBe(false);
  await page.evaluate(() => { location.hash = '#/tool/hash'; });
  await expect(page.locator('#content .kv')).toContainText('MD5');
  await page.locator('#content textarea.mono:not(.out)').fill('abc');
  await expect(page.locator('#content .kv')).toContainText('900150983cd24fb0d6963f7d28e17f72');
  await page.evaluate(() => { location.hash = '#/tool/checksum-file'; });
  await page.getByLabel('파일 선택 (여러 개 가능, 브라우저 밖으로 전송되지 않습니다)').setInputFiles({ name: 'abc.txt', mimeType: 'text/plain', buffer: Buffer.from('abc') });
  await expect(page.locator('#content')).toContainText('900150983cd24fb0d6963f7d28e17f72');
  await context.setOffline(true);
  await page.reload();
  await page.getByLabel('파일 선택 (여러 개 가능, 브라우저 밖으로 전송되지 않습니다)').setInputFiles({ name: 'abc.txt', mimeType: 'text/plain', buffer: Buffer.from('abc') });
  await expect(page.locator('#content')).toContainText('900150983cd24fb0d6963f7d28e17f72');
  await page.goto('/#/tool/hash');
  await page.locator('#content textarea.mono:not(.out)').fill('abc');
  await expect(page.locator('#content .kv')).toContainText('900150983cd24fb0d6963f7d28e17f72');
});

test.describe('캐시하지 않은 도구', () => {
  test.use({ allowConsoleErrors: ['Failed to load resource', 'Failed to fetch dynamically imported module', 'Importing a module script failed'] });
  test('오프라인 오류 안내 후 온라인 재시도로 복구한다', async ({ page, context }) => {
    await page.goto('/'); await waitForControl(page);
    await context.setOffline(true);
    await page.evaluate(() => { location.hash = '#/tool/aes'; });
    await expect(page.locator('#content')).toContainText('불러오지 못했습니다');
    await expect(page.locator('#content').getByRole('button', { name: /다시/ })).toBeVisible();
    await context.setOffline(false);
    await page.locator('#content').getByRole('button', { name: /다시/ }).click();
    await expect(page.locator('#content .tool-header h1')).toHaveText('AES 암호화/복호화');
    await expect(page.locator('#content .io')).toBeVisible();
    await expect.poll(() => page.evaluate(async () => !!await caches.match('/js/tools/cryptotools.js'))).toBe(true);
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#content .io')).toBeVisible();
  });
});

for (const id of ['base64', 'hash', 'aes', 'blowfish']) {
  test(`첫 방문 ${id}: 제어권 이전 모듈과 Worker 의존성을 저장하고 오프라인 새로고침한다`, async ({ page, context }) => {
    // Complete the first tool operation before SW registration, exposing the control race.
    await page.addInitScript(() => {
      const register = navigator.serviceWorker.register.bind(navigator.serviceWorker);
      navigator.serviceWorker.register = (...args) => new Promise((resolve, reject) => {
        globalThis.startTestRegistration = () => register(...args).then(resolve, reject);
      });
    });
    await page.goto(`/#/tool/${id}`);
    const exercise = async () => {
      const io = page.locator('#content .io');
      await expect(io).toBeVisible();
      if (id === 'hash') await expect(page.locator('#content .kv')).toContainText('RIPEMD160');
      if (id === 'aes' || id === 'blowfish') {
        if (id === 'blowfish') await io.getByLabel('레거시 새 암호화 허용').check();
        await io.getByRole('button', { name: '암호화', exact: true }).click();
        await expect(io.locator('textarea.out')).toHaveValue(/^[A-Za-z0-9+/=]+$/);
      }
    };
    await exercise();
    await page.evaluate(() => globalThis.startTestRegistration());
    await waitForControl(page);
    await expect.poll(() => page.evaluate(async (id) => {
      const paths = {
        base64: ['/js/tools/encoding.js', '/js/lib/crypto/worker-client.js'],
        hash: ['/js/tools/hashing.js', '/js/workers/crypto.js', '/js/lib/crypto/hash32.js', '/js/lib/crypto/md2.js', '/js/lib/crypto/keccak.js'],
        aes: ['/js/tools/cryptotools.js', '/js/workers/crypto.js', '/js/lib/crypto/aes-envelope.js'],
        blowfish: ['/js/tools/cryptotools.js', '/js/workers/crypto.js', '/js/lib/crypto/blowfish.js', '/js/lib/crypto/blowfish-constants.js'],
      }[id];
      return (await Promise.all(paths.map(async (path) => !!await caches.match(path)))).every(Boolean);
    }, id)).toBe(true);
    await context.setOffline(true);
    await page.reload();
    await exercise();
  });
}

test('jsrsasign 제거 후 이전 CDN 캐시를 비우고 PKI Worker를 오프라인에서 다시 사용한다', async ({ page, context }) => {
  const oldUrl = 'https://cdn.jsdelivr.net/npm/jsrsasign@11.1.5/lib/jsrsasign-all-min.js';
  const requested = [];
  page.on('request', req => requested.push(req.url()));
  await page.goto('/404.html');
  await page.evaluate(async url => {
    await (await caches.open('wtools-external-v18')).put(url, new Response('obsolete'));
  }, oldUrl);
  await page.goto('/');
  await waitForControl(page);
  const state = await page.evaluate(async url => ({
    registered: 'jsrsasign' in globalThis.WTOOLS_DEPENDENCIES.cdn,
    cached: !!await caches.match(url),
    worker: !!await caches.match('/js/workers/pki.js'),
  }), oldUrl);
  expect(state).toEqual({ registered: false, cached: false, worker: false });
  await page.goto('/#/tool/asn1-parse');
  const input = page.locator('#content textarea.mono:not(.out)');
  const out = page.locator('#content textarea.out');
  await input.fill('020101');
  await expect(out).toHaveValue('INTEGER 01\n');
  await expect.poll(() => page.evaluate(async () => !!await caches.match('/js/lib/pki/dump.js'))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await input.fill('020102');
  await expect(out).toHaveValue('INTEGER 02\n');
  expect(requested).not.toContain(oldUrl);
});

test('bcryptjs 캐시를 폐기하고 최초 오프라인 실패 후 재시도한 bcrypt를 오프라인에서 검증한다', async ({ page, context }) => {
  await page.goto('/404.html');
  await page.evaluate(async url => {
    await (await caches.open('wtools-external-v19')).put(url, new Response('obsolete'));
  }, REMOVED_BCRYPT_URL);
  await page.goto('/');
  await waitForControl(page);
  await page.goto('/#/tool/password-hash');
  const io = page.locator('#content .io');
  await io.getByLabel('알고리즘').selectOption('bcrypt');
  await io.getByLabel('bcrypt Cost').fill('4');
  const state = await page.evaluate(async url => ({
    registered: 'bcrypt' in globalThis.WTOOLS_DEPENDENCIES.cdn,
    stale: !!await caches.match(url),
    worker: !!await caches.match('/js/workers/password-hash.js'),
    engine: !!await caches.match('/js/lib/crypto/bcrypt.js'),
  }), REMOVED_BCRYPT_URL);
  expect(state).toEqual({ registered: false, stale: false, worker: false, engine: false });

  const output = io.locator('textarea.out');
  await context.setOffline(true);
  await io.getByRole('button', { name: '해시 생성' }).click();
  await expect(output).toHaveValue(/^⚠ 암호 Worker를 불러오지 못했습니다/);
  await context.setOffline(false);
  await io.getByRole('button', { name: '다시 시도' }).click();
  await expect(output).toHaveValue(/^\$2a\$04\$/);
  const hash = await output.inputValue();
  await context.setOffline(true);
  await page.reload();
  await io.getByLabel('알고리즘').selectOption('bcrypt');
  await io.getByLabel('검증할 해시').fill(hash);
  await io.getByRole('button', { name: '검증', exact: true }).click();
  await expect(output).toHaveValue('✔ 비밀번호가 일치합니다.');
  expect(await page.evaluate(() => caches.match('/js/lib/crypto/pbkdf2.js').then(Boolean))).toBe(false);

  // The Worker is cached, but this algorithm has not been used yet.
  await io.getByLabel('알고리즘').selectOption('pbkdf2');
  await io.getByLabel('PBKDF2 반복 횟수').fill('10000');
  await io.getByRole('button', { name: '해시 생성' }).click();
  await expect(output).toHaveValue(/^⚠ 암호 구현을 불러오지 못했습니다/);
  await context.setOffline(false);
  await io.getByRole('button', { name: '다시 시도' }).click();
  await expect(output).toHaveValue(/^\$pbkdf2-sha256\$10000\$/);
  const pbkdf2 = await output.inputValue();
  await context.setOffline(true);
  await page.reload();
  await io.getByLabel('알고리즘').selectOption('pbkdf2');
  await io.getByLabel('검증할 해시').fill(pbkdf2);
  await io.getByRole('button', { name: '검증', exact: true }).click();
  await expect(output).toHaveValue('✔ 비밀번호가 일치합니다.');
});

test('hash-wasm 캐시를 폐기하고 BLAKE·xxHash와 Argon2를 각각 재시도한 뒤 오프라인에서 실행한다', async ({ page, context }) => {
  const external = [];
  page.on('request', req => { if (new URL(req.url()).hostname === 'cdn.jsdelivr.net') external.push(req.url()); });
  await page.goto('/404.html');
  await page.evaluate(async url => {
    await (await caches.open('wtools-external-v20')).put(url, new Response('obsolete'));
  }, REMOVED_HASH_URL);
  await page.goto('/');
  await waitForControl(page);
  expect(await page.evaluate(async url => ({
    registered: 'hashWasm' in globalThis.WTOOLS_DEPENDENCIES.cdn,
    stale: !!await caches.match(url), oldCache: await caches.has('wtools-external-v20'),
    loaded: !!await caches.match('/js/lib/crypto/blake2.js'),
  }), REMOVED_HASH_URL)).toEqual({ registered: false, stale: false, oldCache: false, loaded: false });

  // Cache the category UI without touching the new Worker.
  await page.goto('/#/tool/hash-analyze');
  await expect(page.locator('#content .io')).toBeVisible();
  const io = page.locator('#content .io');
  await context.setOffline(true);
  await page.goto('/#/tool/hash-modern');
  await expect(io.locator('.out-html .error')).toContainText('암호 Worker를 불러오지 못했습니다');
  await context.setOffline(false);
  await io.getByRole('button', { name: '다시 시도' }).click();
  await expect(io.locator('.out-html')).toContainText('531df2844447dd5077db03842cd75395');
  await context.setOffline(true);
  await page.reload();
  await expect(io.locator('.out-html')).toContainText('288a86a79f20a3d6dccdca7713beaed178798296bdfa7913fa2a62d9727bf8f8');

  await context.setOffline(false);
  await page.goto('/#/tool/password-hash');
  const generate = io.getByRole('button', { name: '해시 생성' });
  const output = io.locator('textarea.out');
  await io.getByLabel('알고리즘').selectOption('bcrypt');
  await io.getByLabel('bcrypt Cost').fill('4');
  await generate.click();
  await expect(output).toHaveValue(/^\$2a\$04\$/);
  expect(await page.evaluate(() => caches.match('/js/lib/crypto/argon2.js').then(Boolean))).toBe(false);
  await context.setOffline(true);
  await io.getByLabel('알고리즘').selectOption('argon2id');
  await io.getByLabel('Argon2 메모리(MiB)').fill('1');
  await generate.click();
  await expect(output).toHaveValue(/^⚠ 암호 구현을 불러오지 못했습니다/);
  await context.setOffline(false);
  await io.getByRole('button', { name: '다시 시도' }).click();
  await expect(output).toHaveValue(/^\$argon2id\$v=19\$m=1024,t=3,p=1\$/);
  const hash = await output.inputValue();
  await context.setOffline(true);
  await page.reload();
  await io.getByLabel('검증할 해시').fill(hash);
  await io.getByRole('button', { name: '검증', exact: true }).click();
  await expect(output).toHaveValue('✔ 비밀번호가 일치합니다.');
  expect(external).toEqual([]);
});
