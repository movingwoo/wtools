const URL_PKI = new URL('../../workers/pki.js', import.meta.url);
const loadError = () => new Error('공개키 모듈을 불러오지 못했습니다. 연결을 확인하고 다시 시도하세요.');

// Each operation owns its Worker, including all secret state and lazy imports.
// Only the explicit online chain action supplies a network callback.
export function runPki(action, payload, signal, request) {
  if (typeof Worker === 'undefined') throw new Error('이 브라우저는 Web Worker를 지원하지 않습니다.');
  if (Object.values(payload).some(v => typeof v === 'string' && v.length > 16 * 1024 * 1024))
    throw new Error('입력은 항목당 최대 16,777,216자입니다.');
  return new Promise((resolve, reject) => {
    let worker;
    const finish = (error, result) => {
      signal?.removeEventListener('abort', abort);
      worker?.terminate();
      worker = null;
      if (error) reject(error);
      else resolve(result);
    };
    const abort = () => finish(new DOMException('작업이 취소되었습니다.', 'AbortError'));
    if (signal?.aborted) return abort();
    try {
      worker = new Worker(URL_PKI, { type: 'module' });
      signal?.addEventListener('abort', abort, { once: true });
      worker.onerror = event => { event.preventDefault(); finish(loadError()); };
      worker.onmessageerror = () => finish(loadError());
      worker.onmessage = async ({ data }) => {
        if (data.request) {
          if (action !== 'chain' || !request) return finish(new Error('온라인 검사를 선택하지 않았습니다.'));
          try {
            const response = await request(data.url, data.options, signal);
            worker?.postMessage({ response }, [response.bytes.buffer]);
          } catch (error) { worker?.postMessage({ error: error.message }); }
          return;
        }
        finish(data.error ? new Error(data.error) : null, data.result);
      };
      worker.postMessage({ action, payload, online: action === 'chain' && !!request });
    } catch { finish(loadError()); }
  });
}
