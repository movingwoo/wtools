// Resolve one user-supplied path. Network requests require an explicit UI callback.
import { check, readPem, toPem } from './der.js';
import { hex } from '../crypto/bytes.js';
import { certificate } from './certificate.js';
import { verifySigned } from './signatures.js';
import { checkCrlForCertificate, ocspRequest, readCrl, verifyOcsp } from './revocation.js';

function certificateBlocks(text, { label = '인증서', max = 20, required = true } = {}) {
  const pattern = /-----BEGIN CERTIFICATE-----[^-]*-----END CERTIFICATE-----/g;
  const blocks = text.match(pattern) || [];
  const remainder = text.replace(pattern, '').trim();
  if (remainder) throw new Error(`${label}에는 CERTIFICATE PEM 블록만 입력하세요.`);
  if (required && !blocks.length) throw new Error(`${label} PEM 블록을 하나 이상 입력하세요.`);
  if (blocks.length > max) throw new Error(`${label}는 한 번에 ${max}개까지만 처리할 수 있습니다.`);
  return blocks.map((block) => block.trim());
}

function certificateRecord(pem, label, { trusted = false } = {}) {
  try {
    const { bytes } = readPem(pem, ['CERTIFICATE']);
    return { ...certificate(bytes), pem, hex: hex(bytes), trusted };
  } catch { throw new Error(`${label}을(를) X.509 인증서로 읽지 못했습니다.`); }
}

function verifiesCertificate(child, parent) {
  return verifySigned(parent.key, child.algorithm, child.data, child.signature);
}

async function chooseCertificateParent(child, records) {
  let candidates = records.filter((parent) => parent !== child && parent.subjectCanon === child.issuerCanon);
  if (candidates.length > 1 && child.aki) {
    const keyed = candidates.filter((parent) => parent.ski && parent.ski === child.aki);
    if (keyed.length) candidates = keyed;
  }
  if (candidates.length > 1) {
    const signed = [];
    for (const parent of candidates) if (await verifiesCertificate(child, parent)) signed.push(parent);
    if (signed.length) candidates = signed;
  }
  if (candidates.length > 1)
    throw new Error(`발급자 후보가 여러 개라 체인을 확정할 수 없습니다: ${child.subject}`);
  return candidates[0] || null;
}

async function resolveCertificatePath(chainRecords, anchorRecords, { allowUnused = false } = {}) {
  const byHex = new Map();
  for (const record of [...chainRecords, ...anchorRecords]) {
    const existing = byHex.get(record.hex);
    if (existing) {
      existing.trusted ||= record.trusted;
      continue;
    }
    byHex.set(record.hex, record);
  }
  const records = [...byHex.values()];
  const chain = chainRecords.map((record) => byHex.get(record.hex));
  const parentSet = new Set();
  for (const child of chain) {
    const parent = await chooseCertificateParent(child, records);
    if (parent && chain.includes(parent)) parentSet.add(parent);
  }
  let leaves = chain.filter((record) => !record.basicConstraints?.cA);
  if (leaves.length !== 1) leaves = chain.filter((record) => !parentSet.has(record));
  if (leaves.length !== 1)
    throw new Error('서로 연결되지 않거나 분기된 인증서가 있습니다. 하나의 체인에 속한 PEM만 입력하세요.');

  const ordered = [], seen = new Set();
  let current = leaves[0];
  while (current) {
    if (seen.has(current)) throw new Error('인증서 발급자 관계가 순환합니다.');
    seen.add(current);
    ordered.push(current);
    if (current.trusted) break;
    current = await chooseCertificateParent(current, records);
  }
  const unused = [...new Set(chain)].filter((record) => !seen.has(record));
  if (!allowUnused && unused.length)
    throw new Error('모든 인증서를 하나의 체인으로 연결하지 못했습니다. 누락되거나 관계없는 PEM을 확인하세요.');
  return { ordered, unused, records };
}

function canonicalHost(value) {
  const raw = value.trim();
  if (!raw) return null;
  if (/\s|[/@?#]/.test(raw)) throw new Error('호스트 이름에는 스킴, 경로, 사용자 정보나 공백을 넣지 마세요.');
  const bracketed = raw.includes(':') && !raw.startsWith('[') ? `[${raw}]` : raw;
  let parsed;
  try { parsed = new URL(`https://${bracketed}/`); }
  catch { throw new Error('검사할 호스트 이름 또는 IP 주소가 올바르지 않습니다.'); }
  if (parsed.port) throw new Error('호스트 이름에는 포트를 넣지 마세요.');
  const host = parsed.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  const ipv4 = /^\d+\.\d+\.\d+\.\d+$/.test(host);
  if (ipv4 && host.split('.').some((part) => Number(part) > 255))
    throw new Error('IPv4 주소의 각 숫자는 0~255 범위여야 합니다.');
  return { value: host, ip: ipv4 || host.includes(':') };
}

function dnsNameMatches(host, pattern) {
  const left = host.toLowerCase().replace(/\.$/, '');
  const right = pattern.toLowerCase().replace(/\.$/, '');
  if (!right.includes('*')) return left === right;
  if (!right.startsWith('*.') || right.slice(2).includes('*') || right.slice(2).startsWith('xn--')) return false;
  const suffix = right.slice(2);
  return left.endsWith(`.${suffix}`) && left.split('.').length === suffix.split('.').length + 1;
}

function checkCertificateHostname(record, input) {
  const host = canonicalHost(input);
  if (!host) return null;
  const names = record.sans;
  if (host.ip) {
    const candidates = names.filter((name) => name.ip).map((name) => canonicalHost(name.ip)?.value);
    return { valid: candidates.includes(host.value), host: host.value, candidates, legacyCn: false };
  }
  const candidates = names.filter((name) => name.dns).map((name) => name.dns);
  if (candidates.length)
    return { valid: candidates.some((name) => dnsNameMatches(host.value, name)), host: host.value, candidates, legacyCn: false };
  const cn = record.cn;
  return { valid: !!cn && dnsNameMatches(host.value, cn), host: host.value, candidates: cn ? [cn] : [], legacyCn: !!cn };
}

function dnsWithinConstraint(name, constraint) {
  const dns = name.toLowerCase().replace(/\.$/, '');
  const base = constraint.toLowerCase().replace(/\.$/, '');
  if (base.startsWith('.')) return dns.endsWith(base) && dns.length > base.length;
  return dns === base || dns.endsWith(`.${base}`);
}

function checkNameConstraints(path, problems) {
  const leafNames = path[0].sans.filter(name => name.dns).map(name => name.dns);
  if (!leafNames.length && path[0].cn) leafNames.push(path[0].cn);
  for (const ca of path.slice(1)) {
    const constraints = ca.nameConstraints;
    if (!constraints) continue;
    const unsupported = [...(constraints.permit || []), ...(constraints.exclude || [])]
      .filter((constraint) => !constraint.dns);
    if (unsupported.length && constraints.critical)
      problems.push(`${ca.subject}의 critical Name Constraints에 현재 판정할 수 없는 이름 형식이 있습니다.`);
    const excluded = (constraints.exclude || []).filter((constraint) => constraint.dns);
    const permitted = (constraints.permit || []).filter((constraint) => constraint.dns);
    for (const name of leafNames) {
      if (excluded.some((constraint) => dnsWithinConstraint(name, constraint.dns)))
        problems.push(`${name}은(는) ${ca.subject}의 제외된 DNS 이름 제약에 해당합니다.`);
      if (permitted.length && !permitted.some((constraint) => dnsWithinConstraint(name, constraint.dns)))
        problems.push(`${name}은(는) ${ca.subject}의 허용된 DNS 이름 제약 밖에 있습니다.`);
    }
  }
}

function crlBlocks(text) {
  if (!text.trim()) return [];
  const pattern = /-----BEGIN (?:X509 )?CRL-----[^-]*-----END (?:X509 )?CRL-----/g;
  const blocks = text.match(pattern) || [];
  const remainder = text.replace(pattern, '').trim();
  if (remainder || !blocks.length) throw new Error('CRL에는 X509 CRL PEM 블록만 입력하세요.');
  if (blocks.length > 20) throw new Error('CRL은 한 번에 20개까지만 검사할 수 있습니다.');
  return blocks.map((pem, index) => {
    try { return readCrl(pem, `입력 CRL ${index + 1}`); }
    catch { throw new Error(`${index + 1}번째 CRL을 읽지 못했습니다.`); }
  });
}

function certificateNetworkEndpoints(path) {
  const rows = [];
  path.forEach((record, index) => {
    for (const url of record.aiaIssuerUrls) rows.push([`${index + 1}번 AIA 발급자`, url]);
    for (const url of record.ocspUrls) rows.push([`${index + 1}번 OCSP`, url]);
    for (const url of record.crlUrls) rows.push([`${index + 1}번 CRL`, url]);
  });
  return rows;
}

function responsePem(bytes) {
  return bytes[0] === 0x30 ? null : new TextDecoder().decode(bytes).trim();
}

export async function verifyChain(values, fetchCertificateResource) {
  const network = !!fetchCertificateResource;
  check(values.chain.length + values.anchors.length + values.crls.length <= 16 * 1024 * 1024,
    '인증서와 CRL 입력의 합계가 16 MiB를 넘습니다.');
  const chainRecords = certificateBlocks(values.chain, { label: '인증서 체인', max: 20 })
    .map((pem, index) => certificateRecord(pem, `체인 ${index + 1}`));
  const anchorRecords = certificateBlocks(values.anchors, { label: '신뢰 앵커', max: 200, required: false })
    .map((pem, index) => certificateRecord(pem, `신뢰 앵커 ${index + 1}`, { trusted: true }));
  if (new Set(chainRecords.map((record) => record.hex)).size !== chainRecords.length)
    throw new Error('같은 인증서가 두 번 이상 입력되었습니다. 체인의 중복 PEM을 제거해 주세요.');
  const localCrls = crlBlocks(values.crls);
  const warnings = [], networkLog = [];

  if (network) {
    const attempted = new Set();
    for (let depth = 0; depth < 8; depth++) {
      const partial = await resolveCertificatePath(chainRecords, anchorRecords, { allowUnused: true });
      const top = partial.ordered.at(-1);
      if (top.trusted || top.subjectCanon === top.issuerCanon) break;
      const urls = top.aiaIssuerUrls.filter((url) => !attempted.has(url));
      if (!urls.length) break;
      let added = false;
      for (const url of urls) {
        attempted.add(url);
        try {
          const response = await fetchCertificateResource(url, {});
          const issuer = certificateRecord(responsePem(response.bytes) || toPem('CERTIFICATE', response.bytes), `AIA ${response.href}`);
          if (issuer.subjectCanon !== top.issuerCanon || !await verifiesCertificate(top, issuer))
            throw new Error(`AIA 인증서가 ${top.subject}의 발급자와 일치하지 않습니다.`);
          if (!chainRecords.some((record) => record.hex === issuer.hex)) chainRecords.push(issuer);
          networkLog.push(['AIA 중간 인증서', response.href, '가져옴']);
          added = true;
          break;
        } catch (error) {
          warnings.push(error.message);
          networkLog.push(['AIA 중간 인증서', url, '실패']);
        }
      }
      if (!added) break;
    }
  }

  const { ordered } = await resolveCertificatePath(chainRecords, anchorRecords);
  const now = new Date(), problems = [];
  const rows = [];
  for (const [index, record] of ordered.entries()) {
    let period = '유효';
    if (!record.notBefore || !record.notAfter) {
      period = '기간 해석 실패';
      problems.push(`${index + 1}번째 인증서의 유효기간을 해석하지 못했습니다.`);
    } else if (now < record.notBefore) {
      period = '아직 유효하지 않음';
      problems.push(`${record.subject} 인증서는 아직 유효하지 않습니다.`);
    } else if (now > record.notAfter) {
      period = '만료됨';
      problems.push(`${record.subject} 인증서가 만료되었습니다.`);
    }

    const parent = ordered[index + 1];
    const selfIssued = record.subjectCanon === record.issuerCanon;
    let signature;
    if (parent) {
      signature = await verifiesCertificate(record, parent) ? '상위 서명 유효' : '상위 서명 실패';
      if (signature.endsWith('실패')) problems.push(`${record.subject} 인증서의 서명이 유효하지 않습니다.`);
    } else if (selfIssued) {
      signature = await verifiesCertificate(record, record) ? '자체 서명 유효' : '자체 서명 실패';
      if (signature.endsWith('실패')) problems.push(`${record.subject} 최상위 인증서의 자체 서명이 유효하지 않습니다.`);
    } else {
      signature = '상위 인증서 미포함';
      warnings.push('최상위 인증서의 발급자가 없어 제공된 입력 범위까지만 서명을 검증했습니다.');
    }

    let ca = index === 0 ? '말단 인증서' : 'CA=true';
    if (index > 0) {
      if (!record.basicConstraints?.cA) {
        ca = 'CA 제약 실패';
        problems.push(`${record.subject} 인증서에 CA=true 기본 제약이 없습니다.`);
      } else if (record.keyUsage && !record.keyUsage.split(',').includes('keyCertSign')) {
        ca = 'keyCertSign 없음';
        problems.push(`${record.subject} CA 인증서에 keyCertSign 용도가 없습니다.`);
      } else if (record.keyUsage) ca += ' · keyCertSign';
      else ca += ' · Key Usage 없음';
      const subordinateCas = ordered.slice(1, index)
        .filter((candidate) => candidate.subjectCanon !== candidate.issuerCanon).length;
      if (Number.isInteger(record.basicConstraints?.pathLen)
        && subordinateCas > record.basicConstraints.pathLen) {
        ca = 'pathLen 초과';
        problems.push(`${record.subject}의 pathLen=${record.basicConstraints.pathLen} 제약을 넘었습니다.`);
      }
    }
    const unknown = record.extensions.filter(extension => extension.critical && !extension.extname);
    if (unknown.length)
      problems.push(`${record.subject}에 처리할 수 없는 critical 확장이 있습니다: ${unknown.map((extension) => extension.id).join(', ')}`);
    if (/sha1/i.test(record.sigalg)) warnings.push(`${record.subject} 인증서가 SHA-1 서명을 사용합니다.`);
    rows.push({
      role: index === 0 ? '서버/말단'
        : record.trusted ? '신뢰 앵커'
          : index === ordered.length - 1 && selfIssued ? '루트' : `중간 ${index}`,
      subject: record.subject, issuer: record.issuer, period, signature, ca,
    });
  }

  checkNameConstraints(ordered, problems);
  const hostname = checkCertificateHostname(ordered[0], values.hostname);
  if (hostname) {
    if (!hostname.valid)
      problems.push(`호스트 ${hostname.host}이(가) 인증서 이름과 일치하지 않습니다 (${hostname.candidates.join(', ') || '이름 없음'}).`);
    if (hostname.legacyCn)
      warnings.push('SAN이 없어 레거시 Common Name으로 호스트 이름을 비교했습니다. 새 인증서는 SAN을 사용해야 합니다.');
    const eku = ordered[0].extKeyUsage;
    if (eku?.length && !eku.includes('1.3.6.1.5.5.7.3.1') && !eku.includes('2.5.29.37.0'))
      problems.push('말단 인증서의 Extended Key Usage에 serverAuth가 없습니다.');
  }

  const trusted = !!ordered.at(-1).trusted && !rows.some(row => row.signature.endsWith('실패'));
  if (anchorRecords.length && !trusted)
    problems.push('인증서 체인이 제공한 신뢰 앵커까지 연결되지 않습니다.');
  else if (!anchorRecords.length)
    warnings.push('신뢰 앵커를 제공하지 않아 공인 또는 사설 루트 신뢰 여부는 판정하지 않았습니다.');

  const revocationRows = [];
  const top = ordered.at(-1);
  let onlineRevocationComplete = ordered.length > 1 && (top.trusted || top.subjectCanon === top.issuerCanon);
  const usedLocalCrls = new Set();
  for (let index = 0; index < ordered.length - 1; index++) {
    const child = ordered[index], parent = ordered[index + 1];
    const statuses = [];
    for (const crlRecord of localCrls) {
      const result = await checkCrlForCertificate(crlRecord, child, parent);
      if (!result) continue;
      usedLocalCrls.add(crlRecord);
      statuses.push(`로컬 CRL: ${result.status}`);
      if (result.problem) problems.push(result.problem);
    }

    if (network) {
      let onlineConfirmed = false, attemptedOnline = false;
      for (const url of child.ocspUrls) {
        attemptedOnline = true;
        try {
          const request = await ocspRequest(child, parent);
          const response = await fetchCertificateResource(url, {
            method: 'POST', headers: { 'Content-Type': 'application/ocsp-request', Accept: 'application/ocsp-response' },
            body: request.body,
          });
          const status = await verifyOcsp(response.bytes, parent, request);
          networkLog.push(['OCSP', response.href, status]);
          statuses.push(`OCSP: ${status === 'good' ? '폐기되지 않음' : status === 'revoked' ? '폐기됨' : '알 수 없음'}`);
          if (status === 'revoked') {
            problems.push(`${child.subject} 인증서가 OCSP에서 폐기된 것으로 응답되었습니다.`);
            onlineConfirmed = true;
          } else if (status === 'good') onlineConfirmed = true;
          else warnings.push(`${child.subject}의 OCSP 상태를 확인할 수 없습니다.`);
          break;
        } catch (error) {
          warnings.push(`OCSP: ${error.message}`);
          networkLog.push(['OCSP', url, '실패']);
        }
      }
      for (const url of child.crlUrls) {
        attemptedOnline = true;
        try {
          const response = await fetchCertificateResource(url, {});
          const crlRecord = readCrl(responsePem(response.bytes) || response.bytes, `온라인 CRL ${response.href}`);
          const result = await checkCrlForCertificate(crlRecord, child, parent);
          if (!result) throw new Error('CRL 발급자가 인증서의 상위 CA와 일치하지 않습니다.');
          networkLog.push(['CRL', response.href, result.status]);
          statuses.push(`온라인 CRL: ${result.status}`);
          if (result.problem) problems.push(result.problem);
          if (result.good || result.status === '폐기됨') onlineConfirmed = true;
          break;
        } catch (error) {
          warnings.push(`CRL: ${error.message}`);
          networkLog.push(['CRL', url, '실패']);
        }
      }
      if (!attemptedOnline) statuses.push('온라인 폐기 주소 없음');
      else if (!onlineConfirmed && !statuses.some((status) => status.includes('폐기됨')))
        statuses.push('온라인 폐기 상태 미확인');
      if (!onlineConfirmed) onlineRevocationComplete = false;
    }
    revocationRows.push([child.subject, statuses.join(' · ') || '검사 자료 없음']);
  }
  for (const crlRecord of localCrls) if (!usedLocalCrls.has(crlRecord))
    warnings.push(`${crlRecord.label}의 발급자가 입력 체인과 일치하지 않아 사용하지 않았습니다.`);

  const endpoints = certificateNetworkEndpoints(ordered);
  const uniqueProblems = [...new Set(problems)], uniqueWarnings = [...new Set(warnings)];

  return {
    ordered: ordered.map(record => record.pem), rows, trusted, hostname, revocationRows, endpoints,
    uniqueProblems, uniqueWarnings, onlineRevocationComplete, networkLog,
  };
}
