# W-Tools 정적 호스팅 안내

Windows, macOS, Linux에서 같은 ZIP을 사용할 수 있습니다. 소스 빌드나 패키지 설치는 필요 없습니다.

## 1. ZIP 내려받기와 확인

[릴리스 목록](https://github.com/movingwoo/wtools/releases)에서 같은 버전의 `wtools-vX.Y.Z-static.zip`과 `.zip.sha256` 파일을 한 폴더에 받으세요. 명령의 `vX.Y.Z`를 받은 버전으로 바꿉니다.

```bash
# macOS
shasum -a 256 -c wtools-vX.Y.Z-static.zip.sha256

# Linux
sha256sum -c wtools-vX.Y.Z-static.zip.sha256
```

Windows에서는 PowerShell로 계산한 해시와 `.sha256` 파일의 첫 번째 값을 비교하세요.

```powershell
Get-FileHash .\wtools-vX.Y.Z-static.zip -Algorithm SHA256
```

값이 일치하면 압축을 풉니다. `wtools-vX.Y.Z/` 안에 `index.html`, `js/`, `css/`, `assets/`, 서비스 워커와 [도구별 안내](FEATURES.md)가 있습니다.

## 2. 내 컴퓨터에서 실행

`index.html`이 있는 폴더에서 HTTP 서버를 시작하세요. ES 모듈은 `file://`로 직접 열면 정상 작동하지 않습니다.

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

[홈](http://localhost:8000/)에서 도구를 검색하고 [JSON 도구](http://localhost:8000/#/tool/json-format)를 새로고침해 보세요. 서버를 종료할 때는 터미널에서 `Ctrl+C`를 누릅니다.

## 3. 웹 서버에 배포

폴더 안의 파일을 경로 구조 그대로 올리세요. 자바스크립트 파일은 서버가 JavaScript MIME 유형으로 제공해야 합니다. 카메라, 클립보드, WebCrypto, 서비스 워커와 앱 설치 기능에는 HTTPS 또는 localhost를 사용하세요.

### 응답 헤더

운영 HTML 응답에 다음 헤더를 각각 한 번씩 설정하세요. QR·바코드 스캔에는 같은 출처의 카메라 사용 권한이 필요합니다.

```text
Content-Security-Policy: frame-ancestors 'none'
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(self), geolocation=(), microphone=(), payment=(), usb=()
```

앱은 같은 출처에서 스크립트와 Worker를 불러옵니다. 호스팅 서비스가 외부 분석 스크립트나 인라인 코드를 삽입하면 앱의 콘텐츠 보안 정책이 차단할 수 있습니다. 자동 삽입 설정을 확인하고 기존 정책은 유지하세요.

소스 저장소가 있다면 루트에서 주소를 바꿔 헤더 누락, 중복과 설정값을 검사할 수 있습니다. 검사 스크립트는 배포 ZIP에 포함되지 않습니다.

```bash
python3 scripts/check_security_headers.py --url https://example.com/
```

## 4. 업데이트와 오프라인 확인

1. 새 ZIP의 체크섬을 확인한 뒤 이전 배포 파일 전체를 새 버전으로 교체하세요.
2. 온라인에서 홈과 도구 바로가기를 열고 새 버전이 적용됐는지 확인하세요. 이전 창이 남아 있다면 모두 닫고 다시 여세요.
3. 버전이 바뀌면 이전 캐시가 삭제됩니다. 오프라인에서 사용할 작업을 온라인에서 한 번 실행한 뒤 연결을 끊고 다시 실행해 보세요.

DNS over HTTPS와 인증서 온라인 확인(AIA·OCSP·CRL)에는 인터넷 연결이 필요합니다. [사용법과 외부 전송 정보](README.md)에서 어떤 정보가 전송되는지 확인하세요.

[프로젝트 라이선스](LICENSE) · [제3자 자료 고지](THIRD_PARTY_NOTICES.md)
