# Test dependencies and standards review

The site uses browser APIs and first-party code. Test dependencies, reference data and
standards snapshots have separate update procedures.

| Task | Where to start |
|---|---|
| Upgrade Playwright or axe-core | [Test packages](#test-packages) |
| Check standards, data or upstream changes | [Manual review](#manual-review) |
| Recheck a format or implementation | [Compression](#compression), [cryptography and PKI](#cryptography-and-pki) |
| Run browser and interoperability checks | [Development guide](DEVELOPMENT_GUIDE.md#5-verification-requirements) |
| Review earlier decisions | [Review history](#review-history) |

## Test packages

Update the following items together.

- Update the pinned version, license, review date, npm URL and SHA-512 in
  `tests/dependencies.json` and synchronize `tests/package.json` and its lock file.
  Static validation checks both packages against the lock. The test registry is excluded from
  the site, the service worker and the static ZIP.
- For Playwright, update `tests/package*.json`, the digest-pinned official container, and the
  `validate_static.py` allowlist together.
- In `tests/`, run `npm ci`, `npm audit --audit-level=high` and `npm test` with all three browser engines installed.
- Confirm that the relevant published standard vectors and minimum-browser baseline remain valid.
- From the repository root, run `python3 scripts/audit_dependencies.py --fail-on-vulnerability`
  to compare each test pin with npm latest, OSV and GitHub Global Security Advisories.
  Review reported updates individually. These sources cover known advisories only.
- Update `THIRD_PARTY_NOTICES.md` if the license changed.

## Manual review

The [Monthly dependency and standards review workflow](.github/workflows/maintenance.yml)
runs only via `workflow_dispatch`. Select it in GitHub Actions and choose **Run workflow**.
The review summarizes the security audit, available versions, pinned assets, browser baseline,
and representative published vectors.

Use the workflow commands for the relevant source. The JSONPath, JMESPath and JSON Schema
checks accept `--run-pinned` to test the reviewed upstream suites. Use `--check-latest` for
a network comparison against the sources listed in the workflow, including Markdown, YAML,
TOML and compression. Review changed sources and add applicable regression cases before
updating a lock.

### Browser and reference data

Quarterly metadata lives in `tests/fixtures/user-agents.json`,
`assets/data/network-reference.json`, and `scripts/ci-baseline-lock.json`; the manual review fails when
one of those reviews becomes older than 100 days. A release archive is published only after
`scripts/check_workflow_freshness.py` finds a successful `compatibility.yml` run from the last eight days.

### Emoji and CLDR

Unicode Emoji and CLDR search data use `scripts/emoji-data-lock.json` instead of the runtime dependency
registry. The review workflow regenerates the lock, local asset, and service-worker revision from the
latest stable official sources. When they change, it force-with-lease updates one automation branch and
creates or refreshes a review PR; it never merges that PR automatically. A removed emoji sequence,
unknown group, unexpected missing annotation, source format change, or size-budget violation stops the
update for manual review. A normal stagger where a new Unicode release precedes matching CLDR annotations
keeps the current compatible data without failing the review workflow.

### Syntax and formatting

The syntax highlighter and code formatter keep their language and standard baselines, official source URLs, and review date
in `scripts/syntax-language-lock.json`. The review workflow compares actively released language families
with their official current-version pages and fails when the full manual grammar review becomes older than
100 days. SQL checks track the ISO/IEC 9075-2 publication, its published corrigendum and next-edition stage,
plus the current PostgreSQL, MySQL, and SQLite documentation. Release detection opens a review; it never
rewrites keyword or tokenizer rules automatically.

## Compression

### DEFLATE, zlib and gzip

The first-party gzip, zlib, and raw DEFLATE codec keeps its reviewed WHATWG Compression Standard,
the complete related Web Platform Tests subtree, RFC 1950/1951/1952/7932/9841 source hashes, and RFC Editor
errata inventory in `scripts/compression-spec-lock.json`. Pull-request validation checks the lock
shape without network access. The review workflow fetches every pinned source and compares the
latest standard and WPT path commits; a change fails the review for a deliberate implementation and
vector assessment rather than modifying the codec automatically.

### Brotli

Brotli uses the first-party `js/lib/archive/brotli-encode.js` and `brotli-decode.js`.
The review filter includes
`brotli`/`Brotli` tests for the pinned public WPT vector, Node interoperability, block boundaries,
generated input, cancellation, and offline use. RFC 7932 erratum 5948 is editorial; 6977 concerns
implicit distances during distance block switches. The decoder follows section 10: an
implicit distance consumes neither a distance symbol nor a distance block count.
Compression levels retain their numeric API but control this encoder's bounded match search;
compressed bytes and ratios are deliberately not matched to Google's quality implementation.

The Brotli prefix/length tables, static dictionary, context tables, and 121 transformations are
fixed format definitions, not a periodically refreshed dataset. `scripts/generate_brotli_data.py`
extracts normative data from the pinned RFC, checks its published lengths/CRCs, and reproduces
`assets/data/brotli-dictionary.bin` and `js/lib/archive/brotli-tables.js`. Run it with `--check`
to compare against the source without writing. Every PR validates their fixed SHA-256 hashes
offline through the compression gate; Worker dictionary requests use a fixed SHA-384 SRI pin.
The RFC-derived data is attributed and licensed in `THIRD_PARTY_NOTICES.md`.
The monthly review also checks RFC 7932 JSON relationship metadata (new updates or obsoleting
RFCs), RFC 9841 and its errata, all public Google Brotli release notes, and public repository security
advisories. The JSON snapshots keep security-relevant release fields and bodies, including old releases,
but exclude download counters and other volatile statistics. Malformed/empty release responses and a
100-item page require review rather than silently truncating the inventory. These three requests use
public endpoints; a request error fails the audit.

RFC 9841 adds shared dictionaries, a large-window extension, and framing. It does not require replacing
our ordinary RFC 7932 output; those optional formats remain outside the tool contract. The reviewed
Google v1.2.0 release discusses output limits in its Python wrapper. Native/Python defects are not
automatically defects in this JavaScript encoder, but the class of risk applies to decoder review.
The npm `brotli` runtime dependency has been removed. Its previously documented P1 intermediate
output-allocation risk is addressed by checking each declared meta-block against the remaining
128 MiB / 200:1 budget before reading its trees or allocating output pages. Header window sizes
never cause an output allocation, and output page capacity stays within the configured budget.
The final contiguous output copy and input are additional live memory; the bound is an output
budget, not a guarantee about total browser process memory. See `js/lib/archive/brotli-decode.md`.
Do not respond to upstream notices by automatically copying or updating a native encoder.

### ZIP and LZMA

The 2026-09-10 live audit detected XZ Utils 5.8.4 and the 2026-09-09
[GHSA-5qpq-xqfv-j9pg advisory](https://tukaani.org/xz/invalid-write-after-reinit.html).
It affects native `.lzma`/`.lz`/MicroLZMA decoder reinitialization after an allocation
failure. W-Tools ships no liblzma, and `lzma.js` creates a new range decoder, model,
and output for each invocation; Workers are discarded after completion or failure.
The native stale-state sequence therefore does not apply to this implementation.
The LZMA cases passed in the full Chromium run before the reviewed XZ page hash was
updated. This is an applicability assessment, not a blanket claim about all decoder bugs.

ZIP creation and extraction use the first-party classic ZIP implementation in `js/lib/archive/zip.js`.
It shares the first-party DEFLATE codec, runs through a module Worker, and rejects ZIP64, encrypted entries,
unsafe paths, overlapping local records, checksum mismatches, and configured expansion limits. The same
monthly standards audit pins the official PKWARE APPNOTE 6.3.10 source and fails if that stable URL changes.
ZIP format changes are reviewed against the source, Python's `zipfile` implementation, and the browser
regression fixtures; they are never applied automatically.

LZMA uses the first-party Alone codec in `js/lib/archive/lzma.js`, not an installed SDK or liblzma.
The compression lock pins the 2015-06-14 specification bundle and four mutable upstream documents:
the official SDK page (including its specification link), 7-Zip's release/security history, XZ's
`doc/lzma-file-format.txt` on the current upstream branch, and the XZ home page with its security notices.
`python3 scripts/check_compression_specs.py --check-latest` compares full-document SHA-384 snapshots.
Even a corrected advisory, new specification URL, removed content, or non-security page edit requests
human review. Network failures also fail the audit; no parser can silently treat a changed page as empty.
The Chromium review cases explicitly include every `lzma`/`LZMA` case, including Python differential
tests, unique single-bit mutations, bounded previews, full downloads, and offline execution.

When a snapshot changes, read the official diff and assess whether it changes the Alone bitstream or a
corresponding JavaScript validation path. An SDK/XZ notice does not by itself establish that this codec
is affected: native memory bugs, XZ/LZMA2, archive filesystem extraction, and Mark-of-the-Web behavior
are not shipped here. Add a regression for applicable cases, run the LZMA and browser/release gates,
then deliberately update the reviewed hashes/date. Do not automatically import new SDK code or bump
runtime dependencies. The 2026-09-07 snapshot includes SDK 26.03, the 7-Zip 26.03/26.02 notices, and
the XZ security section; future changes remain review items, not automatic vulnerability conclusions.

### First-party Zstandard, Bzip2 and LZ4

The phase-3 runtime packages `@bokuweb/zstd-wasm`, `fzstd`, `seek-bzip` and `lz4js`
are removed. Their format readers/writers live under `js/lib/archive/` and execute
through `js/workers/archive-codec.js`. See `js/lib/archive/phase3-codecs.md` for
contracts, format references, implementation choices, resource bounds and measurements.
Run `tests/tools/archive.spec.js` with `-g 'zstd|bzip2|lz4'`, the service-worker tests,
and the minimum-engine suite when updating these codecs. Python's `bz2`, system
`liblz4` and `libzstd`, and Node 22's zlib provide independent test oracles. The official
Ubuntu Playwright image includes `liblz4-1` and `libzstd1`; on macOS install the
Homebrew `lz4` and `zstd` formulae to run these tests. None is a site dependency.
The Bzip2 randomisation numbers and RFC Zstandard tables are fixed format data;
retain the attribution in `THIRD_PARTY_NOTICES.md` when regenerating or moving them.

The monthly `check_compression_specs.py --check-latest` audit also monitors RFC
8878 and RFC 9659 text, errata IDs/statuses and complete errata pages, and both
RFC metadata records (`updated_by`/`obsoleted_by`). RFC 9659's 8 MiB window
requirement applies to HTTP content coding, not this standalone file interface;
monitoring it does not silently impose a new file-size limit.

`phase3Upstream` pins all published Zstandard/LZ4 GitHub release bodies and public
security advisories, their development changelogs, and the official Bzip2 download
page and CHANGES. Release download counters are excluded; old release-body edits
are included. A full 100-entry GitHub response fails for pagination review rather
than quietly losing older notices. Bzip2 has no equivalent upstream GitHub advisory
feed: its official `bzip2-devel` index and every linked quarterly plain-text mailbox
are combined into a snapshot. This detects new/removed quarters and edits to old
messages. The audit rejects malformed/empty archives, network failures, more than
128 archives, more than 4 MiB per archive or 16 MiB total. It never filters messages
by CVE keywords or limits review to a moving time window.

Reviewed 2026-09-25: RFC 8878 has verified errata 6441/6442/7297 and reported
7567/8085/8195/8668; corrected table construction, repeat offsets and the six-literal
minimum for four Huffman streams are already reflected in the implementation.
RFC 9659 has no reported errata. Bzip2 remains released as 1.0.8; discussion of
1.0.9 is not a release. The public
[CVE-2026-42250 notice](https://sourceware.org/pipermail/bzip2-devel/2026q2/000284.html)
concerns `bzip2recover` block arrays, and its
[follow-up](https://sourceware.org/pipermail/bzip2-devel/2026q2/000293.html)
concerns recovery/filesystem handling, neither shipped here. The
[selector-count correction](https://sourceware.org/pipermail/bzip2-devel/2024q4/000223.html)
is compatible with this decoder's full 15-bit selector count and checked indices.
Zstandard 1.5.7's reused native compression-context issue and LZ4's native pointer,
partial-decoding and external-dictionary changes do not match the fresh-call JS
interfaces. These assessments do not imply that future decoder bugs are inapplicable.

Fixed entropy/randomisation tables need no scheduled replacement. Review changed
notices for matching format or validation paths, add applicable regressions, then
deliberately update snapshots. Preserve the global `reviewed` date unless every
compression source has been reviewed. When Node, Python, native liblz4/libzstd or
the pinned Playwright images change, rerun the codec differential and browser
suites, including the LZ4 multi-block memory regression. Ordinary static validation
remains offline; no audit automatically changes runtime code or dependencies.

## Cryptography and PKI

### Hashes and symmetric ciphers

CryptoJS 4.2.0 is removed from the CDN and vendored registries.
Hashes, HMAC, AES compatibility modes, DES/3DES, Blowfish and OpenSSL envelopes now use
WebCrypto plus `js/lib/crypto/`. See [crypto.md](js/lib/crypto/crypto.md) for standards, frozen oracle
provenance, deliberate malformed-input changes, limits, review evidence, and size measurements.
The removed library is a test oracle only; `scripts/freeze_crypto_vectors.mjs` requires a separately
supplied file with the historical SRI hash and never downloads or ships it.

### Certificates and asymmetric keys

All ten consumers of jsrsasign 11.1.5 now use WebCrypto and lazy first-party modules.
The runtime registry and static validation no longer require the CDN script. The service
worker retired external cache v18 with this change.
See [the PKI implementation notes](js/lib/pki/pki.md) for
supported formats, validation boundaries, interoperability checks and size measurements.

### bcrypt

The password hash tool no longer loads bcryptjs 2.4.3. It reuses the local Blowfish
implementation and its generated constants. External cache v20 retired the old script.
See [the bcrypt implementation notes](js/lib/crypto/bcrypt.md) for format compatibility,
cost limits, test evidence and size measurements.

### BLAKE, xxHash and Argon2

The two tools that used hash-wasm 4.12.0 now load local JavaScript in module Workers.
External cache v21 retired hash-wasm. The site no longer requires WebAssembly compilation
in its content security policy. See the [implementation notes](js/lib/crypto/modern.md)
for parameters, verification, first-use sizes and rollback.

### Ed25519 and OpenPGP v4

The four remaining consumers use WebCrypto and first-party modules. Activation removes all old
external caches and superseded runtime caches. No CDN fixture or vendored executable remains.
Nightly checks still verify production security headers. See the
[implementation and interoperability notes](js/lib/pgp/pgp.md) for formats, limits and size measurements.

## Review history

These dated records describe the dependencies and findings at the time of each review.

### 2026-11-02 monthly review record

- CLDR tagged its latest release `release-49` without a minor version, and the Emoji lock validator
  required a dotted `cldrVersion`, so the Emoji update stopped. CLDR versions now accept a major-only
  value; Emoji and Unicode versions still require a dot. With the fix, the update builds Emoji 18.0
  data from CLDR 49, and the scheduled workflow opens that data change as its own review pull request.
- JSONPath Compliance Test Suite `20ebdcc` adds nine cases: supplementary-plane and hyphenated
  member-name shorthands, a trailing comma in a selector list, ordering comparisons with booleans, and
  lowercase-hex and control-character escapes in name selectors. The engine passed all 659 supported
  cases without a code change; the IANA function registry and RFC 9535 errata are unchanged.
- JSON Schema Test Suite `3f05891` removes duplicate `uniqueItems` cases and adds one 2020-12
  `patternProperties` case at the root level; its other changes are in `optional/format/`, `tests/v1/`,
  and draft 3 files outside the pinned corpus. The supported inventory moves from 4172 to 4153 cases in
  1090 groups, and every supported case passes. `draft-ietf-jsonschema-json-schema-04` (2026-10-14)
  strengthens `format` requirements and requests an IANA format registry. It describes an unpublished
  dialect that this validator does not implement, so no validator change is needed.
- The WHATWG Compression Standard commit `94b4251` changes only repository metadata; `index.bs` is
  byte-identical. RFC 8878 errata 9223, 9227, and 9228 (Reported) cover reserved Dictionary_ID ranges,
  reserved Symbol_Compression_Modes bits, and Content_Checksum verification. `zstd-decode.js` already
  rejects every dictionary ID and reserved mode bits, and it verifies the checksum.
- The LZ4 frame format 1.6.5 adds a zero-size end marker for legacy frames only. `lz4.js` rejects legacy
  frames, so its frame 1.6.4 references still describe the supported subset. The block format edits
  clarify overlapping copies and the unused low nibble of the last token; the decoder copies overlapping
  matches byte by byte and ignores that nibble, and the encoder writes zero. LZ4 NEWS for v1.11.0 lists
  native API and CLI fixes only, and the bzip2-devel 2026q4 archive holds a pkg-config report, an
  infrastructure notice, and spam.
- 7-Zip 26.04 and 26.05 announce fixed vulnerabilities without identifiers. The SDK sources for
  `LzmaDec.c`, `LzmaEnc.c`, and `LzFind.c` are unchanged from 26.03; the related change is an XZ
  multithreaded memory-limit fix, and XZ is not shipped.
- Google Brotli v1.2.1, v1.1.1, and v1.0.10 fix CVE-2026-111497, an out-of-bounds write when a stream
  requires a block switch in a category with a single block type. The JavaScript decoder never switches a
  single-type category (`remaining` stays `Infinity`), checks every write against the meta-block length,
  and rejects commands that consume no bits and produce no output. Unlike libbrotli 1.2.1, it still
  accepts a meta-block that needs more than 2^24 elements of a single-type category, where the RFC 7932
  section 9.3 pseudocode would read a block type code that does not exist. That divergence cannot write
  out of bounds here, so it is recorded rather than changed in this review.
- Node interoperability checks against native lz4, zstd, brotli, and xz passed. Browser codec vectors
  were not rerun because no codec changed.
- Python 3.15 adds the soft keyword `lazy` (PEP 810). The highlighter's Python list already holds every
  soft keyword (`_`, `case`, `match`, `type`), so `lazy` joins it. The Python release check accepts the
  new `Python 3.15.2 documentation` title. SQLite 3.54 keeps the same 147 keywords. Ruby's releases page
  lists only `4.1.0-preview1`; the Ruby check now ignores preview and release-candidate versions, so the
  4.0 profile stays until 4.1.0 is released. `reviewedOn` keeps 2026-08-28, so the 100-day age check
  requests the next full manual grammar review from 2026-12-07.

### 2026-10-02 monthly review record

- JSONPath Compliance Test Suite `9d1a415` adds three cases (a `null` array element selected by
  index, and slices starting at the last index and at the array length). The engine passed all 650
  supported cases without a code change; the IANA function registry and RFC 9535 errata are unchanged.
- JSON Schema Test Suite `5b0ee16` changes only `optional/format/` and `tests/v1/` files, which are
  outside the pinned root-level draft corpus. The supported inventory stays at 4172 cases in 1090 groups.
- Unicode 18.0.0 reworded the UCD `ReadMe.txt` version sentence, which stopped the Emoji update as a
  source format change. The parser now accepts the reviewed 17.0.0 and 18.0.0 sentences only. CLDR 48.2
  does not yet annotate every new Emoji 18.0 sequence, so the Emoji 17.0 data stays pinned.
- Java SE 27 leaves the JLS chapter 3 text unchanged, and the Rust 1.99 keyword reference adds only
  test links. PostgreSQL 19 adds the non-reserved keywords `LSN`, `REPACK`, and `WAIT`, and makes
  `IGNORE` and `RESPECT` non-reserved for `IGNORE NULLS`/`RESPECT NULLS`. None is added to the
  formatter or highlighter keyword lists: all five remain valid identifiers, and the formatter
  preserves unknown words as written. Only these three release deltas were reviewed, so `reviewedOn`
  keeps its 2026-08-28 date, which records the last full manual grammar review of every profile.

### 2026-09-04 security update

- Upgraded the CDN pin from fflate 0.8.2 to 0.8.3 for GHSA-px8p-9vwx-vf98, including a freshly computed
  SHA-384 pin and a new external service-worker cache generation as an interim mitigation. The runtime pin
  was subsequently removed when ZIP creation and extraction moved to the first-party implementation.
- The ZIP tool's directory preflight already rejects ZIP64 before fflate runs. A regression fixture now
  covers the advisory shape: a ZIP64 central entry whose compressed-size sentinel has no required ZIP64
  extra field.
- The remaining version candidates from the 2026-08-28 review are still compatibility review items and
  were not bundled into this security-only update.

### 2026-08-28 review record

- OSV and GitHub Global Security Advisories reported no known vulnerability for the 22 distinct pinned
  runtime, vendored, and test package versions.
- npm latest matched 12 pins. The review queue contains axe-core 4.13.0, bcryptjs 3.0.3,
  brotli-compress 2.2.2, fflate 0.8.3, js-yaml 5.4.1,
  jsonpath-plus 10.4.0, openpgp 6.3.1, pako 3.0.1, smol-toml 1.8.0,
  and z-schema 12.4.4. These are review candidates, not automatically approved
  upgrades; major releases and format-sensitive patches require their tool vectors and minimum browsers.
- At review time npm marked crypto-js 4.2.0 and jsrsasign 11.1.5 as no longer maintained.
  Neither pin had a known advisory in the two queried databases. The replacement records above
  document the subsequent removal of both runtime libraries.
- Node.js 22 remains supported through 2027-04-30; Node.js 24 is the newest supported LTS major. Playwright
  1.62.1 is npm latest, both current and minimum container digests resolve to their locked manifests, and
  every pinned official GitHub Action matches its latest major release.
