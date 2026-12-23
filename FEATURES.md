# W-Tools 도구 안내

12개 분야의 도구 130개입니다. 도구 이름을 누르면 [W-Tools](https://wtools.movingwoo.com/)에서 해당 도구가 열립니다.
사이드바에서 카테고리 이름을 검색하거나 `한글도구`, `ㅎㄱㄷㄱ`처럼 붙여 쓴 이름이나 초성으로 도구를 찾을 수 있습니다.
파일 입력, 결과 전달과 오프라인 사용법은 [시작 안내](README.md)를 참고하세요.

| 분야 | 도구 수 | 분야 | 도구 수 |
|---|---:|---|---:|
| [인코딩 / 디코딩](#encoding) | 15 | [공개키 / 인증서](#pki) | 9 |
| [데이터 포맷 변환](#data) | 10 | [네트워크](#network) | 14 |
| [코드 포맷팅 / 개발 유틸리티](#code) | 16 | [날짜 / 시간](#time) | 6 |
| [문자열 / 텍스트](#text) | 11 | [이미지 / 미디어 / QR](#media) | 10 |
| [해싱](#hash) | 6 | [수학 / 논리 / 랜덤](#math) | 8 |
| [암호화 / 복호화](#crypto) | 15 | [압축 / 아카이브](#archive) | 10 |

<a id="encoding"></a>

## 인코딩 / 디코딩

| 도구 | 지원 범위 |
|---|---|
| [Base64 인코딩/디코딩](https://wtools.movingwoo.com/#/tool/base64) | UTF-8 텍스트, 표준·URL-safe·사용자 지정 알파벳, 패딩 생략 |
| [Base32 인코딩/디코딩](https://wtools.movingwoo.com/#/tool/base32) | RFC 4648 표준·Extended Hex·사용자 지정 알파벳, 패딩 생략 |
| [Base58 인코딩/디코딩](https://wtools.movingwoo.com/#/tool/base58) | 비트코인·리플·플리커 알파벳, Base58Check 생성과 검증 |
| [Base85 인코딩/디코딩](https://wtools.movingwoo.com/#/tool/base85) | Ascii85, Adobe 구분자, Z85의 4바이트와 5자 단위 변환 |
| [URL 인코딩/디코딩](https://wtools.movingwoo.com/#/tool/url-encode) | 전체 인코딩 모드에서 +는 공백으로 복원하고, 구조 유지 모드에서는 예약 문자 보존 |
| [URL 파서](https://wtools.movingwoo.com/#/tool/url-parser) | 프로토콜, 사용자 정보, 포트, 경로, 쿼리 매개변수, 프래그먼트 |
| [Punycode / IDN 변환](https://wtools.movingwoo.com/#/tool/punycode) | 도메인·URL 변환, 길이와 금지 문자 검사, NFC 정규화, 문자 체계 혼용 경고 |
| [HTML 엔티티 인코딩/디코딩](https://wtools.movingwoo.com/#/tool/html-entities) | 이름·10진수·16진수 엔티티 복원, 비ASCII 문자 변환 |
| [Quoted-Printable 인코딩/디코딩](https://wtools.movingwoo.com/#/tool/quoted-printable) | 본문(RFC 2045), 헤더의 encoded-word(RFC 2047) |
| [Unicode 이스케이프](https://wtools.movingwoo.com/#/tool/unicode-escape) | 기본 이스케이프, ES6 코드 포인트, U+ 표기 |
| [모스 부호 인코딩/디코딩](https://wtools.movingwoo.com/#/tool/morse) | 글자는 공백, 단어는 /로 구분 |
| [텍스트 ↔ 이진수 변환](https://wtools.movingwoo.com/#/tool/text-binary) | 8비트 단위 변환과 구분자 선택 |
| [진법 변환](https://wtools.movingwoo.com/#/tool/base-convert) | 입력 진법 지정, 음수와 큰 정수, 여러 진법 동시 표시 |
| [로마 숫자 변환](https://wtools.movingwoo.com/#/tool/roman) | 아라비아 숫자와 로마 숫자 양방향 변환 |
| [JWT 인코딩/디코딩/검증](https://wtools.movingwoo.com/#/tool/jwt) | HS·RS·PS·ES 계열, 예상 알고리즘과 발급자·대상·주체, 시간 오차 설정 |

Base32와 Base64는 끝의 패딩을 생략할 수 있습니다. 패딩을 쓰면 길이와 위치가 맞아야 합니다.
사용자 지정 알파벳에는 공백과 `=`를 제외한 서로 다른 문자를 지정하세요.
JWT를 디코딩하면 내용을 읽을 수 있습니다. 신뢰 여부를 판단할 때는 서명과 클레임의 검증 결과를 모두 확인하세요.

<a id="data"></a>

## 데이터 포맷 변환

| 도구 | 지원 범위 |
|---|---|
| [JSONPath / JMESPath 테스터](https://wtools.movingwoo.com/#/tool/json-query) | RFC 9535 JSONPath의 주요 선택자·필터와 JMESPath 1.0 내장 함수 26개 |
| [JSON Schema 검증 / 샘플 생성](https://wtools.movingwoo.com/#/tool/json-schema) | Draft 4·6·7·2019-09·2020-12, 로컬 참조, 조건·조합 검증과 샘플 생성 |
| [JSON ↔ YAML ↔ XML ↔ CSV ↔ TOML ↔ ENV](https://wtools.movingwoo.com/#/tool/data-convert) | JSON, YAML 단일 문서, XML, 구분자·헤더를 지정한 CSV, TOML 1.0, 문자열 값의 .env |
| [JSON Lines / NDJSON 변환](https://wtools.movingwoo.com/#/tool/json-lines) | 텍스트와 파일 변환, 오류 행 표시, 진행률과 취소, 직접 저장 또는 다운로드 |
| [리스트 변환기](https://wtools.movingwoo.com/#/tool/list-convert) | 입출력 구분자, 정렬, 중복 제거, 따옴표로 감싸기 |
| [To/From 테이블 변환](https://wtools.movingwoo.com/#/tool/table-convert) | Markdown·HTML·ASCII 표 출력, Markdown 표 역변환 |
| [색상 변환기](https://wtools.movingwoo.com/#/tool/color-convert) | 색상 코드 변환과 미리보기 |
| [데이터 단위 변환기](https://wtools.movingwoo.com/#/tool/data-unit) | 10진 단위와 2진 단위 환산 |
| [IP 주소 형식 변환](https://wtools.movingwoo.com/#/tool/ip-format) | IPv4와 32비트 정수 입력, 2·10·16진수, IPv6 매핑과 6to4 |
| [색상 대비 검사기 (WCAG)](https://wtools.movingwoo.com/#/tool/color-contrast) | 명암 대비율과 텍스트 크기별 AA·AAA 판정 |

### 데이터 형식과 크기 제한

- **YAML과 TOML** — YAML 1.2의 한 문서에서 기본 자료형, 안전한 표준 태그, 앵커·별칭·병합과 블록 문자열을 처리합니다. TOML 1.0은 날짜·시간, 점으로 연결한 키, 테이블 배열과 여러 줄 문자열을 지원합니다.
- **CSV와 XML** — CSV는 구분자와 헤더를 선택할 수 있습니다. 비어 있거나 중복된 헤더는 자동으로 보정합니다. XML 속성은 `@`로 시작하는 키, 반복 요소는 배열로 읽습니다.
- **레코드 파일** — NDJSON·JSON 배열·CSV 파일은 최대 512 MiB까지 512 KiB씩 읽습니다. YAML은 최대 32 MiB까지 한 번에 읽습니다. 호환 다운로드는 결과가 128 MiB 이하여야 합니다. 더 큰 결과는 File System Access API를 지원하는 브라우저에서 **디스크 직접 저장**을 선택하세요.

<details>
<summary>JSON 질의와 스키마의 세부 지원 범위</summary>

- **JSONPath와 JMESPath** — UTF-8 입력과 출력은 각각 16 MiB, 중첩은 256단계, 평가는 100만 회까지입니다. 안전 정수 범위를 넘는 정수와 유효하지 않은 유니코드는 거부합니다.
- **JSONPath** — 루트·자식·재귀 하강, 이름·와일드카드, 인덱스·슬라이스·합집합, 존재·비교·논리 필터와 `length`·`count`·`value`를 지원합니다. `match`·`search`, JSONPath Plus 전용 선택자와 JavaScript 실행은 지원하지 않습니다. 질의는 최대 16,384자, 선택자 1만 개, 결과 10만 개입니다.
- **JMESPath** — 식별자, 인덱스, 슬라이스, 투영, 필터, 파이프, 논리·비교, 다중 선택을 지원합니다. 표현식은 최대 65,536자, 토큰과 구문 트리 노드는 각각 2만 개입니다.
- **JSON Schema** — 기본 규격은 2020-12입니다. 타입, 열거형, 상수, 숫자·문자열·배열·객체 제약, 의존성, 조합·조건, 로컬 JSON Pointer와 앵커를 검증합니다. `format`과 `content*`는 주석으로 처리합니다. 외부 참조, 중첩 리소스, 동적·재귀 참조, `$vocabulary`, `unevaluated*`, `contentSchema`는 지원하지 않습니다.
- 스키마는 UTF-8 1 MiB, 데이터는 16 MiB까지입니다. 샘플은 최대 10만 노드와 1 MiB까지 생성하며, 검증과 생성은 10초가 지나면 중단합니다.

</details>

<a id="code"></a>

## 코드 포맷팅 / 개발 유틸리티

| 도구 | 지원 범위 |
|---|---|
| [JSON 포맷/압축/트리 뷰어](https://wtools.movingwoo.com/#/tool/json-format) | 들여쓰기, 압축, 접고 펼치는 트리 |
| [XML/CSS/JS/HTML/SQL/YAML 포맷터](https://wtools.movingwoo.com/#/tool/code-format) | XML·CSS·JavaScript·HTML·SQL·YAML, SQL 방언과 MySQL 옵션, 큰 입력 취소 |
| [구문 강조 (Syntax Highlighter)](https://wtools.movingwoo.com/#/tool/syntax-highlight) | 언어 자동 감지와 직접 선택, 일반 텍스트 표시, 밝은 테마와 어두운 테마 |
| [Markdown → HTML 변환기](https://wtools.movingwoo.com/#/tool/markdown-html) | CommonMark·GFM 주요 문법, 표·작업 목록·코드 블록·원본 HTML, 격리된 미리보기 |
| [Markdown 목차 생성기](https://wtools.movingwoo.com/#/tool/markdown-toc) | 제목 단계 선택, 번호 매기기, 중복 제목의 앵커 구분 |
| [HTML 렌더링 / 태그 제거](https://wtools.movingwoo.com/#/tool/html-strip) | 샌드박스 미리보기, script·style 내용과 태그 제거 |
| [Hex 뷰어 (파일 덤프)](https://wtools.movingwoo.com/#/tool/hex-viewer) | xxd 형식의 덤프, 매직 넘버로 파일 형식 판별 |
| [cURL ↔ fetch 변환기](https://wtools.movingwoo.com/#/tool/curl-fetch) | 요청 코드 변환만 수행하며 네트워크 요청은 보내지 않음 |
| [SQL INSERT ↔ JSON/CSV 변환기](https://wtools.movingwoo.com/#/tool/sql-insert-convert) | 열 이름을 명시한 VALUES 구문, 문자열로 읽는 CSV |
| [docker run ↔ docker-compose 변환](https://wtools.movingwoo.com/#/tool/docker-convert) | 이미지, 명령, 포트, 볼륨, 환경 변수와 공통 옵션, 셸 인자 인용 |
| [JSON Diff (구조 비교)](https://wtools.movingwoo.com/#/tool/json-diff) | 객체와 배열의 구조 비교 |
| [텍스트 Diff (라인 비교)](https://wtools.movingwoo.com/#/tool/text-diff) | 줄·단어·문자 비교, 공백 무시, 통합 diff 미리보기와 다운로드 |
| [정규식 테스터 + 치트시트](https://wtools.movingwoo.com/#/tool/regex-tester) | JavaScript 정규식, 캡처 그룹, 치환, 검색 가능한 문법·플래그 치트시트 |
| [Crontab 표현식 생성/설명](https://wtools.movingwoo.com/#/tool/crontab) | 5개 필드, 월·요일 이름, 범위·목록·간격, 시간대와 서머타임 반영 |
| [chmod 계산기](https://wtools.movingwoo.com/#/tool/chmod) | 소유자·그룹·기타 권한과 chmod 명령 표시 |
| [Git 치트시트](https://wtools.movingwoo.com/#/tool/git-cheatsheet) | 기본 작업, 브랜치, 원격 저장소, 되돌리기, 이력 조회 |

- **SQL** — 공통 DML·DDL, CTE, 조인, 집합 연산, CASE와 윈도 함수를 정리합니다. PostgreSQL·MySQL·SQLite를 선택할 수 있습니다. MySQL의 백슬래시 이스케이프와 `ANSI_QUOTES`는 연결 설정에 맞추세요. 문법 오류를 모두 찾아내지는 않습니다.
- **입력 크기** — 코드 포맷터와 Markdown 변환은 최대 4,194,304자, 구문 강조는 100만 자까지입니다. Markdown은 최대 10만 개 구조와 64단계 중첩을 처리합니다.
- **미리보기** — HTML은 격리된 화면에 표시합니다. 변환 결과에 위험한 HTML이 남을 수 있으니 신뢰할 수 없는 결과를 웹 페이지에 직접 삽입하지 마세요.

<details>
<summary>구문 강조 언어 22개</summary>

JavaScript, TypeScript, Python, Java, C, C++, C#, Go, Rust, Kotlin, Swift, PHP, Ruby, SQL, HTML, XML, CSS, JSON, YAML, Bash, Shell, Markdown

</details>

<a id="text"></a>

## 문자열 / 텍스트

| 도구 | 지원 범위 |
|---|---|
| [대소문자 변환](https://wtools.movingwoo.com/#/tool/case-convert) | camelCase, snake_case, kebab-case, PascalCase 등 |
| [문자열 난독화](https://wtools.movingwoo.com/#/tool/obfuscator) | 호모글리프, 제로폭 문자, 전각, 리트 표기 |
| [Slugify (URL 슬러그)](https://wtools.movingwoo.com/#/tool/slugify) | URL 슬러그 생성과 구분자 선택 |
| [텍스트 통계](https://wtools.movingwoo.com/#/tool/text-stats) | 공백 포함·제외 글자 수, 문단 수, 고유 단어 수, 문자 빈도 |
| [유니코드 문자 분석기](https://wtools.movingwoo.com/#/tool/unicode-inspect) | 문자 종류, 인코딩별 바이트, 지원 브라우저의 자소 수 |
| [숨은 문자 탐지 / 정리](https://wtools.movingwoo.com/#/tool/invisible-chars) | 제로폭 문자, BOM, 양방향 서식, 특수 공백, 모양이 비슷한 문자 |
| [이모지 피커](https://wtools.movingwoo.com/#/tool/emoji-picker) | Unicode Emoji와 CLDR 기반 검색, 약 1,900개 이모지 |
| [ASCII 텍스트 배너 생성기](https://wtools.movingwoo.com/#/tool/ascii-art) | Standard, Big, Small, Slant 등 FIGlet 글꼴 10종 |
| [한글 도구 (한/영 변환·초성·로마자)](https://wtools.movingwoo.com/#/tool/hangul-tools) | 두벌식 한영 변환, 초성 추출, 자모 분해, 간단한 로마자 표기 |
| [Lorem Ipsum / 한글 더미 텍스트](https://wtools.movingwoo.com/#/tool/lorem-ipsum) | 문단·문장·단어 단위로 최대 500개 생성 |
| [더미 데이터 생성기 (mock)](https://wtools.movingwoo.com/#/tool/dummy-data) | 이름, 이메일, 전화번호, 나이, 도시, 생성일과 일련번호 |

<a id="hash"></a>

## 해싱

| 도구 | 지원 범위 |
|---|---|
| [해시 생성 (MD/SHA 전체)](https://wtools.movingwoo.com/#/tool/hash) | MD2·4·5, SHA-0·1·2·3, Keccak-256, RIPEMD-160, Hex 대소문자 |
| [BLAKE2 / BLAKE3 / xxHash 생성](https://wtools.movingwoo.com/#/tool/hash-modern) | BLAKE2b-512·256, BLAKE2s-256, BLAKE3-256·512, xxHash64·3·128, BLAKE 키 옵션 |
| [HMAC 생성](https://wtools.movingwoo.com/#/tool/hmac) | 메시지·키 입력 형식, 해시 알고리즘과 출력 형식 선택 |
| [해시 분석기](https://wtools.movingwoo.com/#/tool/hash-analyze) | 문자열 형식과 길이 기반 추정 |
| [파일 해시 (체크섬)](https://wtools.movingwoo.com/#/tool/checksum-file) | 여러 파일의 MD5·SHA 계산, GNU·BSD 목록 검증, 일치·누락·추가 결과 복사와 다운로드 |
| [체크섬 계산기 (CRC / Adler)](https://wtools.movingwoo.com/#/tool/checksum-crc) | CRC-8·16·32·32C, Adler-32 |

MD2·MD4·MD5·SHA-0·SHA-1은 기존 값과의 호환성 확인에만 사용하세요.
텍스트 해시와 HMAC 메시지는 최대 16 MiB, HMAC 키는 64 KiB입니다. 파일 해시는 2 MiB씩 읽어 계산합니다.
UTF-8 기준 BLAKE2b 키는 최대 64바이트, BLAKE2s는 최대 32바이트, BLAKE3는 정확히 32바이트입니다. xxHash는 키를 사용하지 않습니다.

<a id="crypto"></a>

## 암호화 / 복호화

| 도구 | 지원 범위 |
|---|---|
| [고전 암호 (ROT13 / 카이사르 / 비제네르)](https://wtools.movingwoo.com/#/tool/classic-cipher) | ROT13·47, 카이사르, 아트바시, 비제네르, 레일 펜스 |
| [AES 암호화/복호화](https://wtools.movingwoo.com/#/tool/aes) | AES-GCM 기본값, 128·192·256비트 키, 자체 포함 Base64·Hex와 기존 모드 호환 |
| [DES 암호화/복호화](https://wtools.movingwoo.com/#/tool/des) | 기존 DES 데이터의 암복호화, 새 암호화 전 확인 |
| [Triple DES 암호화/복호화](https://wtools.movingwoo.com/#/tool/tripledes) | 기존 Triple DES 데이터의 암복호화, 새 암호화 전 확인 |
| [Blowfish 암호화/복호화](https://wtools.movingwoo.com/#/tool/blowfish) | 기존 Blowfish 데이터의 암복호화 |
| [XOR 암호화](https://wtools.movingwoo.com/#/tool/xor) | 반복 키 XOR 변환 |
| [XOR 브루트포스](https://wtools.movingwoo.com/#/tool/xor-brute) | 단일 바이트 XOR 결과 표시 |
| [ECDSA / Ed25519 서명·검증](https://wtools.movingwoo.com/#/tool/ec-sign) | P-256·384·521의 raw·DER 서명, Ed25519의 64바이트 raw 서명 |
| [비밀번호 해시 생성 / 검증](https://wtools.movingwoo.com/#/tool/password-hash) | Argon2id·i·d, PBKDF2-SHA-256, bcrypt 생성·검증과 작업 취소 |
| [TOTP / HOTP 생성·검증](https://wtools.movingwoo.com/#/tool/otp) | TOTP·HOTP, Base32 시크릿, SHA-1·256·512, otpauth QR |
| [RSA 키페어 생성](https://wtools.movingwoo.com/#/tool/rsa-keygen) | 2048·3072·4096비트, PKCS#8 개인키와 SPKI 공개키 |
| [RSA 암호화/복호화·서명/검증](https://wtools.movingwoo.com/#/tool/rsa-crypt) | RSA-OAEP(SHA-256) 암복호화, PKCS#1 v1.5 서명·검증, SHA-1은 검증 전용 |
| [PGP 키 생성](https://wtools.movingwoo.com/#/tool/pgp-keygen) | OpenPGP v4, Curve25519·RSA 4096, 선택적 개인키 암호 보호 |
| [PGP 암호화/복호화](https://wtools.movingwoo.com/#/tool/pgp-crypt) | OpenPGP v4 ASCII Armor, AES 메시지 무결성 검사, 발신자 서명 검증 제외 |
| [토큰 / 시크릿 생성기](https://wtools.movingwoo.com/#/tool/token-gen) | 문자 종류별 최소 개수, 혼동 문자 제외, EFF 단어 목록과 추정 엔트로피 |

### 암호 도구 사용 전 확인

자체 구현은 독립 보안 감사를 받지 않았습니다. 민감한 실사용 키는 별도로 검증된 전용 도구에서 관리하세요.

- **대칭키 암호** — 새 데이터에는 기본값인 AES-GCM을 사용하세요. AES와 기존 DES·3DES·Blowfish의 평문은 최대 16 MiB, 키·비밀번호는 64 KiB입니다. ‘암호문만’을 선택할 때는 복호화에 필요한 키와 IV도 보관하세요.
- **RSA** — 암호화 가능한 평문 크기는 키에 따라 다릅니다. 예를 들어 2048비트 키에서 최대 190바이트입니다. 서명 검증은 원문, `---SIGNATURE---`, Base64 서명을 줄로 구분해 입력하세요.
- **PGP** — 패스프레이즈를 비우면 개인키가 암호화되지 않습니다. 복호화에 성공해도 발신자의 신원은 확인되지 않습니다.
- **bcrypt** — UTF-8 앞 72바이트만 사용합니다. 그 뒤만 다른 비밀번호도 일치할 수 있습니다.

<details>
<summary>암호 형식과 매개변수 제한</summary>

- AES-GCM은 PBKDF2-HMAC-SHA256, 무작위 salt와 IV, 128비트 인증 태그를 사용합니다. CBC·CTR·CFB·OFB는 변조를 인증하지 않으며 ECB는 패턴을 노출합니다. DES·3DES·ECB로 새로 암호화할 때는 추가 확인이 필요합니다.
- 기존 DES·3DES·Blowfish 비밀번호 방식은 OpenSSL `Salted__` 형식으로 Base64·Hex에 salt를 보존합니다. 예전의 salt 없는 Hex는 복원할 수 없습니다. 직접 키 방식은 기존 4바이트 워드 보정과 0 IV를 사용합니다.
- PGP는 기존 Curve25519와 RSA 2048~8192비트 키를 읽습니다. 평문은 줄바꿈을 CRLF로 변환한 뒤 UTF-8 16 MiB까지, 암호문은 33,554,432자, 키는 1,048,576자, 패스프레이즈는 UTF-8 64 KiB까지입니다.
- Argon2는 PHC 버전 19를 사용합니다. 생성 시 메모리 1~1024 MiB, 반복 1~20회, 병렬도 1~16을 정수로 지정하세요. 검증은 해시에 저장된 설정을 사용하며 메모리는 병렬도당 최소 8 KiB, 전체 최대 1024 MiB입니다.
- bcrypt는 `$2a$`를 생성하고 `$2a$`·`$2b$`·`$2y$`를 검증합니다. 생성 비용은 4~15(기본 12)입니다. 비용이 16~31인 해시는 검증 전에 추가 동의를 받습니다.

</details>

<a id="pki"></a>

## 공개키 / 인증서

| 도구 | 지원 범위 |
|---|---|
| [X.509 인증서 파싱](https://wtools.movingwoo.com/#/tool/x509-parse) | X.509 기본 정보와 확장 필드 |
| [PKCS#10 CSR 생성 / 파싱](https://wtools.movingwoo.com/#/tool/pkcs10-csr) | RSA 2048비트 이상 또는 EC P-256·384·521, 주체와 DNS·IP·이메일 SAN, 서명 검사와 다운로드 |
| [키·CSR·인증서 일치 확인](https://wtools.movingwoo.com/#/tool/key-cert-match) | 개인키·공개키·CSR·인증서의 SPKI 공개키와 SHA-256 지문 비교 |
| [인증서 체인 / 신뢰 검증](https://wtools.movingwoo.com/#/tool/certificate-chain) | 체인 정렬·다운로드, 신뢰 앵커, 호스트명, 제약·서명, 로컬 CRL과 선택적 AIA·OCSP·CRL 조회 |
| [ASN.1 Hex 파싱](https://wtools.movingwoo.com/#/tool/asn1-parse) | Hex·PEM 입력, 최대 4 MiB, 중첩 32단계, 출력 50,000행 |
| [PEM ↔ Hex 변환](https://wtools.movingwoo.com/#/tool/pem-hex) | 시작·종료 헤더와 Base64·Hex 형식 검사 |
| [JWK ↔ PEM 변환](https://wtools.movingwoo.com/#/tool/jwk-pem) | RSA·EC·Ed25519, SPKI·PKCS#8, Ed25519 공개키 복원과 RFC 7638 지문 |
| [SSH 공개키 파싱](https://wtools.movingwoo.com/#/tool/ssh-hostkey) | authorized_keys 형식, 키 필드 검사와 MD5·SHA-256 지문 |
| [RSA/EC 개인키 정보](https://wtools.movingwoo.com/#/tool/privkey-info) | RSA·EC, PKCS#1·SEC1·PKCS#8, PBES2·PBKDF2와 기존 OpenSSL 암호화 키, 최대 64 KiB |

**체인 검증**은 로컬에서 실행합니다. 운영체제와 브라우저의 신뢰 저장소를 읽지 않으므로 신뢰 앵커를 직접 입력하세요.
서명과 유효기간, CA 권한, 경로 길이, DNS 이름 제약, 호스트명과 서버 인증 용도, 입력한 CRL의 폐기 여부를 확인합니다.

**온라인 AIA·OCSP·CRL 확인**을 누르면 인증서에 기록된 HTTP(S) 서버에 접속합니다. 요청 전 대상 주소를 확인하세요.
접속 IP와 OCSP 인증서 식별자가 전달될 수 있습니다. 응답은 각각 4 MiB까지 읽으며, 서버의 CORS 정책으로 조회가 실패할 수 있습니다.

<a id="network"></a>

## 네트워크

| 도구 | 지원 범위 |
|---|---|
| [IPv4 서브넷 계산기](https://wtools.movingwoo.com/#/tool/subnet) | 네트워크, 마스크, 브로드캐스트, 호스트 범위와 개수 |
| [IPv4 주소 변환기](https://wtools.movingwoo.com/#/tool/ipv4-convert) | 점으로 구분한 주소와 숫자 형식 변환 |
| [IP 대역 ↔ CIDR 변환](https://wtools.movingwoo.com/#/tool/ip-range) | 시작·끝 주소의 최소 CIDR 목록, 개별 주소는 최대 65,536개 |
| [IPv6 서브넷 계산기](https://wtools.movingwoo.com/#/tool/subnet6) | 축약·확장 표기, 주소 종류, 인터페이스 ID와 역방향 DNS |
| [IPv6 ULA 생성기](https://wtools.movingwoo.com/#/tool/ipv6-ula) | RFC 4193 형식의 임의 Global ID, /48과 /64 프리픽스, 16진수 서브넷 ID 검사 |
| [MAC 주소 포맷/생성](https://wtools.movingwoo.com/#/tool/mac-format) | 구분자·대소문자 변환과 임의 로컬 유니캐스트 주소 생성 |
| [User-Agent 파서](https://wtools.movingwoo.com/#/tool/user-agent) | 데스크톱·모바일·앱 내 브라우저, 엔진, OS, 기기와 CPU 추정 |
| [DNS over HTTPS 조회](https://wtools.movingwoo.com/#/tool/dns-lookup) | Cloudflare DNS over HTTPS, 레코드 유형 선택, 조회 취소 |
| [이메일/URL/IP 추출](https://wtools.movingwoo.com/#/tool/extract) | 이메일·URL·도메인·IPv4·IPv6 추출 |
| [CSP 헤더 생성기](https://wtools.movingwoo.com/#/tool/csp-header) | 지시어와 출처 선택, 기본 설정, 위험하거나 빠진 지시어 경고 |
| [HTTP 상태 코드 참조](https://wtools.movingwoo.com/#/tool/http-status) | 자주 쓰는 상태 코드와 IANA 명칭 |
| [MIME 타입 참조](https://wtools.movingwoo.com/#/tool/mime-types) | 확장자별 MIME 타입, IANA 등록 명칭과 일반 별칭 |
| [키코드 뷰어](https://wtools.movingwoo.com/#/tool/keycode) | 키 이름, 물리 키 코드, 위치와 수정키 |
| [기기 정보 뷰어](https://wtools.movingwoo.com/#/tool/device-info) | User-Agent, 화면과 뷰포트, 시간대, 쿠키와 온라인 상태 |

**DNS 조회**는 입력한 도메인과 선택한 레코드 유형을 Cloudflare에 전송합니다. 서버는 접속 IP를 확인할 수 있습니다. 비공개 도메인은 입력하지 마세요.
HTTP 상태 코드와 MIME 타입은 자주 쓰는 항목을 추린 로컬 자료입니다.

<a id="time"></a>

## 날짜 / 시간

| 도구 | 지원 범위 |
|---|---|
| [Unix 타임스탬프 변환](https://wtools.movingwoo.com/#/tool/unix-time) | 1970년 이전 음수 포함, 13자리부터 밀리초로 해석, UTC·로컬 시간과 연중 일수 |
| [날짜-시간 형식 변환기](https://wtools.movingwoo.com/#/tool/datetime-format) | 표준 형식, Unix 시간과 사용자 지정 패턴 |
| [Windows Filetime 변환](https://wtools.movingwoo.com/#/tool/filetime) | 1601년 기준 100ns 단위, 10·16진수와 날짜 입력 |
| [UTC ↔ 로컬 / 시간대 변환](https://wtools.movingwoo.com/#/tool/utc-local) | UTC·로컬 입력 해석과 세계 주요 도시 시각, 명시한 UTC 오프셋 우선 |
| [스톱워치 / 타이머](https://wtools.movingwoo.com/#/tool/stopwatch) | 시작, 일시정지, 재개, 초기화와 타이머 종료 알림 |
| [날짜 계산기 (D-day / 더하기)](https://wtools.movingwoo.com/#/tool/date-calc) | D-day, 주말을 뺀 영업일, 일·주·개월·년 계산과 말일 보정 |

<a id="media"></a>

## 이미지 / 미디어 / QR

| 도구 | 지원 범위 |
|---|---|
| [QR 코드 생성기](https://wtools.movingwoo.com/#/tool/qr-generate) | UTF-8 바이트 모드, 버전 1~40 자동 선택과 L·M·Q·H 오류 복원 |
| [WiFi QR 코드 생성기](https://wtools.movingwoo.com/#/tool/wifi-qr) | SSID, 보안 방식, 비밀번호와 숨김 네트워크 설정 |
| [Base64 ↔ 이미지](https://wtools.movingwoo.com/#/tool/base64-image) | 파일 인코딩, Base64·데이터 URI 미리보기와 이미지 저장 |
| [이미지 포맷 변환기](https://wtools.movingwoo.com/#/tool/image-convert) | 여러 장 편집, 반전, 크기 조절, PNG·JPEG·WebP·GIF·BMP·SVG 출력, 일괄 ZIP 저장 |
| [배경 투명화](https://wtools.movingwoo.com/#/tool/bg-remove) | 모서리 색상 자동 감지, 클릭으로 색상 지정, 허용 오차와 경계 조절 |
| [QR 코드 리더](https://wtools.movingwoo.com/#/tool/qr-read) | QR 이미지·클립보드, 카메라 전환과 일시정지, 지원 기기의 바코드 인식 |
| [EXIF 뷰어 / 메타데이터 제거](https://wtools.movingwoo.com/#/tool/exif-viewer) | JPEG·PNG 메타데이터 확인과 무손실 제거, 여러 장 ZIP 저장 |
| [파비콘 생성기](https://wtools.movingwoo.com/#/tool/favicon-gen) | 중앙 정사각형 자르기, 16·32·48px ICO와 16~512px PNG |
| [이미지 색상 팔레트 추출](https://wtools.movingwoo.com/#/tool/image-palette) | 4·6·8·12·16색 팔레트, HEX 값과 CSS 색상 목록 |
| [이미지 아스키아트 변환기](https://wtools.movingwoo.com/#/tool/image-ascii-art) | 가로 문자 수, 문자 세트, 밝기 반전, 원본 색상, TXT·PNG 저장 |

카메라는 브라우저 권한이 필요합니다. 바코드 종류는 브라우저에 따라 다릅니다.
이미지 포맷 변환은 한 장에 4천만 픽셀, 전체 1억 픽셀까지 처리합니다. EXIF 방향을 적용하고 자른 뒤 회전·반전합니다.
원본 포맷을 유지해도 다시 인코딩하며 EXIF·GPS 정보가 제거됩니다. GIF는 한 프레임, SVG는 PNG를 포함한 파일로 저장합니다.

<a id="math"></a>

## 수학 / 논리 / 랜덤

| 도구 | 지원 범위 |
|---|---|
| [산술 / 통계 계산](https://wtools.movingwoo.com/#/tool/statistics) | 개수, 합·곱, 평균·중앙값·최빈값, 범위, 분산과 표준편차 |
| [비트 논리 연산](https://wtools.movingwoo.com/#/tool/bitwise) | 8·16·32·64비트, AND·OR·XOR·NOT, 좌우 시프트와 회전 |
| [수식 계산기](https://wtools.movingwoo.com/#/tool/math-eval) | 사칙연산, 거듭제곱, 삼각함수, 로그, 제곱근, 팩토리얼(0~170), pi·e·tau |
| [퍼센트 계산기](https://wtools.movingwoo.com/#/tool/percentage) | 백분율 계산, 비율과 증감률, 퍼센트 더하기와 빼기 |
| [범용 단위 변환기](https://wtools.movingwoo.com/#/tool/unit-converter) | 길이·넓이·무게·온도·부피·속도 환산 |
| [랜덤 숫자 생성기](https://wtools.movingwoo.com/#/tool/random-number) | 최소·최대와 개수 지정, 정수 중복 제외, 한 번에 최대 10만 개 |
| [UUID / ULID / NanoID 생성·분석기](https://wtools.movingwoo.com/#/tool/uuid-generate) | UUID v4·v7·Nil, ULID, NanoID 생성, 버전·variant·시각 또는 형식과 엔트로피 분석 |
| [랜덤 포트 생성기](https://wtools.movingwoo.com/#/tool/random-port) | 등록·동적 포트 범위 선택, 최대 10만 개 생성, 실제 사용 여부 확인 제외 |

<a id="archive"></a>

## 압축 / 아카이브

| 도구 | 지원 범위 |
|---|---|
| [Gzip 압축/해제](https://wtools.movingwoo.com/#/tool/gzip) | 텍스트와 파일, 압축 레벨 1·6·9, CRC-32 검증, 연결된 스트림 해제 |
| [Raw Deflate/Inflate](https://wtools.movingwoo.com/#/tool/raw-deflate) | zlib 헤더가 없는 DEFLATE 스트림, 레벨 1·6·9 |
| [Zlib 압축/해제](https://wtools.movingwoo.com/#/tool/zlib) | DEFLATE 압축 레벨 1·6·9, Adler-32 검증 |
| [LZMA 압축/해제](https://wtools.movingwoo.com/#/tool/lzma) | 단독 .lzma 형식, 레벨 1·5·9, .xz·LZMA2 제외 |
| [Brotli 압축/해제](https://wtools.movingwoo.com/#/tool/brotli) | 표준 사전과 변환표, 레벨 1·6·11, 공유 사전과 확장 윈도 제외 |
| [Zstandard 압축/해제](https://wtools.movingwoo.com/#/tool/zstd) | 레벨 1·3·10·19, 연결 프레임, xxHash64 체크섬, 외부 사전 제외 |
| [Bzip2 해제](https://wtools.movingwoo.com/#/tool/bzip2) | 해제 전용, 연결 스트림, 구형 랜덤화 블록, 블록·스트림 CRC |
| [LZ4 압축/해제](https://wtools.movingwoo.com/#/tool/lz4) | 독립·연결 블록 해제, xxHash32 검증, 외부 사전·레거시 프레임·원시 블록 제외 |
| [ZIP 생성/해제](https://wtools.movingwoo.com/#/tool/zip) | ZIP·DEFLATE, UTF-8·CP437 파일명, 헤더·경로·중복·CRC-32 검사 |
| [Tar 아카이브/해제](https://wtools.movingwoo.com/#/tool/tar) | Tar·USTAR, gzip 옵션, 긴 UTF-8 경로와 헤더 체크섬 검사 |

- **LZMA·Brotli·Zstandard·Bzip2·LZ4** — 입력은 최대 256 MiB, 해제 결과는 최대 128 MiB, 압축률은 200:1까지입니다. 미리보기는 최대 32,768자이며 전체 결과는 다운로드로 받으세요. 바이너리는 Base64나 Hex로 출력하세요.
- **LZMA와 Brotli** — 형식에 체크섬이 없어 일부 손상을 감지하지 못할 수 있습니다.
- **ZIP과 Tar** — 최대 1,000개 항목, 항목당 128 MiB, 전체 해제 크기 256 MiB, 압축률 200:1까지입니다. 안전하지 않은 경로는 거부합니다.
