// 공개키 / 인증서 도구 정밀 테스트.
// 개인키는 커밋하지 않으므로 자체 서명 인증서와 키를 테스트 실행 중에 만들고,
// SSH 공개키는 GitHub가 공개한 호스트 키 벡터를 쓴다 (지문은 node crypto로 교차 검증).
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { test, expect, toolCases, openTool, ioSection, setOption, fillInputs, clickAction, kvValue, grabDownload } from '../helpers.js';
import { PKI, makeTestPki, makeEd25519, pemToDer } from '../fixtures.js';

const pki = makeTestPki({ workflow: true });
const CERT_HEX = pemToDer(pki.cert).toString('hex');

function tamperPemSignature(pem, label) {
  return pem.replace(new RegExp(`([A-Za-z0-9+/])(?==*\\n-----END ${label}-----)`),
    (char) => char === 'A' ? 'Q' : 'A');
}

// GitHub가 문서로 공개한 SSH 호스트 키 (공개키이므로 벡터로 커밋해도 안전하다).
const SSH_ED25519 = 'AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl';
const SSH_RSA = 'AAAAB3NzaC1yc2EAAAADAQABAAABgQCj7ndNxQowgcQnjshcLrqPEiiphnt+VTTvDP6mHBL9j1aNUkY4Ue1gvwnGL'
  + 'VlOhGeYrnZaMgRK6+PKCUXaDbC7qtbW8gIkhL7aGCsOr/C56SJMy/BCZfxd1nWzAOxSDPgVsmerOBYfNqltV9/hWCqBywINIR+5dIg6JTJ72p'
  + 'cEpEjcYgXkE2YEFXV1JHnsKgbLWNlhScqb2UmyRkQyytRLtL+38TGxkxCflmO+5Z8CSSNY7GidjMIZ7Q4zMjA2n1nGrlTDkzwDCsw+wqFPGQA'
  + '179cnfGWOWRVruj16z6XyvxvjJwbz0wQZ75XK5tKSb7FNyeIEs4TT4jk+S4dhPeAUC5y+bDYirYgM4GC7uEnztnZyaVWQ7B381AK4Qdrwt51Z'
  + 'qExKbQpTUNn+EjqoTwvqNj4kqx5QUCI0ThS/YkOxJCXmPUWZbhjpCg56i+2aB6CmK2JGhn57K5mj0MNdBXA4/WnwH6XoPWJzK5Nyu2zB3nAZp'
  + '+S5hpQs+p1vN1/wsjk=';

const fingerprints = (b64) => {
  const raw = Buffer.from(b64, 'base64');
  return {
    md5: 'MD5:' + createHash('md5').update(raw).digest('hex').match(/../g).join(':'),
    sha256: 'SHA256:' + createHash('sha256').update(raw).digest('base64').replace(/=+$/, ''),
    size: raw.length + ' bytes',
  };
};
const ED25519_FP = fingerprints(SSH_ED25519);
const RSA_FP = fingerprints(SSH_RSA);

const cases = [
  /* ---------- x509-parse ---------- */
  {
    name: 'x509-parse: 자체 서명 인증서 필드', tool: 'x509-parse', inputs: pki.cert,
    kv: {
      '버전': 'v3',
      '시리얼 번호': PKI.serialHex,
      '주체 (Subject)': PKI.subject,
      '발급자 (Issuer)': PKI.subject,
      '유효 시작': /^20\d\d-\d\d-\d\d \d\d:\d\d:\d\d UTC$/,
      '유효 만료': /^20\d\d-\d\d-\d\d \d\d:\d\d:\d\d UTC$/,
      '서명 알고리즘': 'SHA256withRSA',
      '공개키 알고리즘': 'RSA',
      '주체 대체 이름 (SAN)': PKI.san.join(', '),
      '키 사용 (Key Usage)': 'digitalSignature,keyEncipherment',
    },
    htmlContains: ['유효 (만료까지 36'],
  },
  { name: 'x509-parse: 인증서가 아니면 에러', tool: 'x509-parse', inputs: '-----BEGIN CERTIFICATE-----\nnope\n-----END CERTIFICATE-----', htmlError: /.+/ },

  /* ---------- PKCS#10 CSR ---------- */
  {
    name: 'pkcs10-csr: OpenSSL EC 요청의 IPv6와 이메일 대체 이름', tool: 'pkcs10-csr', io: 1,
    inputs: pki.ecCsr, action: 'CSR 검사',
    kv: { '자체 서명': '유효', '주체 대체 이름 (SAN)': 'IP:2001:db8::1, EMAIL:local@example.com', '공개키': 'EC / secp256r1' },
  },
  {
    name: 'pkcs10-csr: OpenSSL CSR 파싱과 자체 서명 검사', tool: 'pkcs10-csr', io: 1,
    inputs: pki.csr, action: 'CSR 검사',
    kv: {
      '주체 (Subject)': PKI.subject,
      '주체 대체 이름 (SAN)': `DNS:${PKI.san[0]}, DNS:${PKI.san[1]}, IP:${PKI.san[2]}`,
      '공개키': 'RSA / 2048 bit', '서명 알고리즘': 'SHA256withRSA',
      '공개키 SHA-256': /^(?:[0-9a-f]{2}:){31}[0-9a-f]{2}$/,
      '자체 서명': '유효',
    },
    htmlContains: ['CSR 자체 서명이 유효합니다.'],
  },
  {
    name: 'pkcs10-csr: 변조된 CSR 자체 서명 탐지', tool: 'pkcs10-csr', io: 1,
    inputs: tamperPemSignature(pki.csr, 'CERTIFICATE REQUEST'), action: 'CSR 검사',
    kv: { '자체 서명': '유효하지 않음' }, htmlContains: ['CSR 자체 서명이 유효하지 않습니다.'],
  },

  /* ---------- 키·CSR·인증서 일치 ---------- */
  {
    name: 'key-cert-match: 개인키·CSR·인증서 공개키 일치', tool: 'key-cert-match',
    inputs: [pki.rsaKey, pki.csr, pki.leafCert], action: '공개키 비교',
    htmlContains: ['모든 입력의 공개키가 일치합니다.', '개인키', 'CSR', '인증서', '기준과 일치'],
  },
  {
    name: 'key-cert-match: 다른 EC 개인키 불일치', tool: 'key-cert-match',
    inputs: [pki.ecKey, '', pki.leafCert], action: '공개키 비교',
    htmlContains: ['공개키가 일치하지 않습니다.', '불일치'],
  },

  /* ---------- 인증서 체인 ---------- */
  {
    name: 'certificate-chain: 발급자 없는 단일 인증서는 온라인 폐기 상태 미확인', tool: 'certificate-chain',
    inputs: pki.cert, action: '온라인 AIA·OCSP·CRL 확인', htmlContains: ['온라인 폐기 상태를 확인하지 못했습니다.'],
  },
  {
    name: 'certificate-chain: 서명이 일치하지 않는 CRL 거부', tool: 'certificate-chain',
    inputs: [pki.leafCert + pki.intermediateCert, pki.rootCert, '', tamperPemSignature(pki.cleanCrl, 'X509 CRL')],
    action: '체인 검증', htmlContains: ['로컬 CRL: 검증 실패', '서명이 발급자 인증서와 맞지 않습니다.'],
  },
  ...[['ECDSA', pki.ecCert], ['RSA-PSS', pki.pssCert], ['DSA', pki.dsaCert]].map(([algorithm, inputs]) => ({
    name: 'certificate-chain: OpenSSL ' + algorithm + ' 자체 서명', tool: 'certificate-chain',
    inputs, action: '체인 검증', htmlContains: ['인증서 1개의 기간·제약·서명 검증을 통과했습니다.', '자체 서명 유효'],
  })),
  {
    name: 'certificate-chain: 뒤섞인 서버·중간·루트 체인 정렬과 검증', tool: 'certificate-chain',
    inputs: `${pki.rootCert}\n${pki.leafCert}\n${pki.intermediateCert}`, action: '체인 검증',
    htmlContains: ['인증서 3개의 기간·제약·서명 검증을 통과했습니다.', '서버/말단', '중간 1', '루트', '상위 서명 유효', '자체 서명 유효'],
  },
  {
    name: 'certificate-chain: 인증서 서명 변조 탐지', tool: 'certificate-chain',
    inputs: `${tamperPemSignature(pki.leafCert, 'CERTIFICATE')}\n${pki.intermediateCert}\n${pki.rootCert}`, action: '체인 검증',
    htmlContains: ['인증서 체인에서 문제 1개를 발견했습니다.', '상위 서명 실패'],
  },
  {
    name: 'certificate-chain: 연결되지 않은 인증서 거부', tool: 'certificate-chain',
    inputs: `${pki.leafCert}\n${pki.rootCert}`, action: '체인 검증',
    htmlError: '모든 인증서를 하나의 체인으로 연결하지 못했습니다. 누락되거나 관계없는 PEM을 확인하세요.',
  },

  /* ---------- asn1-parse ---------- */
  ...['30800000', '308103020101', '3003020101020101', '3003020201', '02020001', '060180', '03020101'].map(inputs => ({
    name: 'asn1-parse: 잘못된 DER 거부 ' + inputs, tool: 'asn1-parse', inputs, output: /^⚠ ASN\.1/,
  })),
  {
    name: 'asn1-parse: 작은 DER 구조', tool: 'asn1-parse', inputs: '30 09 02 01 01 13 04 61 62 63 64',
    output: "SEQUENCE\n  INTEGER 01\n  PrintableString 'abcd'\n",
  },
  {
    name: 'asn1-parse: PEM 인증서를 그대로 받는다', tool: 'asn1-parse', inputs: pki.cert,
    output: /^SEQUENCE\n {2}SEQUENCE\n {4}\[0\]\n {6}INTEGER 02\n {4}INTEGER 1234\n/,
  },
  {
    name: 'asn1-parse: 콜론 구분 Hex도 허용', tool: 'asn1-parse', inputs: CERT_HEX.match(/../g).join(':'),
    output: /ObjectIdentifier SHA256withRSA \(1 2 840 113549 1 1 11\)/,
  },

  /* ---------- pem-hex ---------- */
  { name: 'pem-hex: 일치하지 않는 헤더 거부', tool: 'pem-hex', inputs: '-----BEGIN A-----\nAQ==\n-----END B-----',
    action: 'PEM → Hex', output: /^⚠ PEM/ },
  { name: 'pem-hex: 홀수 길이 Hex 거부', tool: 'pem-hex', inputs: 'aa:b', action: 'Hex → PEM', output: /^⚠ .*Hex/ },
  { name: 'pem-hex: PEM → Hex는 DER 바이트', tool: 'pem-hex', inputs: pki.cert, action: 'PEM → Hex', output: CERT_HEX },

  /* ---------- ssh-hostkey ---------- */
  {
    name: 'ssh-hostkey: ed25519 지문', tool: 'ssh-hostkey', inputs: `ssh-ed25519 ${SSH_ED25519} git@github.com`,
    kv: {
      '키 타입': 'ssh-ed25519', '비트': '256', '코멘트': 'git@github.com',
      '지문 (MD5)': ED25519_FP.md5,
      // GitHub 문서에 공개된 값
      '지문 (SHA256)': 'SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU',
      '데이터 크기': ED25519_FP.size,
    },
  },
  {
    name: 'ssh-hostkey: RSA 3072비트, 코멘트 없음', tool: 'ssh-hostkey', inputs: `ssh-rsa ${SSH_RSA}`,
    kv: {
      '키 타입': 'ssh-rsa', '비트': '3072 (모듈러스)', '코멘트': '(없음)',
      '지문 (MD5)': RSA_FP.md5,
      '지문 (SHA256)': 'SHA256:uNiVztksCsDhcc0u9e8BujQXVUpKZIDTMczCvj3tD2s',
      '데이터 크기': RSA_FP.size,
    },
  },
  { name: 'ssh-hostkey: 키 데이터가 없으면 에러', tool: 'ssh-hostkey', inputs: 'ssh-ed25519 not-a-key', htmlError: 'Base64 키 데이터를 찾을 수 없습니다.' },

  /* ---------- privkey-info ---------- */
  { name: 'privkey-info: PKCS#1 RSA 개인키', tool: 'privkey-info', inputs: pki.pkcs1Key,
    kv: { '공개키 PEM': pki.rsaPublicKey.trim() } },
  { name: 'privkey-info: OpenSSL 전통 형식의 암호화된 EC 개인키', tool: 'privkey-info', inputs: pki.encryptedEcKey,
    options: { '패스프레이즈(암호화된 키)': PKI.passphrase }, kv: { '공개키 PEM': pki.ecPublicKey.trim() } },
  { name: 'privkey-info: 잘못된 패스프레이즈', tool: 'privkey-info', inputs: pki.encryptedRsaKey,
    options: { '패스프레이즈(암호화된 키)': 'wrong' }, htmlError: /패스프레이즈를 확인/ },
  {
    name: 'privkey-info: RSA 2048 개인키', tool: 'privkey-info', inputs: pki.rsaKey,
    kv: {
      '키 타입': 'RSA', '키 크기': '2048 bit', '공개 지수 (e)': '65537',
      '모듈러스 (n)': /^[0-9a-f]{64}\.\.\.$/,
      '공개키 PEM': /^-----BEGIN PUBLIC KEY-----[\s\S]+-----END PUBLIC KEY-----$/,
    },
  },
  {
    name: 'privkey-info: EC P-256 개인키', tool: 'privkey-info', inputs: pki.ecKey,
    kv: {
      '키 타입': 'EC', '곡선': 'secp256r1',
      '공개키 (hex)': /^04[0-9a-f]{64}\.\.\.$/,
      '공개키 PEM': /^-----BEGIN PUBLIC KEY-----[\s\S]+-----END PUBLIC KEY-----$/,
    },
  },
  {
    name: 'privkey-info: 암호화된 키 + 패스프레이즈', tool: 'privkey-info',
    options: { '패스프레이즈(암호화된 키)': PKI.passphrase }, inputs: pki.encryptedRsaKey,
    kv: { '키 타입': 'RSA', '키 크기': '2048 bit' },
  },
  { name: 'privkey-info: 패스프레이즈가 없으면 에러', tool: 'privkey-info', inputs: pki.encryptedRsaKey, htmlError: /.+/ },
  // 인증서·공개키 PEM은 공개 정보만 표시한다
  {
    name: 'privkey-info: 인증서를 넣으면 공개키 정보', tool: 'privkey-info', inputs: pki.cert,
    kv: { '키 타입': 'RSA', '키 크기': '2048 bit', '공개 지수 (e)': '65537' },
  },
];

toolCases('pki', cases);

test('pkcs10-csr: RSA 개인키로 생성한 CSR을 다시 파싱하면 주체와 SAN이 유지된다', async ({ page }) => {
  await openTool(page, 'pkcs10-csr');
  const createIo = ioSection(page, 0);
  await fillInputs(createIo, [pki.rsaKey, 'DNS:test.wtools.local\nIP:127.0.0.1']);
  await setOption(createIo, '조직(O)', 'WTools Browser');
  await setOption(createIo, '일반 이름(CN)', 'test.wtools.local');
  await clickAction(createIo, 'CSR 생성');
  await expect(createIo).toHaveAttribute('aria-busy', 'false');
  const csr = await createIo.locator('textarea.out').inputValue();
  expect(csr).toMatch(/^-----BEGIN CERTIFICATE REQUEST-----[\s\S]+-----END CERTIFICATE REQUEST-----$/);

  const parseIo = ioSection(page, 1);
  await fillInputs(parseIo, csr);
  await clickAction(parseIo, 'CSR 검사');
  await expect.poll(() => kvValue(parseIo, '자체 서명')).toBe('유효');
  expect(await kvValue(parseIo, '주체 (Subject)')).toBe('/C=KR/O=WTools Browser/CN=test.wtools.local');
  expect(await kvValue(parseIo, '주체 대체 이름 (SAN)')).toBe('DNS:test.wtools.local, IP:127.0.0.1');
});

test('DSA 인증서와 서명: 변조 및 0 경계값 위조를 거부한다', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async ({ certificate, tamperedCertificate }) => {
    const { parseCertificate } = await import('/js/lib/pki/certificate.js');
    const { verifySigned } = await import('/js/lib/pki/signatures.js');
    const valid = parseCertificate(certificate);
    const tampered = parseCertificate(tamperedCertificate);
    const verify = (data, signature) => verifySigned(valid.key, valid.algorithm, data, signature);
    // FIPS 186-4는 0 < r,s < q를 요구한다. 과거 구현은 r=s=0을 받아
    // 임의 메시지의 보편 위조가 가능했다.
    return {
      algorithm: valid.sigalg,
      valid: await verify(valid.data, valid.signature),
      tampered: await verify(tampered.data, tampered.signature),
      zeroBoundary: await verify(new TextEncoder().encode('공격자가 바꾼 메시지'), Uint8Array.of(48, 6, 2, 1, 0, 2, 1, 0)),
    };
  }, {
    certificate: pki.dsaCert,
    tamperedCertificate: tamperPemSignature(pki.dsaCert, 'CERTIFICATE'),
  });

  expect(result).toEqual({
    algorithm: 'SHA256withDSA', valid: true, tampered: false, zeroBoundary: false,
  });
});

test('pkcs10-csr: 생성 결과를 CSR 파일로 다운로드한다', async ({ page }) => {
  await openTool(page, 'pkcs10-csr');
  const io = ioSection(page, 0);
  await fillInputs(io, [pki.rsaKey, 'DNS:test.wtools.local']);
  await setOption(io, '일반 이름(CN)', 'test.wtools.local');
  const result = await grabDownload(page, () => clickAction(io, 'CSR 다운로드'));
  expect(result.name).toBe('wtools-request.csr');
  expect(result.bytes.toString('utf8')).toMatch(/^-----BEGIN CERTIFICATE REQUEST-----[\s\S]+-----END CERTIFICATE REQUEST-----\n$/);
});

test('certificate-chain: 다운로드한 체인은 서버·중간·루트 순서다', async ({ page }) => {
  await openTool(page, 'certificate-chain');
  const io = ioSection(page);
  await fillInputs(io, `${pki.rootCert}\n${pki.leafCert}\n${pki.intermediateCert}`);
  await clickAction(io, '체인 검증');
  await expect(io.locator('.out-html')).toContainText('검증을 통과했습니다.');
  const result = await grabDownload(page, () => io.getByRole('button', { name: '정렬된 체인 다운로드' }).click());
  expect(result.name).toBe('certificate-chain.pem');
  const blocks = result.bytes.toString('utf8').match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g);
  expect(blocks).toEqual([pki.leafCert.trim(), pki.intermediateCert.trim(), pki.rootCert.trim()]);
});

test('certificate-chain: 신뢰 앵커·호스트명·로컬 CRL을 함께 판정한다', async ({ page }) => {
  await openTool(page, 'certificate-chain');
  const io = ioSection(page);
  const notice = page.locator('.external-request-notice');
  await expect(notice).toContainText('온라인 AIA·OCSP·CRL 확인');
  await expect(notice).toContainText('체인 검증”은 입력한 인증서 내용을 외부 서버로 전송하지 않습니다');
  await fillInputs(io, [
    `${pki.leafCert}\n${pki.intermediateCert}`,
    pki.rootCert,
    PKI.san[0],
    pki.cleanCrl,
  ]);
  await clickAction(io, '체인 검증');
  await expect(io.locator('.out-html')).toContainText('제공한 신뢰 앵커까지 암호학적으로 연결되었습니다.');
  await expect(io.locator('.out-html')).toContainText(`호스트 ${PKI.san[0]}이(가) 인증서 이름과 일치합니다.`);
  await expect(io.locator('.out-html')).toContainText('로컬 CRL: 폐기되지 않음');
});

test('certificate-chain: 호스트명 불일치와 로컬 CRL 폐기를 실패로 판정한다', async ({ page }) => {
  await openTool(page, 'certificate-chain');
  const io = ioSection(page);
  await fillInputs(io, [
    `${pki.leafCert}\n${pki.intermediateCert}`,
    pki.rootCert,
    'wrong.wtools.local',
    pki.revokedCrl,
  ]);
  await clickAction(io, '체인 검증');
  await expect(io.locator('.out-html')).toContainText('호스트 wrong.wtools.local이(가) 인증서 이름과 일치하지 않습니다');
  await expect(io.locator('.out-html')).toContainText('로컬 CRL: 폐기됨');
  await expect(io.locator('.out-html')).toContainText('폐기된 것으로 기록되어 있습니다.');
});

test('certificate-chain: OCSP 응답의 발급자 키 해시와 일련번호가 모두 일치해야 한다', async ({ page }) => {
  await page.goto('/');
  const results = await page.evaluate(async ({ leaf, parent, response }) => {
    const { parseCertificate } = await import('/js/lib/pki/certificate.js');
    const { ocspRequest, verifyOcsp } = await import('/js/lib/pki/revocation.js');
    const ca = parseCertificate(parent);
    const request = await ocspRequest(parseCertificate(leaf), ca);
    const check = overrides => verifyOcsp(Uint8Array.from(response), ca, { ...request, ...overrides })
      .catch(error => error.message);
    return Promise.all([check({}), check({ key: new Uint8Array(20) }), check({ serial: ca.serialDer })]);
  }, { leaf: pki.leafCert, parent: pki.intermediateCert, response: [...pki.ocspGood] });
  expect(results).toEqual(['good', expect.stringContaining('CertID'), expect.stringContaining('CertID')]);
});

test('certificate-chain: 명시적 온라인 검사로 AIA 체인을 보완하고 서명된 OCSP·CRL을 확인한다', async ({ page }) => {
  let ocspRequest;
  await page.route('https://status.wtools.test/**', async (route) => {
    const url = route.request().url();
    const headers = { 'Access-Control-Allow-Origin': '*' };
    if (url.endsWith('/intermediate.der'))
      return route.fulfill({ status: 200, headers, contentType: 'application/pkix-cert', body: pki.intermediateDer });
    if (url.endsWith('/ocsp')) {
      ocspRequest = route.request().postDataBuffer();
      return route.fulfill({ status: 200, headers, contentType: 'application/ocsp-response', body: pki.ocspGood });
    }
    if (url.endsWith('.crl'))
      return route.fulfill({ status: 200, headers, contentType: 'application/pkix-crl', body: Buffer.from(pki.cleanCrl) });
    return route.fulfill({ status: 404, headers, body: 'not found' });
  });
  await openTool(page, 'certificate-chain');
  const io = ioSection(page);
  await fillInputs(io, [pki.leafCert, pki.rootCert, PKI.san[0], '']);
  await clickAction(io, '온라인 AIA·OCSP·CRL 확인');
  await expect(io).toHaveAttribute('aria-busy', 'false');
  await expect(io.locator('.out-html')).toContainText('AIA 중간 인증서');
  await expect(io.locator('.out-html')).toContainText('OCSP: 폐기되지 않음');
  expect(ocspRequest).toEqual(pki.ocspRequest);
  await expect(io.locator('.out-html')).toContainText('온라인 CRL: 폐기되지 않음');
  await expect(io.locator('.out-html')).toContainText('제공한 신뢰 앵커까지 암호학적으로 연결되었습니다.');
});

for (const contentLength of [null, '1']) {
  test(`certificate-chain: 크기 헤더가 ${contentLength === null ? '없는' : '작게 표시된'} 과대 응답은 수신 중 취소한다`, async ({ page }) => {
    await page.addInitScript((declared) => {
      const original = globalThis.fetch;
      globalThis.pkiResponseStreams = [];
      globalThis.fetch = async (...args) => {
        if (!String(args[0]).startsWith('https://status.wtools.test/')) return original(...args);
        const state = { chunks: 0, canceled: false };
        globalThis.pkiResponseStreams.push(state);
        return new Response(new ReadableStream({
          pull(controller) {
            controller.enqueue(new Uint8Array(1024 * 1024));
            if (++state.chunks === 8) controller.close();
          },
          cancel() { state.canceled = true; },
        }), { headers: declared === null ? {} : { 'Content-Length': declared } });
      };
    }, contentLength);
    await openTool(page, 'certificate-chain');
    const io = ioSection(page);
    await fillInputs(io, [pki.leafCert, pki.rootCert, '', '']);
    await clickAction(io, '온라인 AIA·OCSP·CRL 확인');
    await expect(io).toHaveAttribute('aria-busy', 'false');
    await expect(io.locator('.out-html')).toContainText('응답이 4 MiB 제한을 넘습니다');
    const streams = await page.evaluate(() => globalThis.pkiResponseStreams);
    expect(streams.length).toBeGreaterThan(0);
    for (const stream of streams) {
      expect(stream.canceled).toBe(true);
      // ReadableStream may prefetch one chunk beyond the one that crosses the cap.
      expect(stream.chunks).toBeLessThanOrEqual(6);
    }
  });
}

test('certificate-chain: 서명된 OCSP 폐기 응답을 실패로 판정한다', async ({ page }) => {
  await page.route('https://status.wtools.test/**', async (route) => {
    const headers = { 'Access-Control-Allow-Origin': '*' };
    if (route.request().url().endsWith('/ocsp'))
      return route.fulfill({ status: 200, headers, contentType: 'application/ocsp-response', body: pki.ocspRevoked });
    return route.fulfill({ status: 200, headers, contentType: 'application/pkix-crl', body: Buffer.from(pki.cleanCrl) });
  });
  await openTool(page, 'certificate-chain');
  const io = ioSection(page);
  await fillInputs(io, [`${pki.leafCert}\n${pki.intermediateCert}\n${pki.rootCert}`, pki.rootCert, '', '']);
  await clickAction(io, '온라인 AIA·OCSP·CRL 확인');
  await expect(io).toHaveAttribute('aria-busy', 'false');
  await expect(io.locator('.out-html')).toContainText('OCSP: 폐기됨');
  await expect(io.locator('.out-html')).toContainText('인증서가 OCSP에서 폐기된 것으로 응답되었습니다.');
});

/* ---------- pem-hex 왕복 ---------- */

test('pem-hex: PEM → Hex → PEM 왕복', async ({ page }) => {
  await openTool(page, 'pem-hex');
  const io = ioSection(page);
  const out = io.locator('textarea.out');

  await fillInputs(io, pki.cert);
  await clickAction(io, 'PEM → Hex');
  await expect(out).toHaveValue(CERT_HEX);

  await fillInputs(io, await out.inputValue());
  await clickAction(io, 'Hex → PEM');
  await expect(out).toHaveValue(/^-----BEGIN CERTIFICATE-----/);
  expect((await out.inputValue()).replace(/\s/g, '')).toBe(pki.cert.replace(/\s/g, ''));
});

test('pem-hex: PEM 헤더 옵션', async ({ page }) => {
  await openTool(page, 'pem-hex');
  const io = ioSection(page);
  await setOption(io, 'PEM 헤더', 'PUBLIC KEY');
  await fillInputs(io, CERT_HEX);
  await clickAction(io, 'Hex → PEM');
  await expect(io.locator('textarea.out')).toHaveValue(/^-----BEGIN PUBLIC KEY-----[\s\S]+-----END PUBLIC KEY-----\s*$/);
});

/* ---------- privkey-info: 개인키에서 뽑은 공개키가 인증서의 공개키와 같은지 ---------- */

test('privkey-info: 뽑아낸 공개키 PEM이 X.509 공개키와 같다', async ({ page }) => {
  await openTool(page, 'privkey-info');
  const io = ioSection(page);
  await fillInputs(io, pki.rsaKey);
  await expect.poll(() => kvValue(io, '키 타입')).toBe('RSA');
  const pubPem = await kvValue(io, '공개키 PEM');

  // 같은 공개키를 pem-hex로 DER로 바꾸면 인증서 안의 SPKI 바이트와 일치해야 한다
  await openTool(page, 'pem-hex');
  const pemIo = ioSection(page);
  await fillInputs(pemIo, pubPem);
  await clickAction(pemIo, 'PEM → Hex');
  await expect(pemIo.locator('textarea.out')).toHaveValue(/^[0-9a-f]+$/);
  const spkiHex = await pemIo.locator('textarea.out').inputValue();
  expect(CERT_HEX).toContain(spkiHex);
});

/* ---------- jwk-pem: PEM ↔ JWK 왕복 ----------
   변환이 정확한지는 "돌아온 PEM이 원본과 바이트 단위로 같은가"로 본다. */

const jwkText = (io) => io.locator('.out-html pre').textContent();

for (const [label, pem, kind] of [['EC P-256', 'ecPkcs8Key', 'EC / P-256'], ['RSA 2048', 'rsaKey', 'RSA']]) {
  test(`jwk-pem: ${label} 개인키 PEM → JWK → PEM 왕복`, async ({ page }) => {
    await openTool(page, 'jwk-pem');
    const io = ioSection(page);

    await fillInputs(io, pki[pem]);
    await clickAction(io, 'PEM → JWK');
    await expect.poll(() => kvValue(io, '키 종류')).toBe(kind);
    expect(await kvValue(io, 'PEM 종류')).toBe('PRIVATE KEY');
    expect(await kvValue(io, '지문 (kid)')).toMatch(/^[\w-]{43}$/);

    const jwk = JSON.parse(await jwkText(io));
    expect(jwk.d).toBeTruthy();
    expect(jwk.key_ops).toBeUndefined();

    await fillInputs(io, JSON.stringify(jwk));
    await clickAction(io, 'JWK → PEM');
    await expect.poll(() => kvValue(io, 'PEM 종류')).toBe('PRIVATE KEY');
    expect((await jwkText(io)).replace(/\s/g, '')).toBe(pki[pem].replace(/\s/g, ''));
  });
}

test('jwk-pem: 지문(kid)은 RFC 7638 벡터와 일치한다', async ({ page }) => {
  await openTool(page, 'jwk-pem');
  const io = ioSection(page);
  // RFC 7638 §3.1의 예시 키. 지문은 규격에 값까지 명시되어 있다.
  const rfcJwk = {
    kty: 'RSA',
    n: '0vx7agoebGcQSuuPiLJXZptN9nndrQmbXEps2aiAFbWhM78LhWx4cbbfAAtVT86zwu1RK7aPFFxuhDR1L6tSoc_BJECPebWKRXjBZCiFV4n3okn'
      + 'jhMstn64tZ_2W-5JsGY4Hc5n9yBXArwl93lqt7_RN5w6Cf0h4QyQ5v-65YGjQR0_FDW2QvzqY368QQMicAtaSqzs8KJZgnYb9c7d0zgdAZHzu6qM'
      + 'QvRL5hajrn1n91CbOpbISD08qNLyrdkt-bFTWhAI4vMQFh6WeZu0fM4lFd2NcRwr3XPksINHaQ-G_xBniIqbw0Ls1jF44-csFCur-kEgU8awapJz'
      + 'KnqDKgw',
    e: 'AQAB', alg: 'RS256', kid: '2011-04-29',
  };
  await fillInputs(io, JSON.stringify(rfcJwk));
  await clickAction(io, 'JWK → PEM');
  await expect.poll(() => kvValue(io, '지문 (kid)')).toBe('NzbLsXh8uDCcd-6MNwXF4W_7noWXFZAfHkxZsRGC9Xs');
  expect(await jwkText(io)).toMatch(/^-----BEGIN PUBLIC KEY-----[\s\S]+-----END PUBLIC KEY-----$/);
});

test('jwk-pem: Ed25519 JWK → PEM (RFC 8037 벡터)', async ({ page }) => {
  await openTool(page, 'jwk-pem');
  const io = ioSection(page);
  await fillInputs(io, JSON.stringify({ kty: 'OKP', crv: 'Ed25519', x: '11qYAYKxCrfVS_7TyWQHOg7hcvPapiMlrwIaaPcHURo' }));
  await clickAction(io, 'JWK → PEM');
  await expect.poll(() => kvValue(io, '키 종류')).toBe('OKP / Ed25519');
  expect(await kvValue(io, '지문 (kid)')).toBe('kPrK_qmxVWaYVA9wwBF6Iuo3vVzz7TxHCTwXBygrS4k');
  // Ed25519 SPKI는 12바이트 접두사 + 32바이트 공개키로 길이가 고정이다.
  const der = pemToDer(await jwkText(io));
  expect(der.length).toBe(44);
  expect(der.subarray(0, 12).toString('hex')).toBe('302a300506032b6570032100');
});

test('jwk-pem: SEC1 EC 개인키는 변환 방법을 안내한다', async ({ page }) => {
  await openTool(page, 'jwk-pem');
  const io = ioSection(page);
  await fillInputs(io, pki.ecKey); // ecparam이 만든 BEGIN EC PRIVATE KEY
  await clickAction(io, 'PEM → JWK');
  await expect(io.locator('.out-html .error')).toContainText('SEC1 형식은 지원하지 않습니다');
  await expect(io.locator('.out-html .error')).toContainText('openssl pkcs8 -topk8');
});

test('jwk-pem: JWK Set을 넣으면 안내한다', async ({ page }) => {
  await openTool(page, 'jwk-pem');
  const io = ioSection(page);
  await fillInputs(io, '{"keys":[]}');
  await clickAction(io, 'JWK → PEM');
  await expect(io.locator('.out-html .error')).toHaveText('JWK Set(keys 배열)이 아니라 키 하나를 입력하세요.');
});

test('pkcs10-csr: 암호화된 EC 키로 만든 요청을 OpenSSL이 검증한다', async ({ page }) => {
  await openTool(page, 'pkcs10-csr');
  const io = ioSection(page);
  await setOption(io, '키 패스프레이즈', PKI.passphrase);
  await setOption(io, '조직(O)', '한글 조직');
  await fillInputs(io, [pki.encryptedEcKey, 'IP:2001:db8::1\nEMAIL:local@example.com']);
  await clickAction(io, 'CSR 생성');
  const result = io.locator('textarea.out');
  await expect(result).toHaveValue(/^-----BEGIN CERTIFICATE REQUEST-----/);
  const input = await result.inputValue();
  const verified = spawnSync('openssl', ['req', '-verify', '-noout', '-pubkey'], { input, encoding: 'utf8' });
  expect(verified.status).toBe(0);
  // OpenSSL 3 prints the verdict to stderr, OpenSSL 4 to stdout.
  expect(verified.stdout + verified.stderr).toMatch(/verify OK/i);
  expect(verified.stdout).toContain(pki.ecPublicKey.trim());
  const inspect = ioSection(page, 1);
  await fillInputs(inspect, input);
  await clickAction(inspect, 'CSR 검사');
  await expect(inspect.locator('.kv')).toContainText('한글 조직');
  await expect(inspect.locator('.kv')).toContainText('IP:2001:db8::1, EMAIL:local@example.com');
});

test('certificate-chain: 로컬 검증에는 네트워크 요청이 없고 온라인 조회는 취소·화면 이탈 시 중단된다', async ({ page }) => {
  await page.addInitScript(() => {
    const original = globalThis.fetch;
    globalThis.requests = [];
    globalThis.fetch = (addr, opts) => {
      if (!String(addr).startsWith('https://status.wtools.test/')) return original(addr, opts);
      const state = { aborted: false };
      globalThis.requests.push(state);
      return new Promise((resolve, reject) => opts.signal.addEventListener('abort', () => {
        state.aborted = true;
        reject(new DOMException('취소', 'AbortError'));
      }));
    };
  });
  await openTool(page, 'certificate-chain');
  const io = ioSection(page);
  await fillInputs(io, [pki.leafCert, pki.rootCert, '', '']);
  await clickAction(io, '체인 검증');
  await expect(io.locator('.out-html')).toContainText('신뢰 앵커');
  const requests = () => page.evaluate(() => globalThis.requests.map(r => r.aborted));
  expect(await requests()).toEqual([]);
  await clickAction(io, '온라인 AIA·OCSP·CRL 확인');
  await expect.poll(requests).toEqual([false]);
  await io.getByRole('button', { name: '취소', exact: true }).click();
  await expect.poll(requests).toEqual([true]);
  await clickAction(io, '온라인 AIA·OCSP·CRL 확인');
  await expect.poll(requests).toEqual([true, false]);
  await page.evaluate(() => { location.hash = '#/'; });
  await expect.poll(requests).toEqual([true, true]);
});

test('asn1-parse: 깊이·크기 제한과 잘린 입력을 검사하고 정상 작업을 재개한다', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(async () => {
    const { der, seq, tlv, MAX_DER } = await import('/js/lib/pki/der.js');
    const { runPki } = await import('/js/lib/pki/client.js');
    let nested = Uint8Array.of(5, 0);
    for (let i = 0; i < 33; i++) nested = seq(nested);
    const rejected = (bytes) => {
      try { der(bytes); return false; } catch (err) { return /[가-힣]/.test(err.message); }
    };
    const input = seq(Uint8Array.of(4, 0x81, 128, ...new Uint8Array(128)));
    const max = tlv(4, new Uint8Array(MAX_DER - 5));
    const fields = new Uint8Array(240000);
    for (let i = 0; i < fields.length; i += 2) fields[i] = 5;
    const errors = [rejected(nested), rejected(new Uint8Array(MAX_DER + 1)), rejected(seq(fields))];
    for (let i = 0; i < input.length; i++) errors.push(rejected(input.subarray(0, i)));
    const controller = new AbortController();
    const pending = runPki('dump', { text: '020101' }, controller.signal);
    controller.abort();
    return [der(max).raw.length === MAX_DER, errors.every(Boolean), await pending.catch(e => e.name),
      await runPki('dump', { text: '020101' })];
  });
  expect(result).toEqual([true, true, 'AbortError', 'INTEGER 01\n']);
});

test.describe('공개키 모듈 첫 로드 실패', () => {
  // A failed module request is intentional. Check that a fresh Worker can retry.
  test.use({ allowConsoleErrors: ['Failed to load resource'] });
  for (const file of ['client.js', 'certificate.js']) {
    test(`x509-parse: ${file} 로드 실패 후 다시 시도`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium' && file === 'certificate.js', '다른 엔진에서는 Worker의 모듈 요청을 가로챌 수 없습니다.');
      const blocked = '**/js/lib/pki/' + file + '*';
      await page.route(blocked, route => route.abort());
      await openTool(page, 'x509-parse');
      const io = ioSection(page);
      await fillInputs(io, pki.cert);
      await expect(io.locator('.out-html .error')).toContainText('연결을 확인하고 다시 시도하세요.');
      await page.unroute(blocked);
      await clickAction(io, '다시 시도');
      await expect.poll(() => kvValue(io, '시리얼 번호')).toBe(PKI.serialHex);
    });
  }
});

test('jwk-pem: Ed25519 개인키에서 공개키와 지문을 복원한다', async ({ page }) => {
  const { privatePem, publicPem, jwk } = makeEd25519();
  const { crv, kty, x } = jwk;
  const kid = createHash('sha256').update(JSON.stringify({ crv, kty, x })).digest('base64url');
  await openTool(page, 'jwk-pem');
  const io = ioSection(page);
  for (const [pem, expected] of [[privatePem, jwk], [publicPem, { crv, kty, x }]]) {
    await fillInputs(io, pem);
    await clickAction(io, 'PEM → JWK');
    const output = io.locator('pre[data-transfer-key]');
    await expect(output).toContainText(kid);
    expect(JSON.parse(await output.textContent())).toEqual({ ...expected, kid });
    await fillInputs(io, JSON.stringify(expected));
    await clickAction(io, 'JWK → PEM');
    await expect(output).toHaveText(pem);
  }
  await fillInputs(io, JSON.stringify({ ...jwk, x: makeEd25519().jwk.x }));
  await clickAction(io, 'JWK → PEM');
  await expect(io.locator('.out-html .error')).toContainText('일치하지 않습니다');
  await expect(io.locator('.out-html .error')).not.toContainText(jwk.d);
  await fillInputs(io, JSON.stringify({ crv, kty, d: jwk.d }));
  await clickAction(io, 'JWK → PEM');
  await expect(io.locator('pre[data-transfer-key]')).toHaveText(privatePem);
  await expect.poll(() => kvValue(io, '지문 (kid)')).toBe(kid);
  for (const invalid of [x.slice(0, -1), x.slice(0, -1) + 'B', 42]) {
    await fillInputs(io, JSON.stringify({ crv, kty, x: invalid }));
    await clickAction(io, 'JWK → PEM');
    await expect(io.locator('.out-html .error')).toContainText('Base64url');
  }
});
