// 테스트 의존성은 scripts/validate_static.py가 잠금 파일과 대조한다.
globalThis.WTOOLS_DEPENDENCIES = {
  "cdn": {},
  "vendored": {},
  "tests": {
    "playwright": {
      "package": "@playwright/test",
      "version": "1.62.1",
      "source": "https://registry.npmjs.org/@playwright/test/-/test-1.62.1.tgz",
      "integrity": "sha512-DTcUc8qii+cpHvtOwggMtBRMjKZHXYWdw8syRYu2vtzuq4Wxphqq4NfCs5Zt44L6mA8rfDfj+PHnxFc/FeK6mQ==",
      "license": "Apache-2.0",
      "use": "브라우저 기능·호환성 회귀 테스트"
    },
    "axeCore": {
      "package": "axe-core",
      "version": "4.10.3",
      "source": "https://registry.npmjs.org/axe-core/-/axe-core-4.10.3.tgz",
      "integrity": "sha512-Xm7bpRXnDSX2YE2YFfBk2FnF0ep6tmG7xPh8iHee8MIcrgq762Nkce856dYtJYLkuIoYZvGfTs/PbZhideTcEg==",
      "license": "MPL-2.0",
      "use": "WCAG 자동 접근성 검사"
    }
  },
  "reviewed": "2026-09-04"
};

Object.freeze(globalThis.WTOOLS_DEPENDENCIES.cdn);
Object.freeze(globalThis.WTOOLS_DEPENDENCIES.vendored);
Object.freeze(globalThis.WTOOLS_DEPENDENCIES.tests);
Object.freeze(globalThis.WTOOLS_DEPENDENCIES);
