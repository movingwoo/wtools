// Playwright의 serviceWorkers:'block'은 쓸 수 없다. 그 옵션은 모든 문서에
// `navigator.serviceWorker.register = ...` init 스크립트를 주입하는데,
// markdown-html 미리보기처럼 sandbox 속성이 빈 iframe에서는 navigator.serviceWorker를
// 읽는 것 자체가 SecurityError라 pageerror가 난다. 같은 일을 예외에 안전하게 한다.
const blockServiceWorker = () => {
  try {
    if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {});
  } catch {
    // 샌드박스 프레임에서는 navigator.serviceWorker 접근 자체가 막혀 있다. 그러면 등록도 불가능하다.
  }
};

export const serviceWorkerFixture = {
  allowServiceWorker: [false, { option: true }],
  _serviceWorker: [async ({ page, baseURL, allowServiceWorker }, use) => {
    if (!allowServiceWorker) await page.addInitScript(blockServiceWorker);
    // Tests may install more specific routes for explicit network tools. Reject
    // unmocked external requests. Routing also keeps the HTTP cache from masking
    // missing or corrupted Cache Storage entries during offline tests.
    const origin = new URL(baseURL).origin;
    await page.route(url => /^https?:$/.test(url.protocol) && url.origin !== origin, route => route.abort());
    await use();
  }, { auto: true }],
};
