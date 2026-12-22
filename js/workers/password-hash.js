import { trackWorkerResources } from '../lib/common/runtime-resources.js';

trackWorkerResources();

function loadError(cause) {
  throw new Error('암호 구현을 불러오지 못했습니다. 연결을 확인하고 다시 시도하세요.', { cause });
}

self.onmessage = async ({ data }) => {
  const { key, operation, encoded } = data;
  try {
    const verify = operation === 'verify';
    if (!verify && operation !== 'generate') throw new Error('알 수 없는 비밀번호 해시 작업입니다.');
    let lastUpdate = performance.now();
    const onProgress = progress => {
      const now = performance.now();
      if (now - lastUpdate < 100) return;
      lastUpdate = now;
      self.postMessage({ progress });
    };
    let result;
    if (data.action === 'bcrypt') {
      const { hashBcrypt, verifyBcrypt } = await import('../lib/crypto/bcrypt.js').catch(loadError);
      result = verify
        ? verifyBcrypt(key, encoded, { allowHighCost: data.allowHighCost, onProgress })
        : hashBcrypt(key, data.cost, { onProgress });
    } else if (data.action === 'argon2') {
      const { hashArgon2, verifyArgon2 } = await import('../lib/crypto/argon2.js').catch(loadError);
      result = verify ? verifyArgon2(key, encoded, onProgress) : hashArgon2(key, { ...data, onProgress });
    } else if (data.action === 'pbkdf2') {
      const { hashPbkdf2, verifyPbkdf2 } = await import('../lib/crypto/pbkdf2.js').catch(loadError);
      result = verify ? await verifyPbkdf2(key, encoded) : await hashPbkdf2(key, data.iterations);
    } else throw new Error('지원하지 않는 비밀번호 해시입니다.');
    self.postMessage({ result });
  } catch (error) {
    const message = error?.constructor === Error && /[가-힣]/.test(error.message)
      ? error.message : '비밀번호 해시 작업에 실패했습니다.';
    self.postMessage({ error: message });
  } finally { if (key instanceof Uint8Array) key.fill(0); }
};
