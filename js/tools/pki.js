// 공개키 / 인증서
import { tool, makeIO, h, kvTable, strToBytes, bytesToHex, hexToBytes, bytesToStr, bytesToB64, b64ToBytes, concatBytes, loadScript, LIB, requireFeature, download } from '../core.js';

import { runPki, digestBytes } from '../lib/crypto/worker-client.js';

const CAT = '공개키 / 인증서';

function formatCertificateTime(date) {
  return date.toISOString().replace('T', ' ').replace('.000Z', ' UTC');
}

async function publicKeyFingerprint(spkiHex) {
  requireFeature('webcrypto', globalThis.crypto?.subtle);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', hexToBytes(spkiHex)));
  return bytesToHex(digest).match(/.{2}/g).join(':');
}

function formatGeneralNames(names) {
  return names.map((name) => {
    if (name.dns) return `DNS:${name.dns}`;
    if (name.ip) return `IP:${name.ip}`;
    if (name.rfc822) return `EMAIL:${name.rfc822}`;
    if (name.uri) return `URI:${name.uri}`;
    return JSON.stringify(name);
  }).join(', ') || '(없음)';
}

function validateDnValue(label, value) {
  const trimmed = value.trim();
  if (/[\/\0\r\n]/.test(trimmed)) throw new Error(`${label}에는 슬래시나 줄바꿈을 사용할 수 없습니다.`);
  return trimmed;
}

function parseRequestedSans(text) {
  if (text.length > 1024 * 1024) throw new Error('SAN 입력은 1,048,576자 이하여야 합니다.');
  const result = [];
  for (const [index, raw] of text.split(/\r?\n/).entries()) {
    const value = raw.trim();
    if (!value) continue;
    if (result.length >= 1024) throw new Error('SAN은 최대 1024개입니다.');
    const match = value.match(/^(DNS|IP|EMAIL):(.+)$/i);
    const type = match ? match[1].toUpperCase() : 'DNS';
    const name = (match ? match[2] : value).trim();
    if (!name || /[\0\r\n]/.test(name)) throw new Error(`SAN ${index + 1}행의 값을 확인하세요.`);
    if (type === 'DNS') {
      if (!/^(?:\*\.)?(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(name))
        throw new Error(`SAN ${index + 1}행의 DNS 이름이 올바르지 않습니다. 국제화 도메인은 Punycode로 입력하세요.`);
      result.push({ dns: name });
    } else if (type === 'IP') {
      result.push({ ip: name });
    } else {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name)) throw new Error(`SAN ${index + 1}행의 이메일 주소가 올바르지 않습니다.`);
      result.push({ rfc822: name });
    }
  }
  return result;
}

function networkUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error(`인증서의 네트워크 주소가 올바르지 않습니다: ${value}`); }
  if (!['http:', 'https:'].includes(url.protocol))
    throw new Error(`HTTP(S)가 아닌 인증서 네트워크 주소는 요청하지 않습니다: ${value}`);
  return url.href;
}

async function fetchCertificateResource(url, options, signal) {
  const href = networkUrl(url);
  let response;
  try { response = await fetch(href, { ...options, mode: 'cors', credentials: 'omit', signal }); }
  catch (error) {
    if (signal?.aborted) throw error;
    throw new Error(`요청에 실패했습니다(CORS 또는 연결 상태 확인): ${href}`);
  }
  if (!response.ok) throw new Error(`HTTP ${response.status} 응답을 받았습니다: ${href}`);
  const limit = 4 * 1024 * 1024;
  const tooLarge = () => new Error(`응답이 4 MiB 제한을 넘습니다: ${href}`);
  const declared = Number(response.headers.get('content-length'));
  if (declared > limit) {
    await response.body?.cancel().catch(() => {});
    throw tooLarge();
  }
  if (!response.body) return { bytes: new Uint8Array(), href };
  const reader = response.body.getReader(), chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value.length > limit - length) throw tooLarge();
      chunks.push(value);
      length += value.length;
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return { bytes, href };
}

tool({
  id: 'x509-parse', cat: CAT, name: 'X.509 인증서 파싱',
  desc: 'PEM 인증서를 파싱해 주체, 발급자, 유효기간, 확장 등을 표시합니다.',
  keywords: 'x509 certificate ssl tls pem parse',
  transfer: { inputs: [{ id: 'input', label: 'PEM 인증서', accepts: ['pem'] }] },
  render(root) {
    makeIO(root, {
      inputs: [{ id: 'input', label: 'PEM 인증서', rows: 12, placeholder: '-----BEGIN CERTIFICATE-----' }],
      outputHTML: true, cancelable: true, retryable: true,
      async process(text, _options, _action, signal) {
        if (!text.trim()) return '';
        const x = await runPki('certificate', { pem: text.trim() }, signal);
        const rows = [
          ['버전', 'v' + x.version],
          ['시리얼 번호', x.serial],
          ['주체 (Subject)', x.subject],
          ['발급자 (Issuer)', x.issuer],
          ['유효 시작', formatCertificateTime(x.notBefore)],
          ['유효 만료', formatCertificateTime(x.notAfter)],
          ['서명 알고리즘', x.sigalg],
          ['공개키 알고리즘', x.type],
        ];
        if (x.sans.length) rows.push(['주체 대체 이름 (SAN)', x.sans.map(a => Object.values(a).join(':')).join(', ')]);
        if (x.keyUsage) rows.push(['키 사용 (Key Usage)', x.keyUsage]);
        const box = h('div', null, kvTable(rows));
        // 만료 검사
        const now = new Date();
        const expDate = x.notAfter;
        if (expDate) {
          const days = Math.round((expDate - now) / 86400000);
          box.append(h('p', { style: { fontWeight: 700, color: days < 0 ? 'var(--danger)' : days < 30 ? '#d97706' : 'var(--ok)' } },
            days < 0 ? `⚠ 만료됨 (${-days}일 전)` : `유효 (만료까지 ${days}일)`));
        }
        return box;
      },
    });
  },
});

tool({
  id: 'pkcs10-csr', cat: CAT, name: 'PKCS#10 CSR 생성 / 파싱',
  desc: '개인키로 인증서 서명 요청(CSR)을 만들거나 CSR의 주체, SAN, 공개키와 자체 서명을 검사합니다.',
  keywords: 'pkcs10 csr certificate signing request create parse san 인증서 서명 요청',
  transfer: {
    inputs: [
      { id: 'privateKey', label: '개인키 PEM', accepts: ['pem'] },
      { id: 'csr', label: 'CSR PEM', accepts: ['pem'] },
    ],
    outputs: [{ id: 'csr', label: 'CSR PEM', type: 'pem' }],
  },
  render(root) {
    root.append(h('h3', null, 'CSR 생성'));
    makeIO(root, {
      inputs: [
        { id: 'privateKey', label: '개인키 PEM (RSA 또는 EC)', rows: 10, placeholder: '-----BEGIN PRIVATE KEY-----' },
        { id: 'sans', label: '주체 대체 이름 (한 줄에 하나, DNS:/IP:/EMAIL: 접두사)', rows: 4, value: 'DNS:example.com\nDNS:www.example.com' },
      ],
      options: [
        { id: 'pass', label: '키 패스프레이즈', type: 'password', size: 150 },
        { id: 'country', label: '국가(C)', type: 'text', size: 60, value: 'KR' },
        { id: 'state', label: '시/도(ST)', type: 'text', size: 100 },
        { id: 'locality', label: '도시(L)', type: 'text', size: 100 },
        { id: 'org', label: '조직(O)', type: 'text', size: 130, value: 'W-Tools' },
        { id: 'unit', label: '부서(OU)', type: 'text', size: 110 },
        { id: 'commonName', label: '일반 이름(CN)', type: 'text', size: 160, value: 'example.com' },
      ],
      actions: [{ id: 'create', label: 'CSR 생성' }, { id: 'download', label: 'CSR 다운로드', primary: false }],
      autorun: false,
      outputRows: 12,
      transferOutput: 'csr', cancelable: true,
      async process(values, options, action, signal) {
        if (!values.privateKey.trim()) throw new Error('CSR에 서명할 개인키 PEM을 입력하세요.');
        const sans = parseRequestedSans(values.sans);
        const fields = [
          ['C', '국가(C)', options.country], ['ST', '시/도(ST)', options.state],
          ['L', '도시(L)', options.locality], ['O', '조직(O)', options.org],
          ['OU', '부서(OU)', options.unit], ['CN', '일반 이름(CN)', options.commonName],
        ].map(([type, label, value]) => [type, validateDnValue(label, value)]).filter(([, value]) => value);
        const country = fields.find(([type]) => type === 'C')?.[1];
        if (country && !/^[A-Za-z]{2}$/.test(country)) throw new Error('국가(C)는 ISO 3166-1 두 글자 코드로 입력하세요.');
        if (!fields.some(([type]) => type === 'CN') && !sans.length)
          throw new Error('일반 이름(CN)이나 SAN을 하나 이상 입력하세요.');
        const csr = await runPki('createCsr', { pem: values.privateKey.trim(), pass: options.pass, fields, sans }, signal);
        if (signal.aborted) return '';
        if (action === 'download') download('wtools-request.csr', csr + '\n', 'application/pkcs10;charset=utf-8');
        return csr;
      },
      note: 'RSA 2048비트 이상 또는 EC P-256·P-384·P-521 키를 지원합니다. 개인키와 패스프레이즈는 브라우저 안에서만 사용됩니다. 국제화 도메인은 Punycode로 입력하고, 발급 기관에 제출하기 전에 아래 파싱 검사로 요청 내용을 다시 확인하세요.',
    });

    root.append(h('h3', null, 'CSR 파싱 및 자체 서명 검사'));
    makeIO(root, {
      inputs: [{ id: 'csr', label: 'CSR PEM', rows: 10, placeholder: '-----BEGIN CERTIFICATE REQUEST-----' }],
      actions: [{ id: 'parse', label: 'CSR 검사' }],
      autorun: false,
      outputHTML: true, cancelable: true,
      async process(text, _options, _action, signal) {
        if (!text.trim()) throw new Error('CSR PEM을 입력하세요.');
        const param = await runPki('parseCsr', { pem: text.trim() }, signal);
        const { valid, key: details } = param;
        const fingerprint = await publicKeyFingerprint(details.spki);
        const warnings = [];
        if (details.algorithm === 'RSA' && details.size < 2048) warnings.push('RSA 키가 2048비트보다 작습니다.');
        if (/sha1/i.test(param.sigalg || '')) warnings.push('SHA-1 서명 알고리즘이 사용되었습니다.');
        const box = h('div', null, kvTable([
          ['주체 (Subject)', param.subject || '(비어 있음)'],
          ['주체 대체 이름 (SAN)', formatGeneralNames(param.sans)],
          ['공개키', `${details.algorithm} / ${details.detail}`],
          ['서명 알고리즘', param.sigalg || '알 수 없음'],
          ['공개키 SHA-256', fingerprint],
          ['자체 서명', valid ? '유효' : '유효하지 않음'],
        ]));
        box.append(h('p', {
          style: { fontWeight: 700, color: valid ? 'var(--ok)' : 'var(--danger)' },
        }, valid ? 'CSR 자체 서명이 유효합니다.' : '⚠ CSR 자체 서명이 유효하지 않습니다. 내용이 변조되었을 수 있습니다.'));
        if (warnings.length) box.append(h('p', { class: 'note' }, `주의: ${warnings.join(' ')}`));
        return box;
      },
      note: '자체 서명 검사는 CSR의 공개키와 요청 내용이 서로 맞는지 확인합니다. 인증 기관이 요청을 승인했거나 도메인 소유권을 확인했다는 뜻은 아닙니다.',
    });
  },
});

tool({
  id: 'key-cert-match', cat: CAT, name: '키·CSR·인증서 일치 확인',
  desc: '개인키나 공개키, CSR, X.509 인증서에서 공개키를 추출해 같은 키 쌍인지 비교합니다.',
  keywords: 'private public key csr certificate match spki fingerprint modulus 키 인증서 일치',
  transfer: {
    inputs: [
      { id: 'key', label: '개인키 또는 공개키', accepts: ['pem'] },
      { id: 'csr', label: 'CSR', accepts: ['pem'] },
      { id: 'certificate', label: '인증서', accepts: ['pem'] },
    ],
  },
  render(root) {
    makeIO(root, {
      inputs: [
        { id: 'key', label: '개인키 또는 공개키 PEM (선택)', rows: 8, placeholder: '-----BEGIN PRIVATE KEY----- 또는 -----BEGIN PUBLIC KEY-----' },
        { id: 'csr', label: 'CSR PEM (선택)', rows: 7, placeholder: '-----BEGIN CERTIFICATE REQUEST-----' },
        { id: 'certificate', label: 'X.509 인증서 PEM (선택)', rows: 8, placeholder: '-----BEGIN CERTIFICATE-----' },
      ],
      options: [{ id: 'pass', label: '키 패스프레이즈', type: 'password', size: 170 }],
      actions: [{ id: 'compare', label: '공개키 비교' }],
      autorun: false,
      outputHTML: true, cancelable: true,
      async process(values, options, _action, signal) {
        const supplied = [values.key, values.csr, values.certificate].filter(value => value.trim()).length;
        if (supplied < 2) throw new Error('비교할 키, CSR, 인증서 중 두 개 이상을 입력하세요.');
        const records = [], issues = [];
        if (values.key.trim()) {
          const details = await runPki('key', { pem: values.key.trim(), pass: options.pass }, signal);
          records.push({ label: details.isPrivate ? '개인키' : '공개키', details, spki: details.spki });
        }
        if (values.csr.trim()) {
          const { valid, key } = await runPki('parseCsr', { pem: values.csr.trim() }, signal);
          if (!valid) issues.push('CSR 자체 서명이 유효하지 않습니다.');
          records.push({ label: 'CSR', details: key, spki: key.spki });
        }
        if (values.certificate.trim()) {
          const details = await runPki('certificateKey', { pem: values.certificate.trim() }, signal);
          records.push({ label: '인증서', details, spki: details.spki });
        }
        for (const record of records) record.fingerprint = await publicKeyFingerprint(record.spki);
        const matches = records.every((record) => record.spki === records[0].spki);
        const valid = matches && !issues.length;
        return h('div', null,
          h('p', { style: { fontWeight: 700, color: valid ? 'var(--ok)' : 'var(--danger)' } },
            valid ? '모든 입력의 공개키가 일치합니다.' : matches ? '공개키는 일치하지만 입력 검증에 실패했습니다.' : '⚠ 공개키가 일치하지 않습니다.'),
          issues.length ? h('p', { class: 'error' }, issues.join(' ')) : null,
          h('table', { class: 'grid' },
            h('thead', null, h('tr', null,
              ['입력', '공개키', 'SHA-256 지문', '비교'].map((label) => h('th', { scope: 'col' }, label)))),
            h('tbody', null, records.map((record) => h('tr', null,
              h('td', { 'data-label': '입력' }, record.label),
              h('td', { 'data-label': '공개키' }, `${record.details.algorithm} / ${record.details.detail}`),
              h('td', { class: 'mono', 'data-label': 'SHA-256 지문' }, record.fingerprint),
              h('td', { 'data-label': '비교' }, record.spki === records[0].spki ? '기준과 일치' : '불일치'))))));
      },
      note: 'PEM 줄바꿈이나 헤더가 달라도 같은 공개키인지 확인할 수 있습니다. 개인키와 패스프레이즈는 외부로 전송되지 않습니다.',
    });
  },
});

tool({
  id: 'certificate-chain', cat: CAT, name: '인증서 체인 / 신뢰 검증',
  desc: 'X.509 체인을 정렬하고 신뢰 앵커·호스트명·제약·서명·CRL과 선택적 AIA/OCSP 상태를 검사합니다.',
  keywords: 'x509 certificate chain trust verify hostname root intermediate aia ocsp crl revocation 인증서 신뢰 검증',
  externalRequest: {
    service: '인증서에 기록된 AIA·OCSP·CRL HTTP(S) 서버',
    sends: 'AIA·CRL 조회 요청, OCSP 인증서 식별 정보 및 일반적인 접속 정보(IP 등)',
    privacy: '“체인 검증”은 입력한 인증서 내용을 외부 서버로 전송하지 않습니다. 민감한 사설 인증서는 온라인 확인 전에 인증서에 기록된 대상 주소를 확인하세요.',
    cors: true,
    action: '“온라인 AIA·OCSP·CRL 확인” 버튼',
  },
  transfer: {
    inputs: [
      { id: 'chain', label: '인증서 체인 PEM', accepts: ['pem'] },
      { id: 'anchors', label: '신뢰 앵커 PEM', accepts: ['pem'] },
    ],
  },
  render(root) {
    makeIO(root, {
      inputs: [
        { id: 'chain', label: '서버·중간 인증서 PEM 묶음 (순서 무관, 최대 20개)', rows: 16, placeholder: '-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----' },
        { id: 'anchors', label: '직접 신뢰할 루트/앵커 PEM (선택, 최대 200개)', rows: 8, placeholder: '운영체제 저장소 대신 직접 신뢰할 인증서를 입력하세요.' },
        { id: 'hostname', label: 'TLS 호스트 이름 또는 IP (선택)', rows: 2, placeholder: 'www.example.com' },
        { id: 'crls', label: '로컬 X.509 CRL PEM (선택, 최대 20개)', rows: 7, placeholder: '-----BEGIN X509 CRL-----' },
      ],
      actions: [
        { id: 'verify', label: '체인 검증' },
        { id: 'online', label: '온라인 AIA·OCSP·CRL 확인', primary: false },
      ],
      autorun: false,
      cancelable: true,
      outputHTML: true,
      async process(values, _options, action, signal) {
        if (!values.chain.trim()) throw new Error('검증할 인증서 PEM을 입력하세요.');
        const network = action === 'online';
        const { ordered, rows, hostname, trusted, uniqueProblems, uniqueWarnings, onlineRevocationComplete,
          revocationRows, endpoints, networkLog } = await runPki('chain', values, signal, network ? fetchCertificateResource : null);
        const valid = !uniqueProblems.length;
        return h('div', null,
          h('p', { style: { fontWeight: 700, color: valid ? 'var(--ok)' : 'var(--danger)' } },
            valid ? `인증서 ${ordered.length}개의 기간·제약·서명 검증을 통과했습니다.`
              : `⚠ 인증서 체인에서 문제 ${uniqueProblems.length}개를 발견했습니다.`),
          h('p', { style: { fontWeight: 700, color: trusted ? 'var(--ok)' : '#d97706' } },
            trusted ? '제공한 신뢰 앵커까지 암호학적으로 연결되었습니다.' : '신뢰 앵커 연결은 확인되지 않았습니다.'),
          hostname ? h('p', { style: { color: hostname.valid ? 'var(--ok)' : 'var(--danger)' } },
            hostname.valid ? `호스트 ${hostname.host}이(가) 인증서 이름과 일치합니다.` : `호스트 ${hostname.host} 불일치`) : null,
          network ? h('p', { style: { fontWeight: 700, color: onlineRevocationComplete ? 'var(--ok)' : '#d97706' } },
            onlineRevocationComplete ? '각 말단·중간 인증서의 온라인 폐기 상태를 확인했습니다.'
              : '일부 인증서의 온라인 폐기 상태를 확인하지 못했습니다. 아래 요청 결과를 확인하세요.') : null,
          uniqueProblems.length ? h('ul', { class: 'error' }, uniqueProblems.map((problem) => h('li', null, problem))) : null,
          uniqueWarnings.length ? h('ul', { class: 'note' }, uniqueWarnings.map((warning) => h('li', null, warning))) : null,
          h('div', { class: 'btn-row' }, h('button', {
            class: 'btn small', type: 'button',
            onclick: () => download('certificate-chain.pem', ordered.join('\n') + '\n', 'application/x-pem-file;charset=utf-8'),
          }, '정렬된 체인 다운로드')),
          h('table', { class: 'grid' },
            h('thead', null, h('tr', null,
              ['순서', '역할', '주체', '발급자', '유효기간', '서명', 'CA 제약'].map((label) => h('th', { scope: 'col' }, label)))),
            h('tbody', null, rows.map((row, index) => h('tr', null,
              h('td', { 'data-label': '순서' }, String(index + 1)), h('td', { 'data-label': '역할' }, row.role),
              h('td', { class: 'mono', 'data-label': '주체' }, row.subject),
              h('td', { class: 'mono', 'data-label': '발급자' }, row.issuer),
              h('td', { 'data-label': '유효기간' }, row.period),
              h('td', { 'data-label': '서명' }, row.signature), h('td', { 'data-label': 'CA 제약' }, row.ca))))),
          revocationRows.length ? h('div', null, h('h4', null, '폐기 상태'), kvTable(revocationRows)) : null,
          endpoints.length ? h('div', null, h('h4', null, '인증서에 기록된 네트워크 대상'), kvTable(endpoints))
            : h('p', { class: 'note' }, '인증서에 AIA·OCSP·CRL 네트워크 주소가 없습니다.'),
          networkLog.length ? h('div', null, h('h4', null, '실행한 네트워크 요청'),
            h('table', { class: 'grid' },
              h('thead', null, h('tr', null, ['종류', '주소', '결과'].map((label) => h('th', { scope: 'col' }, label)))),
              h('tbody', null, networkLog.map((entry) => h('tr', null,
                h('td', { 'data-label': '종류' }, entry[0]), h('td', { class: 'mono', 'data-label': '주소' }, entry[1]),
                h('td', { 'data-label': '결과' }, entry[2])))))) : null);
      },
      note: '로컬 검증은 입력을 전송하지 않습니다. “온라인 AIA·OCSP·CRL 확인”을 누르면 결과에 미리 표시된 인증서 내 HTTP(S) 주소로 인증서 식별 정보와 사용자의 IP가 전달될 수 있습니다. 브라우저 CORS 정책으로 요청이 거부될 수 있습니다. 웹 페이지는 운영체제·브라우저 신뢰 저장소에 접근할 수 없으므로 신뢰 앵커를 직접 입력해야 합니다.',
    });
  },
});

tool({
  id: 'asn1-parse', cat: CAT, name: 'ASN.1 Hex 파싱',
  desc: 'ASN.1 DER(Hex 문자열)를 계층 구조로 디코딩합니다.',
  keywords: 'asn1 der parse hex',
  transfer: { inputs: [{ id: 'input', label: 'ASN.1 DER', accepts: ['asn1', 'hex', 'pem'] }] },
  render(root) {
    makeIO(root, {
      inputs: [{ id: 'input', label: 'ASN.1 DER (Hex)', rows: 8, placeholder: '3082... 또는 PEM' }],
      outputRows: 16, cancelable: true, retryable: true,
      note: 'DER 최대 4 MiB, 중첩 깊이 32단계, 출력 최대 50,000행을 지원합니다.',
      async process(text, _options, _action, signal) {
        return text.trim() ? runPki('dump', { text }, signal) : '';
      },
    });
  },
});

tool({
  id: 'pem-hex', cat: CAT, name: 'PEM ↔ Hex 변환',
  desc: 'PEM(Base64) 블록과 DER Hex를 상호 변환합니다.',
  keywords: 'pem hex der base64 convert',
  transfer: {
    inputs: [{ id: 'input', label: 'PEM 또는 Hex', accepts: ['pem', 'hex', 'asn1'] }],
    outputs: [
      { id: 'pem', label: 'PEM', type: 'pem' },
      { id: 'hex', label: 'DER Hex', type: 'hex' },
    ],
  },
  render(root) {
    makeIO(root, {
      inputs: [{ id: 'input', label: '입력 (PEM 또는 Hex)', rows: 10, placeholder: '-----BEGIN ...----- 또는 3082...' }],
      options: [{ id: 'label', label: 'PEM 헤더', type: 'text', size: 160, value: 'CERTIFICATE' }],
      actions: [{ id: 'toHex', label: 'PEM → Hex' }, { id: 'toPem', label: 'Hex → PEM' }],
      autorun: false, outputRows: 10,
      transferOutput: {
        id: ({ actionId }) => actionId === 'toPem' ? 'pem' : 'hex',
        when: ({ result }) => !!String(result).trim(),
      },
      cancelable: true,
      async process(text, o, action, signal) {
        if (!text.trim()) return '';
        return runPki(action, { text, label: o.label.trim() }, signal);
      },
    });
  },
});

/* ---------- JWK ↔ PEM ----------
   변환은 WebCrypto의 import/export로 하고, Ed25519(OKP)만 직접 처리한다.
   Ed25519 WebCrypto는 이 프로젝트의 브라우저 기준선보다 한참 최신에야 들어왔는데,
   키 DER은 길이가 고정이라 접두사를 붙였다 떼는 것으로 충분하다 (RFC 8410). */
const ED_SPKI_PREFIX = hexToBytes('302a300506032b6570032100');
const ED_PKCS8_PREFIX = hexToBytes('302e020100300506032b657004220420');

// core.js의 b64ToBytes는 -_ 를 +/ 로 바꿔 주므로 base64url을 그대로 넘겨도 된다.
const bytesToB64url = (bytes) => bytesToB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const pemWrap = (label, bytes) =>
  `-----BEGIN ${label}-----\n${bytesToB64(bytes).replace(/.{64}/g, '$&\n').replace(/\n$/, '')}\n-----END ${label}-----`;

// PEM → 어떤 알고리즘인지 모르므로 후보를 차례로 시도한다. 첫 성공이 답이다.
const IMPORT_CANDIDATES = [
  { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
  { name: 'RSA-PSS', hash: 'SHA-256' },
  { name: 'RSA-OAEP', hash: 'SHA-256' },
  { name: 'ECDSA', namedCurve: 'P-256' },
  { name: 'ECDSA', namedCurve: 'P-384' },
  { name: 'ECDSA', namedCurve: 'P-521' },
];
const USAGES = {
  'RSASSA-PKCS1-v1_5': { spki: ['verify'], pkcs8: ['sign'] },
  'RSA-PSS': { spki: ['verify'], pkcs8: ['sign'] },
  'RSA-OAEP': { spki: ['encrypt'], pkcs8: ['decrypt'] },
  ECDSA: { spki: ['verify'], pkcs8: ['sign'] },
};

// RFC 7638: 필수 항목만 사전순으로 담은 JSON의 SHA-256을 base64url로 적은 값
async function jwkThumbprint(jwk) {
  const required = {
    RSA: ['e', 'kty', 'n'], EC: ['crv', 'kty', 'x', 'y'], OKP: ['crv', 'kty', 'x'], oct: ['k', 'kty'],
  }[jwk.kty];
  if (!required) throw new Error('지문을 계산할 수 없는 키 종류입니다: ' + jwk.kty);
  const canonical = JSON.stringify(Object.fromEntries(required.map((key) => {
    if (jwk[key] == null) throw new Error(`지문 계산에 필요한 "${key}" 항목이 없습니다.`);
    return [key, jwk[key]];
  })));
  return bytesToB64url(new Uint8Array(await crypto.subtle.digest('SHA-256', strToBytes(canonical))));
}

function okpToPem(jwk) {
  if (jwk.crv !== 'Ed25519') throw new Error(`지원하지 않는 OKP 곡선입니다: ${jwk.crv} (Ed25519만 지원)`);
  if (jwk.d) {
    const seed = b64ToBytes(jwk.d);
    if (seed.length !== 32) throw new Error('Ed25519 개인키(d)는 32바이트여야 합니다.');
    return { label: 'PRIVATE KEY', pem: pemWrap('PRIVATE KEY', concatBytes(ED_PKCS8_PREFIX, seed)) };
  }
  const pub = b64ToBytes(jwk.x || '');
  if (pub.length !== 32) throw new Error('Ed25519 공개키(x)는 32바이트여야 합니다.');
  return { label: 'PUBLIC KEY', pem: pemWrap('PUBLIC KEY', concatBytes(ED_SPKI_PREFIX, pub)) };
}
function pemToOkp(der, isPrivate) {
  const prefix = isPrivate ? ED_PKCS8_PREFIX : ED_SPKI_PREFIX;
  if (der.length !== prefix.length + 32 || prefix.some((b, i) => der[i] !== b)) return null;
  const raw = der.slice(prefix.length);
  return isPrivate
    ? { kty: 'OKP', crv: 'Ed25519', d: bytesToB64url(raw), x: null }
    : { kty: 'OKP', crv: 'Ed25519', x: bytesToB64url(raw) };
}

tool({
  id: 'jwk-pem', cat: CAT, name: 'JWK ↔ PEM 변환',
  desc: 'JWK(JSON Web Key)와 PEM(SPKI/PKCS#8)을 서로 변환하고 RFC 7638 지문(kid)을 계산합니다.',
  keywords: 'jwk pem spki pkcs8 jwt jose kid thumbprint rfc7638 rsa ec ed25519 키 변환',
  transfer: {
    inputs: [{ id: 'input', label: 'JWK 또는 PEM', accepts: ['jwk', 'pem'] }],
    outputs: [
      { id: 'pem', label: 'PEM', type: 'pem' },
      { id: 'jwk', label: 'JWK', type: 'jwk' },
    ],
  },
  render(root) {
    makeIO(root, {
      inputs: [{ id: 'input', label: 'JWK(JSON) 또는 PEM', rows: 12, placeholder: '{"kty":"EC","crv":"P-256",...} 또는 -----BEGIN PUBLIC KEY-----' }],
      actions: [{ id: 'toPem', label: 'JWK → PEM' }, { id: 'toJwk', label: 'PEM → JWK' }],
      autorun: false, outputHTML: true,
      transferOutput: {
        id: ({ actionId }) => actionId === 'toPem' ? 'pem' : 'jwk',
        when: ({ result }) => !!result?.querySelector?.('[data-transfer-key]'),
        value: ({ result }) => result.querySelector('[data-transfer-key]')?.textContent || '',
      },
      async process(text, o, action) {
        const trimmed = text.trim();
        if (!trimmed) return '';
        requireFeature('webcrypto', globalThis.crypto?.subtle);

        if (action === 'toPem') {
          let jwk;
          try { jwk = JSON.parse(trimmed); } catch { throw new Error('JWK는 올바른 JSON이어야 합니다.'); }
          if (jwk.keys) throw new Error('JWK Set(keys 배열)이 아니라 키 하나를 입력하세요.');
          if (!jwk.kty) throw new Error('JWK에 "kty" 항목이 없습니다.');
          let label, pem;
          if (jwk.kty === 'OKP') ({ label, pem } = okpToPem(jwk));
          else {
            const isPrivate = jwk.d != null;
            const format = isPrivate ? 'pkcs8' : 'spki';
            label = isPrivate ? 'PRIVATE KEY' : 'PUBLIC KEY';
            const algorithm = jwk.kty === 'EC'
              ? { name: 'ECDSA', namedCurve: jwk.crv }
              : { name: jwk.alg === 'RSA-OAEP' ? 'RSA-OAEP' : jwk.alg?.startsWith('PS') ? 'RSA-PSS' : 'RSASSA-PKCS1-v1_5', hash: `SHA-${jwk.alg?.slice(2) || '256'}` };
            const key = await crypto.subtle.importKey('jwk', jwk, algorithm, true, USAGES[algorithm.name][format]);
            pem = pemWrap(label, new Uint8Array(await crypto.subtle.exportKey(format, key)));
          }
          return h('div', null,
            kvTable([['키 종류', `${jwk.kty}${jwk.crv ? ' / ' + jwk.crv : ''}`], ['PEM 종류', label], ['지문 (kid)', await jwkThumbprint(jwk)]]),
            h('h3', null, 'PEM'), h('pre', { class: 'out-html', 'data-transfer-key': true }, pem));
        }

        const isPrivate = /-----BEGIN [\w ]*PRIVATE KEY-----/.test(trimmed);
        if (!isPrivate && !/-----BEGIN [\w ]*PUBLIC KEY-----/.test(trimmed))
          throw new Error('PUBLIC KEY 또는 PRIVATE KEY PEM 블록을 찾을 수 없습니다.');
        // WebCrypto는 PKCS#8과 SPKI만 읽는다. 예전 형식은 이유를 밝히고 변환 명령을 알려준다.
        const legacy = trimmed.match(/-----BEGIN (RSA|EC) (?:PUBLIC|PRIVATE) KEY-----/);
        if (legacy)
          throw new Error(`${legacy[1] === 'RSA' ? 'PKCS#1' : 'SEC1'} 형식은 지원하지 않습니다. `
            + `"openssl pkcs8 -topk8 -nocrypt -in key.pem -out pkcs8.pem"으로 PKCS#8로 바꿔 주세요.`);
        const format = isPrivate ? 'pkcs8' : 'spki';
        const der = b64ToBytes(trimmed.replace(/-----[^-]+-----/g, ''));

        const okp = pemToOkp(der, isPrivate);
        let jwk = null;
        if (okp) {
          jwk = okp;
          // PKCS#8에는 공개키가 없다. 시드에서 다시 계산해야 x를 채울 수 있다.
          if (isPrivate) {
            await loadScript(LIB.tweetnacl);
            jwk.x = bytesToB64url(nacl.sign.keyPair.fromSeed(b64ToBytes(jwk.d)).publicKey);
          }
        } else {
          const errors = [];
          for (const algorithm of IMPORT_CANDIDATES) {
            try {
              const key = await crypto.subtle.importKey(format, der, algorithm, true, USAGES[algorithm.name][format]);
              jwk = await crypto.subtle.exportKey('jwk', key);
              break;
            } catch (e) { errors.push(`${algorithm.name}${algorithm.namedCurve ? '/' + algorithm.namedCurve : ''}`); }
          }
          if (!jwk) throw new Error(`키를 해석하지 못했습니다. 시도한 알고리즘: ${errors.join(', ')}`);
        }
        // 알고리즘 후보를 돌려 맞춘 값이라 원본 키에 없던 용도 정보가 섞이면 오해를 부른다.
        delete jwk.key_ops;
        delete jwk.ext;
        jwk.kid = await jwkThumbprint(jwk);
        return h('div', null,
          kvTable([['키 종류', `${jwk.kty}${jwk.crv ? ' / ' + jwk.crv : ''}`], ['PEM 종류', isPrivate ? 'PRIVATE KEY' : 'PUBLIC KEY'], ['지문 (kid)', jwk.kid]]),
          h('h3', null, 'JWK'), h('pre', { class: 'out-html', 'data-transfer-key': true }, JSON.stringify(jwk, null, 2)));
      },
      note: 'RSA, EC(P-256/384/521), Ed25519를 지원합니다. alg 값은 원본 JWK에 있을 때만 유지됩니다.',
    });
  },
});

tool({
  id: 'ssh-hostkey', cat: CAT, name: 'SSH 공개키 파싱',
  desc: 'SSH 공개키(authorized_keys 형식)의 타입, 비트, 지문(fingerprint)을 분석합니다.',
  keywords: 'ssh key fingerprint host rsa ed25519',
  render(root) {
    makeIO(root, {
      inputs: [{ id: 'input', label: 'SSH 공개키', rows: 4, placeholder: 'ssh-ed25519 AAAAC3Nza... user@host' }],
      outputHTML: true,
      cancelable: true,
      async process(text, options, action, signal) {
        text = text.trim();
        if (!text) return '';
        const parts = text.split(/\s+/);
        const b64 = parts.find((p) => /^AAAA/.test(p));
        if (!b64) throw new Error('Base64 키 데이터를 찾을 수 없습니다.');
        const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        // SSH wire format: uint32 len + data 반복
        let off = 0;
        const readField = () => {
          if (off + 4 > raw.length) throw new Error('SSH 키 필드 길이가 잘렸습니다.');
          const len = new DataView(raw.buffer, raw.byteOffset + off, 4).getUint32(0);
          off += 4;
          if (len > raw.length - off) throw new Error('SSH 키 필드가 데이터 범위를 벗어났습니다.');
          const d = raw.slice(off, off + len);
          off += len;
          return d;
        };
        const keyType = bytesToStr(readField());
        const fields = [];
        while (off < raw.length) fields.push(readField());
        let bits = '알 수 없음';
        if (keyType === 'ssh-rsa' && fields[1]) {
          let e = fields[1];
          while (e.length && e[0] === 0) e = e.slice(1);
          bits = (e.length * 8) + ' (모듈러스)';
        } else if (keyType === 'ssh-ed25519') bits = '256';
        else if (keyType.includes('ecdsa')) bits = keyType.match(/(\d+)/)?.[1] || '?';
        const md5 = bytesToHex(await digestBytes('MD5', raw, signal)).match(/.{2}/g).join(':');
        const sha256 = bytesToB64(await digestBytes('SHA256', raw, signal)).replace(/=+$/, '');
        return kvTable([
          ['키 타입', keyType],
          ['비트', bits],
          ['코멘트', parts.slice(2).join(' ') || '(없음)'],
          ['지문 (MD5)', 'MD5:' + md5],
          ['지문 (SHA256)', 'SHA256:' + sha256],
          ['데이터 크기', raw.length + ' bytes'],
        ]);
      },
    });
  },
});

tool({
  id: 'privkey-info', cat: CAT, name: 'RSA/EC 개인키 정보',
  desc: 'PEM 개인키에서 알고리즘, 키 크기, 공개키 등의 정보를 추출합니다.',
  keywords: 'private key rsa ec dsa info modulus',
  transfer: { inputs: [{ id: 'input', label: 'PEM 개인키', accepts: ['pem'] }] },
  render(root) {
    makeIO(root, {
      inputs: [{ id: 'input', label: 'PEM 개인키', rows: 12, placeholder: '-----BEGIN PRIVATE KEY-----' }],
      options: [{ id: 'pass', label: '패스프레이즈(암호화된 키)', type: 'password', size: 160 }],
      note: '키는 최대 64 KiB입니다. PKCS#8, RSA PKCS#1, EC SEC1과 PBES2·PBKDF2 또는 기존 OpenSSL 방식으로 암호화한 키를 지원합니다.',
      outputHTML: true, cancelable: true, retryable: true,
      async process(text, o, _action, signal) {
        if (!text.trim()) return '';
        const key = await runPki('key', { pem: text.trim(), pass: o.pass }, signal);
        const rows = [['키 타입', key.algorithm]];
        if (key.algorithm === 'RSA') {
          rows.push(['키 크기', key.detail], ['공개 지수 (e)', key.exponent], ['모듈러스 (n)', key.preview]);
        } else if (key.algorithm === 'EC') {
          rows.push(['곡선', key.detail], ['공개키 (hex)', key.preview]);
        }
        rows.push(['공개키 PEM', key.publicPem]);
        return kvTable(rows);
      },
    });
  },
});
