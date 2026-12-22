# First-party bcrypt for the password hash tool

The `password-hash` tool no longer loads bcryptjs 2.4.3. The release includes
[the bcrypt module](bcrypt.js) and the existing [Blowfish implementation](blowfish.js).
The cipher and bcrypt share the 16-round transform, key expansion and
[generated initial state](../../../scripts/generate_blowfish_constants.py).
Each instance copies the constants and owns its mutable tables.

## Format and compatibility

The algorithm follows the [Provos and Mazières description](https://www.usenix.org/legacy/events/usenix99/provos/provos_html/node5.html)
and the [OpenBSD format](https://man.openbsd.org/crypt.3#Blowfish_crypt).

- `hashBcrypt(password, cost, options)` receives bytes. Browser generation uses
  16 random salt bytes from `crypto.getRandomValues`. Fixed salts are for tests.
  New records retain the previous `$2a$` prefix, a two-digit cost, 22 salt
  characters and 31 checksum characters. Cost defaults to 12 in the UI.
  The accepted generation range is 4 through 15. Fractional costs now
  produce a Korean error instead of being silently rounded down.
- `verifyBcrypt(password, encoded, options)` accepts `$2a$`, `$2b$` and `$2y$`
  records. Verification reads the cost from the record. Costs 16 through
  31 require an explicit checkbox because verification work doubles with
  each increment. Changing the password, hash or algorithm clears consent.
  Wrong passwords return false. Invalid versions, lengths, costs, alphabet
  characters and unused trailing bits are rejected before expansion.
- The UI rejects empty passwords. The byte API supports the empty standard
  test case. A NUL byte is appended only when the input is shorter than 72
  bytes. Embedded zero bytes are preserved. The UI encodes up to 73 UTF-16
  code units so a surrogate pair at the boundary is complete before truncating
  the UTF-8 bytes. Only the first 72 bytes affect bcrypt, even if the limit
  splits an encoded character. The user sees a warning for longer input.
- The shared comparison helper scans all 23 checksum bytes. JavaScript
  runtimes offer no guarantee of constant execution time. This review
  is not an independent security audit.

## Execution and caching

[The client](worker-client.js) starts a [module Worker](../../workers/password-hash.js)
for each bcrypt or PBKDF2 request. The Worker imports only the selected engine.
The existing [WebCrypto PBKDF2](pbkdf2.js) format remains `$pbkdf2-sha256$`
with unpadded Base64url for the salt and result. It now uses the shared
64 KiB key bound. [Argon2](modern.md) now shares the password Worker.

The caller retains its buffers. Structured cloning gives the Worker its own
key bytes. The UI and Worker clear temporary key buffers after use. bcrypt
also clears its expanded tables and intermediate bytes. Strings and runtime
copies cannot be reliably erased. Progress messages carry only an integer
percentage and are spaced at least 100 ms apart. Cancellation and route exit
terminate the Worker. Retrying creates a new Worker with a fresh module map.

The service worker retires external cache v19. It migrates only responses
that still match a registered URL and integrity pin. Each password engine
works offline after a successful online use of that algorithm. First use
without connectivity displays a Korean message and a retry button.

## Verification

- Before cutover, the UI tests ran against the SRI-pinned bcryptjs 2.4.3
  script. A local comparison used 88 synthetic fixtures from that script
  covering the three prefixes, UTF-8 boundaries, short inputs, embedded NULs
  and nonzero salts. Go `golang.org/x/crypto/bcrypt` v0.35.0 and the new
  implementation verified all 88. Go also verified 89 newly generated
  results including cost 15. The new implementation verified a Go cost 16
  fixture after opt-in. Node verified the PBKDF2 output for ASCII, Unicode
  and a 64 KiB input.
- [Engine tests](../../../tests/crypto-engine.spec.js) include Go's public
  [TestBcryptingIsCorrect](https://github.com/golang/crypto/blob/v0.35.0/bcrypt/bcrypt_test.go)
  vector, fixed-salt compatibility cases, malformed records, published Blowfish
  vectors, progress, cancellation and route cleanup. [Tool tests](../../../tests/tools/cryptotools.spec.js)
  cover default settings, salt freshness, warnings and verification.
- [Service worker tests](../../../tests/service-worker.spec.js) cover cache
  migration, first-load failure, retry and offline use of both engines.
  [Minimum browser checks](../../../tests/minimum-browser.spec.js) exercise
  the Worker and caller buffer ownership.

On 2026-12-22 the full Chromium suite passed all 1,009 cases. Firefox and
WebKit each passed 104 cases and skipped the existing AES Worker interception
test. The first WebKit run reported `WebKitBlobResource error 1` in the image
conversion test. The full WebKit rerun passed without code changes. A separate
run of password and crypto cases passed all 50 across Firefox and WebKit.
The static compatibility check passed. Scheduled CI covers older engines.

## Size measurements

Raw bytes compared with `b8b68ca`. The ZIP uses the same `v0.0.0-review`
version for both builds. There are no new packages, WASM or data files.

| Asset | Before | After |
|---|---:|---:|
| bcryptjs CDN script | 21,634 | 0 |
| `js/lib/crypto/bcrypt.js` | 0 | 3,192 |
| `js/lib/crypto/pbkdf2.js` | 0 | 1,458 |
| `js/workers/password-hash.js` | 0 | 1,710 |
| `js/lib/crypto/blowfish.js` | 1,944 | 2,753 |
| `js/lib/crypto/blowfish-constants.js` | 12,905 | 12,905 |
| `js/lib/crypto/worker-client.js` | 2,815 | 3,001 |
| `js/tools/cryptotools.js` | 50,929 | 50,737 |
| `js/core.js` | 44,384 | 44,554 |
| `js/dependencies.js` | 2,863 | 2,505 |
| Initial local JavaScript | 129,153 | 128,965 |
| Static ZIP | 1,181,976 | 1,186,020 |

Each case opened the tool directly in a fresh Chromium context with service
worker registration disabled. These are uncompressed JavaScript source bytes
per unique requested URL, including the page, Worker and any pinned CDN script.
The PBKDF2 path now includes its own cancellable Worker and lazy adapter.

| First completed action | Before | After |
|---|---:|---:|
| bcrypt generation, cost 12 | 209,894 | 208,626 |
| bcrypt verification, cost 10 | 209,894 | 208,626 |
| PBKDF2 generation | 188,260 | 191,234 |
| Argon2id generation | 471,956 | 471,762 |

For rollback, revert the UI, modules, Worker, registry and cache changes
together and regenerate the cache revision. No stored hash migration is needed.
