# W-Tools Development and Release Guide

W-Tools runs directly from this repository using browser APIs and local ES modules.
Use the [tool inventory](FEATURES.md) for supported formats, the [maintenance checklist](DEPENDENCY_UPDATE.md)
for standards and test dependencies, and the [hosting guide](STATIC_HOSTING.md) for deployment.

## Run locally

Serve the repository root with `python3 -m http.server 8000 --bind 127.0.0.1`.
Open [the home page](http://localhost:8000/) and reload a
[direct tool link](http://localhost:8000/#/tool/base64). The site needs no package installation.
Use Node.js 22 for repository scripts and browser tests.

## Add or change a tool

1. Register the tool with `tool({...})` in the matching `js/tools/*.js` module. Use a unique lowercase
   kebab-case ID, an exact category from `js/core.js`, and a short Korean name. For a new module, add
   its basename to `scripts/generate_tool_manifest.mjs` and its path to `RUNTIME_ASSETS` in `sw.js`.
2. Describe the action and result in one Korean sentence in `desc`. Put search aliases in `keywords`.
   Give examples near the input. Keep limits, compatibility warnings and external transfer details
   next to the relevant action. Declare any external lookup in `externalRequest`.
3. Use `makeIO` for ordinary text inputs. Its `process` receives a string for one input or an object
   keyed by input ID for multiple inputs. Set `autorun: false` for expensive tasks and use
   `cancelable: true` to receive an `AbortSignal` as the fourth argument. Use `h` for custom controls.
   Keep state inside `render` and release resources when the user leaves the tool.
4. In [FEATURES.md](FEATURES.md), list each tool once as
   `[name](https://wtools.movingwoo.com/#/tool/id)` with its exact name, ID and supported scope.
   Update [README.md](README.md) when the public overview or setup changes.
5. Add a case to `tests/tools/<module>.spec.js`. Use `toolCases` for inputs and expected outputs,
   or `openTool` in a custom test for uploads, downloads and multi-step work.
6. Regenerate metadata and the cache revision in that order. Run the static checks and browser tests
   described in [verification](#5-verification-requirements).

```sh
node scripts/generate_tool_manifest.mjs
python3 scripts/update_cache_version.py
node scripts/generate_tool_manifest.mjs --check
python3 scripts/validate_static.py
```

## 1. Core principles

- Preserve the current architecture: pure static hosting, vanilla JavaScript ES modules, and no build step.
- Write technical and developer-only documentation in English. Keep the README, TODO, and documents intended
  for end users in Korean. Korean may appear in technical code examples only when it demonstrates required
  user-facing copy.
- Use browser APIs and first-party modules for all runtime code. Keep Playwright and axe-core in
  `tests/` and follow [the test dependency checklist](DEPENDENCY_UPDATE.md) for updates.
- Prefer standard Web APIs. When Chrome/Edge 110, Firefox 115, or Safari 16.4 lacks a required API,
  document the reduced scope or provide a first-party fallback.
- Preserve documented inputs, outputs, file formats and interoperability. Review a reduction in
  support as a separate product change. Keep changes small enough to verify independently.

## 2. Code placement and dependency direction

Use the following boundaries for new first-party implementations:

```text
js/tools/*.js             Tool registration, input validation, options, DOM, and Korean error messages
js/lib/common/            DOM-independent byte, stream, and math primitives
js/lib/<domain>/          Pure parser, format, media, archive, crypto, and PKI implementations
js/workers/               Worker entry points plus message and cancellation adapters
assets/data/              First-party static tables, fonts, and search data
tests/tools/*.spec.js     Tool contracts and browser integration regressions
tests/fixtures.js         Binary, key, and certificate material generated at test time
```

The allowed dependency direction is `tools → lib` and `workers → lib`. Code under `lib` must not import
tool modules, DOM UI, the router, or all of `core.js`. Move generally useful pure byte helpers to
`js/lib/common/` over time and re-export them from `core.js` where the UI layer still needs them.

### Tool modules

- Keep `js/tools/*.js` focused on registration, UI adapters, and short input conversions.
- A simple implementation used by only one tool may remain in its tool module when it is no larger than
  roughly 8 KiB. Move larger, shared, standard-sensitive, or independently tested implementations to
  `js/lib/`.
- When a first-party module exceeds 16 KiB or is needed only after a specific user action, load it with
  `import()` immediately before that action instead of using a static import. Cache the Promise at module
  scope to prevent duplicate requests, but clear the cache after a load failure so the user can retry.
- Do not create barrel modules that re-export every engine and cause one tool route to load unrelated code.

### First-party implementation modules

- Prefer deterministic functions that accept and return `Uint8Array`, strings, or plain objects.
- Do not access the DOM, `localStorage`, routing, user notifications, or arbitrary network resources.
- Use named exports and do not add symbols to global objects. Avoid hidden singleton state and circular
  imports.
- Design APIs so callers can validate parser input length, depth, and item counts; decompression output size
  and ratio; and cryptographic key and parameter limits before expensive work begins.
- Preserve the cause and location in internal errors. The tool adapter must turn them into clear Korean
  messages for users and must not treat unknown errors as success or empty output.

### Workers

- Default to a Worker for operations that may take about 50 ms or longer or scan inputs of 1 MiB or more.
- New code must use a separate module entry point such as `new Worker(new URL(...), { type: 'module' })`
  instead of duplicating the entire Worker implementation in a source string.
- Define contracts for `AbortSignal` cancellation, Worker termination, transferable `ArrayBuffer` ownership,
  progress, and errors.
- The UI thread and Worker must import the same algorithm implementation instead of keeping copies.

## 3. Size and loading budgets

Measure file sizes as UTF-8 source bytes in the repository, not as bundled output because the site has no
build step.

| Target | Budget |
|---|---:|
| Total initial local JavaScript | At most 140 KiB, the existing CI limit |
| One `js/tools/*.js` file | At most 80 KiB |
| One `js/lib/**/*.js` or `js/workers/**/*.js` file | Target 64 KiB, hard limit 128 KiB |
| One new WASM or data asset | Review splitting, alternatives, and transfer size above 256 KiB |

- Do not add first-party algorithms to initial-load files. Keep only small, stable UI or byte contracts used
  by at least three tools in `core.js`.
- When changing an existing tool module near 80 KiB, extract the relevant implementation to `js/lib/`
  before adding functionality.
- Every replacement PR must show before-and-after raw sizes for removed CDN or local third-party assets and
  new JS, WASM, or data; the static release ZIP size; and bytes fetched on the first execution of the tool.
- Readable source may be larger than minified third-party code, but it must not increase the initial load or
  make unrelated tools download more code.

The service worker uses two cache tiers. Preserve this separation when adding engines:

1. `shell`: precache only the home page, router, theme, CSS, icons, and tool metadata at installation time.
2. `runtime`: cache tool UI, first-party engines, Workers, and large data after the first successful use.

The core application remains available offline immediately after installation. Tool modules and engines
become available offline after their first successful online use. `RUNTIME_ASSETS` is also the release
inventory: include it in archive construction and in the content-derived cache revision. If an uncached engine is requested while
offline, show a data-free Korean explanation and a retry action. Update the README offline contract and
service-worker regression tests when this architecture changes.

### Runtime validation

Use relative literal paths for module imports and re-exports. Create Workers with a local
`new URL('../workers/example.js', import.meta.url)` or a constant initialized that way.
The router reads its module paths from the generated manifest. To add a file, include its
single-quoted relative path in the correct `sw.js` list and run `python3 scripts/update_cache_version.py`.

`scripts/validate_static.py` and the ZIP builder share the inventory and source checks. They follow imports,
Worker URLs and tool mappings from the entry points and reject unreachable scripts, external loaders,
vendor paths and common bundle markers. Review the provenance of new source during code review. Static
checks cannot establish authorship of arbitrary source pasted into an existing module.

Keep data in the reviewed asset paths in `scripts/runtime_assets.py`. Standard tables, the Brotli
dictionary, FIGlet text fonts and the EFF word list are data. DNS and certificate lookups use
`connect-src` for explicit user actions. Neither use requires an external script origin.

## 4. Maintain first-party implementations

1. Record supported options, formats, errors and limits in tests before changing the implementation.
2. Keep the engine independent of the UI under `js/lib/`. Use published vectors and compare with an
   independent implementation. A round trip can hide the same bug in a reader and writer.
3. Load the engine at the relevant action. Test cancellation, progress, offline use and retry on failure.
   Keep external reference implementations confined to tests. Never fall back to a CDN in production.
4. When removing an engine, remove its imports, Worker entry points, cached paths and unused CSP origins
   together. Review the size budgets and refresh the cache revision.
5. Update `FEATURES.md`, the tool guidance and the Unreleased section of `CHANGELOG.md` for behavior changes.

## 5. Verification requirements

### Run browser tests

Use Node.js 22 and Python 3. The [archive test notes](DEPENDENCY_UPDATE.md#first-party-zstandard-bzip2-and-lz4)
list the native libraries used for independent comparisons. Run from the repository root.

```sh
cd tests
npm ci
npx playwright install chromium firefox webkit
npm test -- --project=chromium tools/encoding.spec.js
npm test
npm run test:tools -- --workers=3
```

| Command in `tests/` | Coverage |
|---|---|
| `npm test -- --project=chromium` | Complete suite, including app shell, offline use, accessibility and every tool |
| `npm test` | Chromium suite plus Firefox and WebKit smoke, formatting, crypto, rendering and media tests |
| `npm run test:tools` | All per-tool specs on all three engines, with a separate coverage check for each |
| `npm run test:tools -- --project=firefox` | Per-tool audit on a single engine |

The audit counts a tool when a passing case in `tests/tools/` opened it through `openTool`.
The reporter fails on missing IDs from the manifest. Rendering alone and skipped tests do not count.
Use ordinary `npm test` for a filtered run. For a focused check outside the smoke suite, run
`npx playwright test --config=playwright.tools.config.js --reporter=list --project=webkit tools/encoding.spec.js`.

Stub external requests, generate file and key material at test time, and keep the console error guard
enabled. The emoji copy test uses a clipboard stub outside Chromium.

For imports inside a module Worker, use `moduleTest` from `tests/module-failure-fixture.js`.
Each case gets a local HTTP server that forwards requests to the test site. Add the module pathname
to `blockedImports` to return HTTP 503, check the Korean error, remove the path and retry the operation.
This works even when the browser does not expose Worker imports to Playwright routing.

### Check compatibility and standards

Run `node scripts/check_browser_compat.mjs` for syntax and API checks. The
[compatibility workflow](.github/workflows/compatibility.yml) runs the closest available older engines.
The [validation workflow](.github/workflows/validate.yml) lists the static, unit and reference checks.
Run these from the repository root to verify the supported cases in the pinned upstream suites.

```sh
python3 scripts/check_jsonpath_specs.py --run-pinned
python3 scripts/check_jmespath_specs.py --run-pinned
python3 scripts/check_json_schema_specs.py --run-pinned
```

### Review behavior changes

- Published standard vectors and the project's existing browser contract tests
- For version-sensitive syntax tokenizers and formatters, keep the supported language baseline, official source, and
  review date in `scripts/syntax-language-lock.json`; update rules only after representative current,
  malformed, and adversarial corpora pass, never directly from an automated release notification
- Cross-checks against an available independent oracle such as a Node.js or Python standard library,
  OpenSSL, or an unrelated implementation
- Empty input, maximum boundaries, truncated input, invalid lengths, checksums, and tags, excessive nesting,
  and memory-exhaustion attempts
- Cancellation of large Worker tasks, route-exit cleanup, `ArrayBuffer` ownership, and object URL revocation
- The full Chromium suite, relevant Firefox and WebKit smoke tests, and static or scheduled minimum-browser
  compatibility checks
- Home-page initial loading, direct tool URL reloads, first-load failure, and offline operation after caching

Cryptography and PKI replacements also require checks for known attacks and misuse, key-format
interoperability, secure randomness, constant-time comparison, parameter limits, and accidental exposure of
sensitive values in errors, logs, or URLs. Compression and archive replacements also require compression-bomb,
path-traversal, CRC or checksum, and bidirectional interoperability tests with independently generated files.

## 6. Stable release checklist

1. Confirm that the candidate has no out-of-scope behavior changes or incomplete feature flags.
2. Record user-visible changes, security notes, and tests in the Unreleased section of `CHANGELOG.md`.
3. Run `node scripts/generate_tool_manifest.mjs` when tool metadata changed.
4. Run `python3 scripts/update_cache_version.py`, then pass `python3 scripts/validate_static.py`.
5. Pass the full Chromium suite and Firefox/WebKit smoke tests, plus risk-specific gates.
6. Move Unreleased entries to a versioned and dated section, and ensure the `vX.Y.Z` tag points to the
   tested `main` commit.
7. Verify that GitHub Release produced the static ZIP and SHA-256 file, and verify the Pages home page,
   direct tool URL, service-worker update, and offline recovery.

Do not overwrite a tag or release artifact when a post-release problem appears. Revert the causal change or
apply a forward fix on `main`, then publish a new PATCH version. For data-format or cryptographic compatibility
issues, identify the affected input and version in the changelog.
