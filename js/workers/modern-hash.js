import { trackWorkerResources } from '../lib/common/runtime-resources.js';
import { modernHashes } from '../lib/crypto/modern.js';

trackWorkerResources();

self.onmessage = ({ data: { data, key } }) => {
  try {
    const result = modernHashes(data, key, progress => self.postMessage({ progress }));
    self.postMessage({ result });
  } catch (error) {
    const message = error?.constructor === Error && /[가-힣]/.test(error.message) ? error.message : '해시 계산에 실패했습니다.';
    self.postMessage({ error: message });
  } finally { data.fill(0); key?.fill(0); }
};
