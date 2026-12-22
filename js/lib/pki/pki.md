# First-party public key and certificate tools

This change removes the jsrsasign 11.1.5 CDN script from ten tools. The browser
uses [WebCrypto](https://www.w3.org/TR/WebCryptoAPI/) in a secure context
(HTTPS or localhost). There is no runtime fallback to the old library.

## Execution and data ownership

The UI calls `runPki` in [the shared client](../crypto/worker-client.js), which
loads [client.js](client.js) on the first action. Each call owns a separate
[module Worker](../../workers/pki.js). The Worker loads only the requested
operation and exits on success, error, cancellation or route change. A failed
client import gets a fresh URL on retry. A new Worker gets a fresh module map.

The caller retains the input. Structured cloning copies the request into the
Worker. Private keys and passphrases stay in the browser. Only key generation
returns a new private key to the UI. The implementation clears temporary
private key and password buffers where possible. JavaScript strings, native
key handles and structured clones have no guaranteed erasure time. Never add
the payload to diagnostics, telemetry or cache keys.

The service worker caches static sources after use. A cached action works
offline. A different action, such as opening an encrypted key for the first
time, may need additional modules. External cache v19 retires v18 and its
old script. jsDelivr is still used by other tools.

## Formats and checks

- [der.js](der.js) reads definite-length DER, preserves the exact signed
  slices and writes the structures used by the tools. PEM boundaries must
  match. The converter accepts a single block and wraps output at 64 columns
  ([RFC 7468](https://www.rfc-editor.org/rfc/rfc7468.html)).
  [dump.js](dump.js) previews long byte strings and shows numeric identifiers
  when it has no registered name. Exact wording and spacing of dumps can
  differ from the former library. Malformed lengths, non-minimal integers,
  invalid BIT STRING padding and trailing DER data are rejected.
- [keys.js](keys.js) reads SPKI, RSA PKCS#1, EC
  [SEC1](https://www.rfc-editor.org/rfc/rfc5915.html) and PKCS#8. RSA key
  generation uses WebCrypto with exponent 65537 and 2048, 3072 or 4096 bits.
  The outputs are PKCS#8 and SPKI PEM. For SEC1 input, the named curve
  appears only in the outer PKCS#8 algorithm during import for WebKit.
  Keys on secp192r1, secp224r1 and secp256k1 with embedded public points
  support inspection only. Key matching compares SPKI bytes and shows
  SHA-256 fingerprints. It separately reports an invalid CSR signature.
- [encrypted.js](encrypted.js) reads PBES2 with PBKDF2 and HMAC-SHA-1/256/384/512
  ([RFC 8018](https://www.rfc-editor.org/rfc/rfc8018.html)). Ciphers are
  AES-128/192/256-CBC and 3DES-CBC. Traditional OpenSSL encrypted RSA and EC
  PEM uses the [shared crypto primitives](../crypto/crypto.md) for the
  password derivation and AES, DES or 3DES CBC decryption. These options
  read existing keys only.
- [signatures.js](signatures.js) uses native RSA PKCS#1 v1.5, RSA-PSS
  and ECDSA. JWS follows [RFC 7518](https://www.rfc-editor.org/rfc/rfc7518.html).
  PS256/384/512 use digest-length salts and ES256/384/512 use P-256/384/521
  with fixed-width `r || s`. CSR and certificate ECDSA signatures use DER
  integer pairs. PSS verification requires the same hash in MGF1 and the
  message digest ([RFC 4055](https://www.rfc-editor.org/rfc/rfc4055.html)).
  Standalone RSA signing uses SHA-256/384/512. SHA-1 signatures are accepted
  for verification only. RSA-OAEP and the JWT HMAC implementation are unchanged.
- [dsa.js](dsa.js) handles legacy DSA verification with public inputs only
  ([RFC 3279](https://www.rfc-editor.org/rfc/rfc3279.html) and historical
  [FIPS 186-4 section 4.7](https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.186-4.pdf)).
  It limits parameter sizes, checks public value and signature ranges and
  checks subgroup membership. It assumes valid domain parameters and provides
  neither key generation nor signing.
- [csr.js](csr.js) signs [PKCS#10 requests](https://www.rfc-editor.org/rfc/rfc2986.html)
  with SHA-256 using RSA keys of at least 2048 bits or the three native EC
  curves. It verifies the new signature before returning the PEM. Supported
  requested alternative names are DNS, IP and email.
- [certificate.js](certificate.js), [names.js](names.js) and [chain.js](chain.js)
  implement a diagnostic subset of [RFC 5280](https://www.rfc-editor.org/rfc/rfc5280.html).
  The tool orders one path and checks dates, signatures, CA usage, path length,
  leaf DNS constraints, optional TLS host and serverAuth, and caller-supplied
  anchors. DNS matching falls back to the common name when DNS SANs are
  absent. Unsupported critical extensions and unsupported critical name
  constraints fail validation. The tool does not consult the OS trust store,
  build alternate paths or implement full certificate policy processing.
- [revocation.js](revocation.js) checks direct issuer CRLs and basic
  [OCSP responses](https://www.rfc-editor.org/rfc/rfc6960.html). It checks
  responder identity, issuer or delegated signing authority, the signature,
  CertID and update times. SHA-1 in CertID identifies the issuer. OCSP time
  checks allow five minutes of skew. Freshness relies on the local clock and
  the supplied timestamps. There is no nonce or independent age limit when
  `nextUpdate` is absent. Delta, indirect and scoped CRLs are unsupported.

## Limits and network behavior

| Input | Limit |
|---|---|
| DER or decoded PEM | 4 MiB per object, depth 32, 120,000 nodes per parse |
| ASN.1 display | 50,000 entries, 4,194,304 UTF-16 code units |
| Key or encrypted-key passphrase | 64 KiB each, passphrase in UTF-8 |
| Signature message | 16 MiB in UTF-8 |
| PBKDF2 | 1 to 5,000,000 iterations, 1 to 1,024 salt bytes |
| Chain input | 20 certificates, 200 anchors and 20 CRLs, 16,777,216 total PEM code units |
| AIA discovery | Up to eight issuer retrieval rounds |
| Online response | 4 MiB each, enforced while reading the stream |

Only the explicit online chain action passes a fetch callback. The Worker
requests one resource at a time. The UI makes HTTP(S) CORS requests with
credentials omitted. The responder can see the user's IP and OCSP certificate
identifier. The UI transfers ownership of each completed response buffer to
the Worker. Cancel and route exit abort pending fetches. A failed request or
a missing issuer cannot establish a positive revocation status.

## Verification

The pre-cutover UI cases ran against the pinned script at `bde7482`.
The expanded RSA, PSS and ECDSA JWT cases were also checked against Node
before switching. The removed script is absent from production and tests
use independently generated material in [fixtures.js](../../../tests/fixtures.js).

- [Encoding](../../../tests/tools/encoding.spec.js) verifies the public
  [RFC 7515 Appendix A.3 example](https://www.rfc-editor.org/rfc/rfc7515.html#appendix-A.3)
  independently of claim expiry and checks all nine asymmetric JWS algorithms
  with Node. [RSA](../../../tests/tools/cryptotools.spec.js) covers signing,
  legacy verification, OAEP and key generation.
- [PKI](../../../tests/tools/pki.spec.js) uses OpenSSL-generated certificates,
  CSRs, keys, CRLs and OCSP data. It compares OCSP request bytes to OpenSSL,
  checks signed responses by name and key, and exercises invalid signatures,
  CertID mismatches, truncated and oversized data, cancellation and retries.
  Online endpoints are stubbed. [Service worker tests](../../../tests/service-worker.spec.js)
  cover old cache removal and offline re-execution.
- Local interoperability checks also covered all three generated RSA sizes,
  the 16 PBES2 cipher and PRF combinations, OpenSSL verification of CSRs from
  RSA and each supported EC curve, every truncated prefix of a generated
  certificate, and the DER size and node-count boundaries. These checks do
  not constitute an independent security audit.

### Local validation on 2026-12-22

The final run used Node 22.23.2, OpenSSL 4.1.1 and Playwright 1.62.1.
Chromium passed all 992 cases. Firefox and WebKit passed 101 smoke cases
each and 184 additional cases combined across PKI, JWT, RSA and the PKI
Worker. The two engines each skip one AES and one certificate module
interception case because Playwright cannot intercept the Worker request.
A separate local server returned HTTP 503 for `certificate.js` until retry.
The same input recovered in all three browsers. The minimum-engine syntax
check passed. Actual historical engine runs remain with the scheduled CI job.

The review ZIP passed SHA-256 verification and static HTTP checks for 124
URLs. Each of the ten actions listed below also ran in a fresh Chromium
context against the extracted ZIP, then ran again after going offline and
reloading. The online certificate lookup itself requires a network connection.

## Size measurements

Measured against `bde7482` with the same review version and archive builder.
All values are bytes. No WASM, data assets or runtime packages were added.

| Asset | Before | After |
|---|---:|---:|
| jsrsasign CDN script | 342,301 | 0 |
| `js/lib/pki/*.js` and `js/workers/pki.js` | 0 | 72,608 |
| `js/tools/pki.js` | 66,780 | 35,616 |
| `js/tools/cryptotools.js` | 51,229 | 50,929 |
| `js/tools/encoding.js` | 49,664 | 49,940 |
| `js/lib/crypto/worker-client.js` | 2,411 | 2,815 |
| Initial local JavaScript | 129,568 | 129,153 |
| Static ZIP, `v0.0.0-review` | 1,160,029 | 1,181,976 |

For each row below, a fresh Chromium context opened the direct tool route
and completed the indicated action. Counts sum uncompressed JavaScript
source bytes once per requested URL, including the page and Workers.
The test fixture disabled service worker registration and served the old
SRI-pinned asset from the test cache. HTTP headers, compression and repeat
requests are excluded.

| First use | Before | After |
|---|---:|---:|
| `asn1-parse` with a certificate | 546,423 | 188,151 |
| `pem-hex` with a certificate | 546,423 | 184,574 |
| `privkey-info` with a plain RSA key | 546,423 | 191,885 |
| `x509-parse` | 546,423 | 208,654 |
| `pkcs10-csr` RSA creation | 546,423 | 210,992 |
| `key-cert-match` RSA key, CSR and certificate | 546,423 | 210,992 |
| `certificate-chain` local path with CRL | 546,423 | 234,751 |
| `rsa-keygen` default key size | 530,872 | 207,198 |
| `rsa-crypt` signing | 530,872 | 213,206 |
| `jwt` RS256 creation | 529,307 | 212,217 |

For rollback, revert the adapters, modules, registry, manifest and service
worker changes together and regenerate the cache revision. Do not add an
automatic CDN fallback.
