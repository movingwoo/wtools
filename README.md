# W-Tools

W-Tools는 브라우저에서 바로 실행되는 개발자 유틸리티 모음입니다.  
모든 처리는 클라이언트에서 이루어지며, 입력 데이터는 서버로 전송되지 않습니다.

다만 네트워크 조회 자체가 핵심인 도구는 예외입니다.  
예를 들어 `DNS over HTTPS 조회`는 입력한 도메인을 Cloudflare DoH로 질의하고, 인증서 온라인 검사는 인증서에 기록된 AIA·OCSP·CRL 주소로 요청합니다.  
이처럼 외부 통신이 필요한 도구는 이름과 설명에 해당 사실을 명시합니다.

W-Tools는 별도의 빌드 과정이 없는 순수 정적 사이트로 HTML과 Vanilla JavaScript ES 모듈로 구성되어 있습니다.  
서비스 워커를 통해 오프라인 사용을 지원하며 PWA로 설치할 수 있습니다.
설치 시 홈·검색에 필요한 최소 파일만 저장합니다. 도구·암호 알고리즘·큰 데이터는 온라인에서
해당 기능을 한 번 실행한 뒤 오프라인으로 사용할 수 있습니다. 처음 쓰는 기능은 연결이 필요하며,
미캐시 오류가 나타나면 온라인으로 돌아온 뒤 다시 시도하세요.
새 버전을 적용하면 이전 도구 캐시는 비우므로 필요한 기능을 온라인에서 다시 실행하세요.

링크: [https://wtools.movingwoo.com](https://wtools.movingwoo.com)

호환되는 표준 결과는 `다른 도구로 보내기`로 이어서 처리할 수 있습니다.  
전달값은 URL이나 영구 저장소에 기록하지 않고 현재 탭의 메모리에서 한 번만 사용합니다.  
PEM·JWK처럼 키가 포함될 수 있는 값은 매번 추가 동의를 받아야 전달됩니다.  
파일 입력 도구는 끌어놓기와 클립보드 파일 붙여넣기를 공통으로 지원합니다.

전체 도구 목록은 [FEATURES.md](FEATURES.md), 릴리즈별 변경 사항은 [CHANGELOG.md](CHANGELOG.md)에서 확인할 수 있습니다.  
코드 분리·크기 예산·외부 의존성 교체와 릴리즈 기준은 [DEVELOPMENT_GUIDE.md](DEVELOPMENT_GUIDE.md)를 따릅니다.

## 기능 카테고리

| 카테고리 | 예시 |
|---|---|
| 인코딩 / 디코딩 | Base64, URL, JWT 생성·검증, 모스 부호, 진법 변환 |
| 데이터 포맷 변환 | JSON↔YAML↔XML↔CSV↔TOML↔ENV, JSON Lines/NDJSON 파일 청크 변환·직접 저장, RFC 9535 JSONPath/JMESPath, JSON Schema, 색상, 단위 |
| 코드 포맷팅 / 개발 유틸 | JSON/SQL/JS 포맷터, 통합 Diff, 정규식, 시간대별 Crontab, Docker, cURL↔fetch |
| 문자열 / 텍스트 | 대소문자, Slugify, 통계, 이모지, ASCII 텍스트 배너 |
| 해싱 | MD/SHA/SHA3, HMAC, 파일 체크섬 |
| 암호화 / 복호화 | AES, RSA, PGP, 비밀번호 해시, 토큰·패스프레이즈, TOTP/HOTP |
| 공개키 / 인증서 | X.509, PKCS#10 CSR, 키·인증서 일치, 신뢰 앵커·호스트명·AIA·OCSP·CRL 체인 검증, ASN.1, PEM↔Hex, SSH 키 |
| 네트워크 | 서브넷, CIDR, MAC, DNS, User-Agent |
| 날짜 / 시간 | Unix 타임스탬프, Filetime, 시간대, 스톱워치 |
| 이미지 / 미디어 / QR | QR 생성, QR·바코드 카메라 인식, 이미지 포맷·크기·회전·자르기 변환 |
| 수학 / 논리 / 랜덤 | 통계, 비트 연산, 수식 계산, 범용 단위 변환, 랜덤 생성 |
| 압축 / 아카이브 | Gzip, Brotli·Zstandard 압축/해제, Bzip2 해제, LZMA, LZ4, Zip, Tar |

## 지원 브라우저

빌드 및 트랜스파일 과정이 없으므로 브라우저가 소스를 그대로 실행합니다.  
따라서 사용하는 JavaScript 문법과 Web API가 곧 최소 지원 사양이 됩니다.

| 브라우저 | 최소 버전 |
|---|---|
| Chrome / Edge | 110 (2023-02) |
| Firefox | 115 (2023-07) |
| Safari (macOS / iOS) | 16.4 (2023-03) |

이 선에서 정규식 후방 탐색, `structuredClone`, `Array.prototype.findLast`, `toSorted` / `toReversed` / `with`, import maps를 사용할 수 있습니다.  
`Intl.Segmenter`는 Firefox 125부터 지원되므로 사용하는 곳에서는 `typeof` 가드로 감싸 둡니다.

기준선을 넘는 문법은 사용하지 않습니다.  
도구 메타데이터만 첫 화면에서 읽고 구현 모듈은 도구를 열 때 가져옵니다. 기준선을 넘는
문법은 해당 도구의 로드를 중단하므로 여전히 허용하지 않지만, 한 모듈의 장애가 홈과 다른
도구까지 중단시키지는 않습니다.

Argon2와 BLAKE·xxHash는 WebAssembly 없이 브라우저의 JavaScript Worker에서 실행됩니다.

JSON Lines 파일 변환의 `디스크 직접 저장`은 File System Access API를 제공하는 브라우저에서만 표시된 경로로 스트리밍합니다. 지원하지 않는 Firefox·Safari에서는 모든 기능을 사용할 수 있지만 결과를 128 MiB 이하의 Blob으로 내려받는 호환 방식을 선택해야 합니다.

## 로컬에서 실행

정적 파일로 구성되어 있으므로 원하는 정적 HTTP 서버로 실행할 수 있습니다.  
ES 모듈은 `file://` 환경에서 올바르게 동작하지 않으므로 `index.html`을 직접 열지 마세요.

```bash
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000에 접속합니다.
```

## 릴리즈 파일

[GitHub Releases](https://github.com/movingwoo/wtools/releases)에는 앞으로 발행되는 릴리즈부터
소스 압축 파일과 별도로 `wtools-vX.Y.Z-static.zip` 정적 호스팅 묶음과 SHA-256 체크섬을
제공합니다. 운영체제와 관계없이 같은 ZIP을 사용할 수 있으며, 압축을 푼 뒤 정적 웹 서버
또는 HTTPS 호스팅에 그대로 배포합니다. 자세한 실행 조건과 무결성 확인 방법은
[STATIC_HOSTING.md](STATIC_HOSTING.md)를 참고하세요.

## 검사

다음 명령은 외부 패키지 없이 도구 ID와 카테고리, 테스트 의존성 버전·무결성, 정적 자산과 서비스 워커 캐시 목록을 검사합니다.
HTML과 CSP, 모듈·Worker 경로를 확인하고 외부 코드 로드나 제3자 배포본이 들어오면 실패합니다.
표준 데이터, FIGlet 글꼴, EFF 단어 목록과 사용자가 실행하는 DNS·인증서 조회는 그대로 지원합니다.

```bash
python3 scripts/validate_static.py
```

브라우저 테스트는 별도의 패키지로 분리되어 있으며 루트와 `tests/.node-version`에 고정된 Node.js 22(CI와 동일한 버전)가 필요합니다. `tests/.node-version`은 `cd tests` 뒤에도 버전 관리자가 Node 22를 선택하게 하며, 다른 메이저에서는 설치가 즉시 실패합니다. 의존성은 추적되는 `package-lock.json`을 기준으로 설치합니다. CI는 Playwright 버전과 digest가 고정된 공식 컨테이너를 사용해 브라우저와 Linux 의존성을 실행 중에 다시 내려받지 않습니다.

```bash
cd tests
npm ci
npm run test:collect -- --project=chromium
npx playwright install chromium
npx playwright test --project=chromium
```

CI와 동일한 세 브라우저 구성을 검사하려면 `npx playwright install chromium firefox webkit`으로 브라우저를 설치한 뒤 `npx playwright test`를 실행합니다.

GitHub Actions는 모든 PR과 `main` 브랜치 푸시에서 정적 검사, JavaScript 구문 검사, 공백 오류 검사와 배포 ZIP의 SHA-256 및 HTTP 응답 검사를 실행합니다.
고정된 컨테이너에서 Chromium 전체 테스트와 Firefox·WebKit 핵심 테스트를 실행하며 배포 목록 밖의 스크립트와 스타일 요청도 확인합니다.
GitHub Pages는 배포 직전에 정적 검사를 다시 실행하고 `tests/`와 `scripts/`를 제외한 사이트 파일과 문서를 게시합니다.

매주 정기 호환성 잡은 digest로 고정한 Playwright 1.32.3 컨테이너의 Chromium 112
(Chrome 110에 가장 가까운 제공 엔진)·WebKit 16.4와 Playwright 1.36.0 컨테이너의 Firefox 115에서
홈·직접 도구 URL·지연 로드와 핵심 API를 실행합니다. `scripts/check_browser_compat.mjs`는
최소 버전 이후 전역 API와 `Intl.Segmenter` 무가드 사용을 정적으로 차단합니다. 실제 Safari는
Linux CI에서 실행할 수 없어 같은 버전의 Playwright WebKit을 대리 엔진으로 사용합니다.

도구는 외부 런타임 라이브러리 없이 브라우저 API와 자체 모듈로 실행됩니다.
브라우저 테스트에서는 외부 요청을 모의 응답으로 처리하고 매일 야간 검사에서 운영 보안 헤더를 확인합니다.
테스트 패키지는 [테스트 전용 등록부](https://github.com/movingwoo/wtools/blob/main/tests/dependencies.json)에 고정하며 매일, 수동 점검 시, 릴리즈 전에 감사를 실행합니다. 갱신 절차는 [DEPENDENCY_UPDATE.md](DEPENDENCY_UPDATE.md)를 참고하세요.
의존성·표준 점검은 GitHub Actions에서 `Monthly dependency and standards review` → `Run workflow`를 선택해 수동으로만 실행합니다.
이 작업은 테스트 패키지를 npm·OSV·GitHub Advisory와 함께 감사하고,
WHATWG 압축 표준·관련 WPT·RFC 1950/1951/1952/7932/9841 본문과 정오표·PKWARE ZIP APPNOTE·LZMA 규격을 최신 검토본과 대조하며,
Zstandard RFC 8878/9659 본문·정오표·후속 RFC 관계, LZ4 프레임/블록 명세,
Bzip2 매뉴얼과 구형 랜덤화 표 원본도 확인합니다. Zstandard·LZ4의 릴리즈·변경 이력·보안 공지와
Bzip2 배포·변경 이력·공식 개발 메일의 전체 공개 아카이브를 비교해 과거 공지 수정도 감지합니다.
LZMA SDK 규격 안내·7-Zip 릴리즈/보안 공지·XZ 형식 문서/보안 공지의 변경도 확인합니다.
Brotli의 후속 RFC 관계·Google Brotli 릴리즈 본문과 보안 공지도 확인합니다. RFC 9841의
공유 사전·큰 윈도·컨테이너 확장은 현재 도구의 지원 범위에 추가하지 않습니다.
대표 벡터에는 LZMA·Brotli·Zstandard·Bzip2·LZ4 교차 검증과 대용량·다운로드 회귀 테스트가 포함됩니다.
Brotli의 표준 사전과 변환표는 RFC 7932에서 고정한 데이터이며 주기적으로 갱신하는 목록이 아닙니다.
PR마다 로컬 데이터 해시를 검사하고, Worker는 사전 다운로드에 SHA-384 무결성 검사를 적용합니다.
공지 변경은 담당자 검토를 요청하는 실패로 알리며 코덱이나 의존성을 자동 교체하지 않습니다.
분기 검토 기한이 지난 User-Agent·IANA 참조표·브라우저/CI 기준선을 실패로 알립니다.
릴리즈 산출물은 최근 8일 이내의 최소 브라우저 호환성 워크플로 성공 이력이 있어야 게시됩니다.

## 구조

```
index.html          진입점 (사이드바 + 콘텐츠 영역)
css/style.css       스타일 (시스템 연동 + 수동 라이트/다크)
js/core.js          도구 등록 프레임워크 + 공통 UI 빌더 + 유틸
js/main.js          해시 기반 라우터 / 사이드바 / 홈 화면
js/tool-manifest.js 검색·홈용 도구 메타데이터와 지연 로드 모듈 매핑(자동 생성)
js/theme.js         초기 테마 적용 + 시스템/라이트/다크 전환
js/tools/*.js       카테고리별 도구 구현 (모듈별로 분리)
js/lib/**           DOM과 분리한 자체 알고리즘·포맷 구현
js/workers/**       계산량이 큰 자체 구현의 모듈 Worker 진입점
assets/             아이콘·이미지·글꼴·표준 데이터와 단어 목록
manifest.json       PWA 매니페스트 (설치, 아이콘, 테마 색상)
sw.js               서비스워커; 최소 shell 사전 캐시 + 사용한 도구의 runtime 캐시
tests/              Playwright 브라우저 테스트 (CI 전용, 자체 package.json — 사이트 배포와 무관)
tests/dependencies.json  Playwright·axe-core 버전·SHA-512·라이선스 등록부
scripts/            의존성 없는 저장소·정적 사이트 검증 스크립트
.github/workflows/  PR 검사, Pages 배포, nightly 운영 점검, 최소 브라우저 점검, 수동 의존성·표준 점검
DEVELOPMENT_GUIDE.md 구현 구조, 크기 예산, 의존성 교체 및 릴리즈 규칙
```

### 암호 도구의 지원 범위

Ed25519 키 생성·서명·검증과 공개키 복원은 WebCrypto를 우선 사용합니다. 브라우저에서 지원하지 않는 연산은 자체 구현으로 처리합니다.
Ed25519 서명은 64바이트 raw 형식입니다. JWK로 변환할 때 개인키에서 공개키 `x`와 RFC 7638 지문을 복원합니다.

PGP 키 생성과 메시지 암복호화는 기존 도구와 호환되는 OpenPGP v4 ASCII Armor 형식을 사용합니다.
Curve25519 또는 RSA 4096 키를 생성합니다. **패스프레이즈를 비우면 개인키가 암호화되지 않습니다.**
기존 Curve25519·RSA(2048~8192비트) 키와 무결성 검사가 있는 AES 메시지를 처리합니다.
평문은 줄바꿈을 CRLF로 변환한 뒤 UTF-8 기준 최대 16 MiB입니다. 암호문은 최대 33,554,432자, 키는 최대 1,048,576자, 패스프레이즈는 UTF-8 기준 최대 64 KiB입니다.
PGP 메시지 서명·발신자 검증은 제공하지 않습니다. 복호화에 성공해도 발신자의 신원은 확인되지 않습니다.
자체 구현은 독립 보안 감사를 받지 않았습니다. 민감한 실사용 키는 별도로 검증된 전용 도구에서 관리하세요.

BLAKE2·BLAKE3·xxHash와 비밀번호 해시(Argon2, bcrypt, WebCrypto PBKDF2)는 취소 가능한 Worker에서 실행합니다. 각 기능을 온라인에서 한 번 실행한 뒤에는 오프라인에서도 사용할 수 있습니다.
Argon2d·i·id는 버전 19의 PHC 형식을 사용합니다. 생성할 때 메모리 1~1024 MiB, 반복 1~20회, 병렬도 1~16을 정수로 입력합니다.
검증할 때는 해시에 기록된 설정을 사용합니다. 메모리는 병렬도당 최소 8 KiB, 전체 최대 1024 MiB이며 반복과 병렬도 상한은 생성할 때와 같습니다.
**bcrypt는 UTF-8 기준 앞 72바이트만 사용합니다.** 이 범위를 넘으면 경고를 표시하며, 뒤쪽만 다른 비밀번호도 일치할 수 있습니다.
새 bcrypt 해시의 Cost는 4~15(기본 12)입니다. 기존 해시의 Cost가 16 이상이면 긴 계산을 시작하기 전에 고비용 검증을 허용해야 합니다.
RSA 키 생성·서명, JWT 서명·검증과 인증서 도구는 WebCrypto와 자체 공개키 모듈을 사용합니다.
WebCrypto 작업은 HTTPS 또는 localhost에서 실행하세요. CSR 생성은 RSA 2048비트 이상과 EC P-256·P-384·P-521을 지원합니다.
인증서 체인 검증은 로컬에서 실행하며, 온라인 검사를 직접 선택한 경우에만 AIA·OCSP·CRL 주소로 요청합니다.
신뢰 여부는 직접 입력한 앵커를 기준으로 판단합니다. 운영체제나 브라우저의 인증서 신뢰 정책과 결과가 다를 수 있습니다.

### 기타 계산 모듈

MD/SHA·HMAC·AES·DES/3DES·Blowfish를 WebCrypto와 자체 구현으로 처리하며, Brotli·Zstandard·Bzip2·LZ4·LZMA·gzip·zlib·raw DEFLATE와 YAML·TOML·JSONPath·JMESPath·JSON Schema는 자체 엔진을 필요한 순간에 불러옵니다.
해시 텍스트·암호 평문은 최대 16 MiB, 키·비밀번호는 최대 64 KiB이며 큰 계산은 취소 가능한
Worker에서 실행합니다. 파일 해시는 같은 자체 구현으로 2 MiB씩 읽습니다. DES/3DES/Blowfish의
비밀번호 Hex 출력도 salt를 포함하며, 이전 버전에서 salt 없이 만든 Hex는 복원할 수 없습니다.
Brotli는 해제 출력 메모리를 확보하기 전에 128 MiB·압축률 200:1 상한을 검사합니다. 표준 사전을 포함한
일반 `.br` 스트림을 지원하며, 공유 사전·확장 윈도 형식은 지원하지 않습니다.
Zstandard·Bzip2·LZ4도 자체 코덱과 취소 가능한 Worker를 사용하며, 해제 중 128 MiB·압축률 200:1
상한과 형식별 체크섬을 검사합니다. Zstandard·LZ4 외부 사전은 지원하지 않습니다.

## 새 도구 추가

새 도구는 `js/tools/` 아래의 해당 모듈에서 `tool({...})`을 호출하여 등록합니다.

```js
import { tool, makeIO } from '../core.js';

tool({
  id: 'my-tool', cat: '문자열 / 텍스트', name: '내 도구',
  desc: '설명', keywords: '검색 키워드',
  render(root) {
    makeIO(root, {
      inputs: [{ id: 'input', label: '입력' }],
      process(text) { return text.toUpperCase(); },
    });
  },
});
```

도구를 등록한 뒤 `node scripts/generate_tool_manifest.mjs`를 실행하면 사이드바, 검색,
라우팅과 지연 로드 매핑이 갱신됩니다.

타이머, 네트워크 요청, 관찰자 및 오브젝트 URL처럼 종료 처리가 필요한 리소스를 사용한다면 `render(root)`에서 정리 함수를 반환해야 합니다.  
반환된 함수는 다른 라우트로 이동할 때 자동으로 호출됩니다.

`makeIO()`의 `process`가 Promise를 반환하면 처리 상태 표시, 실행 버튼 잠금, 최신 입력의 후속 실행 및 보조 기술 알림이 자동으로 적용됩니다.

## 라이선스

프로젝트 코드는 [MIT License](LICENSE)를 따릅니다.  
저장소에 포함된 EFF 단어 목록·FIGlet 글꼴·이모지 검색 데이터의 출처와 별도 라이선스는
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)를 참고하세요.
