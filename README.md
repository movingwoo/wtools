# W-Tools

**브라우저에서 동작하는 개발 도구 모음집**

**[W-Tools 열기](https://wtools.movingwoo.com/)** · [전체 도구와 사용 범위](FEATURES.md) · [릴리스 다운로드](https://github.com/movingwoo/wtools/releases)

## 사용법

- **도구 찾기** — `/`를 눌러 도구 이름이나 키워드, 카테고리를 검색합니다. 초성 검색도 가능하며 자주 쓰는 도구는 즐겨찾기 저장할 수 있습니다.
- **파일 열기** — 파일을 선택하거나 입력 영역에 끌어놓습니다. 클립보드에 저장된 내용을 붙여넣을 수 있습니다.
- **결과 이어 쓰기** — 결과에 **다른 도구로 보내기**가 보이면 연관된 다른 도구로 내보낼 수 있습니다.

## 입력과 개인정보

대부분의 도구는 입력과 파일을 브라우저단에서만 처리합니다.  
외부 서버와 통신하는 유일한 예외는 아래 두 도구입니다.

| 실행한 작업 | 외부로 전달되는 정보 |
|---|---|
| DNS over HTTPS의 **조회** | Cloudflare에 도메인, 레코드 유형과 접속 IP가 전달됩니다. |
| 인증서 체인의 **온라인 AIA·OCSP·CRL 확인** | 인증서에 기록된 서버로 조회 요청을 보냅니다. 서버에 접속 IP와 OCSP 인증서 식별자가 전달될 수 있습니다. |

PEM·JWK처럼 개인키를 담을 수 있는 값은 보낼 때마다 동의를 받으며 즐겨찾기, 메뉴 접힘 상태와 테마는 브라우저에 저장합니다.
민감한 실사용 키는 별도로 검증된 전용 도구에서 관리해야 합니다.  
형식별 제한과 주의 사항은 [도구별 안내](FEATURES.md)를 확인하세요.

## 브라우저와 오프라인 사용

Chrome·Edge 110, Firefox 115, Safari 16.4(macOS·iOS) 이상을 지원합니다.  
카메라, 클립보드, WebCrypto, 서비스 워커 등은 HTTPS 또는 localhost에서 사용을 권장합니다.

업데이트 후 새 버전을 적용하면 이전 도구 캐시가 삭제됩니다.  
외부 조회에는 항상 인터넷 연결이 필요합니다.

## 직접 실행

저장소 루트 또는 [릴리스](https://github.com/movingwoo/wtools/releases) 파일 압축을 풀어 실행합니다. 

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

ES 모듈을 사용하므로 `index.html`을 파일로 직접 열면 정상 작동하지 않습니다.  
빌드나 패키지 설치는 필요하지 않습니다.

- [정적 호스팅 안내](STATIC_HOSTING.md)에서 ZIP 확인, 배포와 업데이트 방법을 확인할 수 있습니다.
- [개발 가이드](https://github.com/movingwoo/wtools/blob/main/DEVELOPMENT_GUIDE.md)에서 도구 추가, 테스트와 배포 기준을 다룹니다.
- [변경 이력](https://github.com/movingwoo/wtools/blob/main/CHANGELOG.md)에서 버전별 변경 사항을 확인할 수 있습니다.

## 라이선스

프로젝트 코드는 [MIT 라이선스](LICENSE)를 따릅니다.  
글꼴·단어 목록·표준 데이터의 출처와 이용 조건은 [제3자 자료 고지](THIRD_PARTY_NOTICES.md)에 있습니다.
