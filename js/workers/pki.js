import { trackWorkerResources } from '../lib/common/runtime-resources.js';
import { fromHex, readPem, toPem } from '../lib/pki/der.js';
import { hex } from '../lib/crypto/bytes.js';

trackWorkerResources();

// Chain operations issue one request at a time. Termination drops pending replies.
function request(url, options) {
  return new Promise((resolve, reject) => {
    self.onmessage = ({ data }) => {
      if (data.error) reject(new Error(data.error));
      else resolve(data.response);
    };
    self.postMessage({ request: true, url, options });
  });
}

async function processPki(action, payload, online) {
  switch (action) {
    case 'toPem': return toPem(payload.label, fromHex(payload.text));
    case 'toHex': return hex(readPem(payload.text).bytes);
    case 'dump': return (await import('../lib/pki/dump.js')).dump(payload.text);
    case 'key': {
      const { readKey, describeKey } = await import('../lib/pki/keys.js');
      return describeKey(await readKey(payload.pem, payload.pass));
    }
    case 'rsa': return (await import('../lib/pki/keys.js')).generateRsa(payload.size);
    case 'signature': return (await import('../lib/pki/signatures.js')).messageSignature(payload);
    case 'certificateKey': {
      const { parseCertificate } = await import('../lib/pki/certificate.js');
      const { describeKey } = await import('../lib/pki/keys.js');
      return describeKey(parseCertificate(payload.pem).key);
    }
    case 'certificate': return (await import('../lib/pki/certificate.js')).certificateSummary(payload.pem);
    case 'createCsr': return (await import('../lib/pki/csr.js')).createCsr(payload);
    case 'parseCsr': return (await import('../lib/pki/csr.js')).parseCsr(payload.pem);
    case 'chain': return (await import('../lib/pki/chain.js')).verifyChain(payload, online ? request : null);
    default: throw new Error('지원하지 않는 공개키 작업입니다.');
  }
}

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ result: await processPki(data.action, data.payload, data.online) });
  } catch (error) {
    // Native exceptions can contain user-controlled input or platform-specific diagnostics.
    const message = error?.constructor === Error && /[가-힣]/.test(error.message)
      ? error.message : error instanceof TypeError ? '공개키 모듈을 불러오지 못했습니다. 연결을 확인하고 다시 시도하세요.'
        : '공개키 작업에 실패했습니다. 입력 형식과 알고리즘을 확인하세요.';
    self.postMessage({ error: message });
  }
};
