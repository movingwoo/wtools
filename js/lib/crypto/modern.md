# First-party BLAKE, xxHash and Argon2

The `hash-modern` and `password-hash` tools no longer load hash-wasm 4.12.0.
No package, WebAssembly binary or data file replaces it. Each action runs in
a module Worker with local code. Existing Argon2 records need no migration.

## Hash output

[The row builder](modern.js) accepts up to 16 MiB of decoded input, including
zero bytes. The UI handles UTF-8, Hex and Base64 and preserves the eight row
labels, their order, leading zeros and optional upper-case output. An empty
key selects unkeyed mode. Invalid key sizes produce a Korean message in each
affected row. The other rows still run.

- [BLAKE2](blake2.js) follows [RFC 7693](https://www.rfc-editor.org/rfc/rfc7693).
  BLAKE2b has 32- and 64-byte outputs, each parameterized separately. BLAKE2s
  has a 32-byte output. The respective key limits are 64 and 32 UTF-8 bytes.
  Keyed mode counts one padded block even for an empty message.
- [BLAKE3](blake3.js) uses the [BLAKE3 specification](https://github.com/BLAKE3-team/BLAKE3-specs)
  and the 32-bit round function shared with BLAKE2s. It splits a tree into
  a complete left subtree and a remaining right subtree. The first root
  output block supplies both 32- and 64-byte results. Keyed mode takes
  exactly 32 bytes. The tool does not offer key derivation or longer output.
- [XXH64](../archive/xxhash64.js) is the existing Zstandard checksum engine.
  The tool shows all 64 bits. RFC 8878 frames store the low 32 bits in
  little-endian order. [XXH3](xxh3.js) uses the [xxHash specification](https://github.com/Cyan4973/xxHash/blob/dev/doc/xxhash_spec.md),
  including its default secret. The 64- and 128-bit variants share the
  accumulator for inputs over 240 bytes. The high half of the 128-bit result
  is printed first. All three use seed zero and are skipped with a key.

## Argon2

[The Argon2 module](argon2.js) follows [RFC 9106](https://www.rfc-editor.org/rfc/rfc9106).
It implements Argon2d, Argon2i and Argon2id version 19. The tool defaults to
Argon2id, 64 MiB, three passes and one lane. Generation uses 16 fresh salt
bytes from `crypto.getRandomValues` and a 32-byte tag.

- Generation accepts 1–1024 MiB, 1–20 passes and 1–16 lanes. Fractional
  settings now produce an error. Verification reads the type and parameters
  from `$argon2id$v=19$m=65536,t=3,p=1$<salt>$<tag>` or the corresponding
  `argon2i` or `argon2d` record. Memory in the record is in KiB. A record
  can use as little as 8 KiB per lane. The upper limits also apply on verify.
- Before allocating the matrix, the parser checks the record size, version,
  field order, canonical decimal fields, unpadded standard Base64, salt of at
  least eight bytes and tag of at least four bytes. Password, salt and tag
  each have a 64 KiB limit. The UI rejects empty passwords. An unsupported
  record raises an error. A valid record with a wrong password returns false.
- The initial BLAKE2b digest includes the requested memory cost. The matrix
  size rounds down to a multiple of four times the lane count. One Worker
  processes every lane of a slice before starting the next slice. Lane
  count affects the output without creating additional threads.
- The byte API supports a secret and associated data for RFC test vectors.
  PHC verification uses neither. The shared comparison helper scans the
  complete tag. JavaScript cannot guarantee constant execution time. The
  compatibility tests are not an independent security audit.

## Workers and offline use

[The client](worker-client.js) uses structured cloning. Input buffers stay
with the caller. The [modern hash Worker](../../workers/modern-hash.js) reports
completed rows. The [password Worker](../../workers/password-hash.js) imports
only the requested algorithm and throttles progress to at most one message
per 100 ms. Cancellation and navigation terminate the Worker. On normal exit
the UI and Worker clear temporary byte buffers, including the Argon2 matrix.
Termination discards the Worker without guaranteeing execution of `finally`.
Strings, runtime copies and immediate reclamation remain browser-managed.

External cache v21 drops the old asset and retains the pinned TweetNaCl.js
script. The initial shell contains no new engines. First use caches each
Worker and its dependencies at runtime. A first offline attempt with missing
assets shows a Korean error and a retry button. Retrying creates a new Worker.
The page no longer allows `wasm-unsafe-eval`.

## Verification

- Before cutover, 19 Chromium cases passed with the previous SRI-pinned
  script. [Tool cases](../../../tests/tools/hashing.spec.js) cover input
  formats, casing and per-row key limits. [Password cases](../../../tests/tools/cryptotools.spec.js)
  cover three variants, verification and invalid parameters.
- [Engine tests](../../../tests/crypto-engine.spec.js) use RFC 7693 appendices
  A and B, [published BLAKE3 vectors](https://github.com/BLAKE3-team/BLAKE3/blob/master/test_vectors/test_vectors.json),
  RFC 9106 section 5, independently generated xxHash and PHC values, and
  actual Zstandard frame checksums. The 1 GiB allocation boundary is checked
  with an injected allocation failure. Smaller allocations exercise the
  computation. A 16 MiB Worker request exercises cancellation and retry.
- For the local differential check, Python `hashlib`, `blake3` 1.0.10 and
  `xxhash` 4.1.0 provided expected results for 352 input/key combinations.
  All 2,816 rows agreed, including unsupported keyed rows. All 2,606 applicable
  comparisons with the previous library agreed. Lengths included 0–258,
  stripe, block and tree boundaries, and 16 MiB. Byte views had nonzero offsets.
- Both engines verified 45 independent records from `argon2-cffi` 25.1.0.
  That implementation also verified 22 new records, including the default
  settings. Tests covered embedded NULs, Unicode, 1–16 lanes, non-aligned
  memory costs, variable tag lengths and a 64 KiB password.
- [Service worker tests](../../../tests/service-worker.spec.js) exercise cache
  migration, offline failure, retry and offline reload. The extracted release
  passed SHA-256 and 133 HTTP path checks, eight searches and 360 px light
  and dark UI checks. No test password or generated record appeared in
  requests, logs, local storage or session storage.

On 2026-12-22 the static checks and 109 Python tests passed. The first
Chromium run passed 1,034 cases and timed out in the JSON tree test after
a local connection reset. All 1,035 passed on the full rerun with two
Playwright workers and a larger local HTTP backlog. Firefox and WebKit
each passed 110 cases and skipped the existing AES Worker interception
test. A separate run covered 84 additional cases across those two engines.
The minimum-browser static check passed. Historical engines remain covered
by scheduled CI.

## Size measurements

Raw bytes against `e119551`. Both ZIPs use `v0.0.0-review`.

| Asset | Before | After |
|---|---:|---:|
| hash-wasm CDN script | 283,696 | 0 |
| `js/lib/crypto/argon2.js` | 0 | 8,801 |
| `js/lib/crypto/blake2.js` | 0 | 5,443 |
| `js/lib/crypto/blake3.js` | 0 | 2,739 |
| `js/lib/crypto/modern.js` | 0 | 1,665 |
| `js/lib/crypto/xxh3.js` | 0 | 5,491 |
| `js/lib/archive/xxhash64.js` | 3,928 | 3,928 |
| `js/workers/modern-hash.js` | 0 | 586 |
| `js/workers/password-hash.js` | 1,710 | 1,947 |
| `js/lib/crypto/worker-client.js` | 3,001 | 3,063 |
| `js/tools/cryptotools.js` | 50,737 | 49,643 |
| `js/tools/hashing.js` | 26,704 | 25,769 |
| `js/core.js` | 44,554 | 44,449 |
| `js/dependencies.js` | 2,505 | 2,111 |
| `js/tool-manifest.js` | 55,219 | 55,225 |
| `index.html` | 5,234 | 5,001 |
| `sw.js` | 10,820 | 11,006 |
| Initial local JavaScript | 128,965 | 128,472 |
| Static ZIP | 1,186,020 | 1,196,429 |

Each action opened the tool directly in a fresh Chromium context with
service worker registration disabled. The previous CDN script came from
the verified test cache. The totals count each requested JavaScript source
once, including Worker modules. They exclude compression and HTTP headers.

| First completed action | Before | After |
|---|---:|---:|
| BLAKE and xxHash, default input | 447,729 | 182,519 |
| Argon2id generation, defaults | 471,762 | 202,732 |
| Argon2id verification | 471,762 | 202,732 |
| bcrypt generation | 208,626 | 207,338 |
| PBKDF2 generation | 191,234 | 189,946 |
| MD/SHA generation | 185,515 | 184,149 |

For rollback, revert the engines, adapters, registry, manifest, CSP and
cache inventory together. Regenerate the service worker revision.
