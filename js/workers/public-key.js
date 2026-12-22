import { trackWorkerResources } from '../lib/common/runtime-resources.js';

trackWorkerResources();

async function run({ action, key, data, signature, type, text, pass }) {
  if (action.startsWith('pgp-')) {
    const pgp = await import('../lib/pgp/openpgp.js');
    if (action === 'pgp-gen') return pgp.generate(text, type, pass);
    if (action === 'pgp-enc') return pgp.encrypt(text, key);
    if (action === 'pgp-dec') return pgp.decrypt(text, key, pass);
  } else {
    const ed = await import('../lib/crypto/curve25519.js');
    if (action === 'ed-gen') return ed.edGenerate();
    if (action === 'ed-public') return ed.edPublic(key);
    if (action === 'ed-sign') return ed.edSign(key, data);
    if (action === 'ed-verify') return ed.edVerify(key, signature, data);
  }
  throw new Error('지원하지 않는 공개키 작업입니다.');
}

self.onmessage = async ({ data }) => {
  try { self.postMessage({ result: await run(data) }); }
  catch (error) {
    const message = error?.constructor === Error && /[가-힣]/.test(error.message)
      ? error.message : error instanceof TypeError ? '공개키 모듈을 불러오지 못했습니다. 연결을 확인하고 다시 시도하세요.'
        : '공개키 작업에 실패했습니다. 입력 형식과 알고리즘을 확인하세요.';
    self.postMessage({ error: message });
  } finally {
    if (data.key instanceof Uint8Array) data.key.fill(0);
    data.data?.fill(0);
  }
};
