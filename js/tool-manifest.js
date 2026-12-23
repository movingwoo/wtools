// 이 파일은 scripts/generate_tool_manifest.mjs로 갱신합니다. 직접 편집하지 마세요.
export const TOOL_MANIFESTS = Object.freeze([
  {
    "id": "base64",
    "cat": "인코딩 / 디코딩",
    "name": "Base64 인코딩/디코딩",
    "desc": "텍스트를 표준·URL-safe·사용자 지정 Base64로 변환하거나 복원합니다.",
    "keywords": "b64 encode decode 커스텀 알파벳 베이스64",
    "transfer": {
      "inputs": [
        {
          "id": "input",
          "label": "입력",
          "accepts": [
            "text",
            "base64"
          ]
        }
      ],
      "outputs": [
        {
          "id": "base64",
          "label": "Base64 결과",
          "type": "base64"
        },
        {
          "id": "decoded-json",
          "label": "디코딩한 JSON",
          "type": "json",
          "targets": [
            "json-format",
            "data-convert"
          ]
        },
        {
          "id": "decoded-text",
          "label": "디코딩한 텍스트",
          "type": "text"
        }
      ]
    },
    "module": "./tools/encoding.js"
  },
  {
    "id": "base32",
    "cat": "인코딩 / 디코딩",
    "name": "Base32 인코딩/디코딩",
    "desc": "텍스트를 표준·확장 Hex·사용자 지정 Base32로 변환하거나 복원합니다.",
    "keywords": "b32 encode decode otp secret rfc4648 커스텀 알파벳 Extended Hex 베이스32",
    "module": "./tools/encoding.js"
  },
  {
    "id": "base58",
    "cat": "인코딩 / 디코딩",
    "name": "Base58 인코딩/디코딩",
    "desc": "Base58을 변환하고 Base58Check 체크섬을 확인합니다.",
    "keywords": "base58 b58 bitcoin btc address wif ripple flickr ipfs check checksum 비트코인 리플 플리커 베이스58",
    "module": "./tools/encoding.js"
  },
  {
    "id": "base85",
    "cat": "인코딩 / 디코딩",
    "name": "Base85 인코딩/디코딩",
    "desc": "Ascii85·Adobe·Z85로 변환하거나 복원합니다.",
    "keywords": "base85 b85 ascii85 a85 adobe z85 zeromq btoa git binary patch 베이스85",
    "module": "./tools/encoding.js"
  },
  {
    "id": "url-encode",
    "cat": "인코딩 / 디코딩",
    "name": "URL 인코딩/디코딩",
    "desc": "URL 전체 또는 일부에 퍼센트 인코딩을 적용하거나 해제합니다.",
    "keywords": "percent encodeURIComponent urlencode urldecode query escape %XX",
    "transfer": {
      "inputs": [
        {
          "id": "input",
          "label": "입력",
          "accepts": [
            "url",
            "text"
          ]
        }
      ],
      "outputs": [
        {
          "id": "url",
          "label": "URL 결과",
          "type": "url"
        }
      ]
    },
    "module": "./tools/encoding.js"
  },
  {
    "id": "url-parser",
    "cat": "인코딩 / 디코딩",
    "name": "URL 파서",
    "desc": "URL에서 호스트, 경로, 쿼리 값을 확인합니다.",
    "keywords": "uri url parse query string qs parameter params 프로토콜 파라미터",
    "transfer": {
      "inputs": [
        {
          "id": "input",
          "label": "URL",
          "accepts": [
            "url"
          ]
        }
      ],
      "outputs": [
        {
          "id": "url",
          "label": "원본 URL",
          "type": "url"
        }
      ]
    },
    "module": "./tools/encoding.js"
  },
  {
    "id": "punycode",
    "cat": "인코딩 / 디코딩",
    "name": "Punycode / IDN 변환",
    "desc": "한글 등 유니코드 도메인과 xn-- 표기를 서로 바꿉니다.",
    "keywords": "punycode idn idna xn-- 국제화 도메인 한글도메인 한국 domain unicode rfc3492 ASCII",
    "module": "./tools/encoding.js"
  },
  {
    "id": "html-entities",
    "cat": "인코딩 / 디코딩",
    "name": "HTML 엔티티 인코딩/디코딩",
    "desc": "HTML 특수문자와 &lt; 같은 엔티티를 서로 바꿉니다.",
    "keywords": "escape unescape",
    "module": "./tools/encoding.js"
  },
  {
    "id": "quoted-printable",
    "cat": "인코딩 / 디코딩",
    "name": "Quoted-Printable 인코딩/디코딩",
    "desc": "메일 본문과 제목을 Quoted-Printable로 변환하거나 복원합니다.",
    "keywords": "quoted printable qp mime email rfc2045 rfc2047 encoded word header 메일 헤더 encoded-word",
    "module": "./tools/encoding.js"
  },
  {
    "id": "unicode-escape",
    "cat": "인코딩 / 디코딩",
    "name": "Unicode 이스케이프",
    "desc": "문자를 유니코드 이스케이프로 바꾸거나 원문을 복원합니다.",
    "keywords": "escape codepoint",
    "module": "./tools/encoding.js"
  },
  {
    "id": "morse",
    "cat": "인코딩 / 디코딩",
    "name": "모스 부호 인코딩/디코딩",
    "desc": "영문·숫자와 모스 부호를 서로 바꾸며 단어는 /로 구분합니다.",
    "keywords": "morse code",
    "module": "./tools/encoding.js"
  },
  {
    "id": "text-binary",
    "cat": "인코딩 / 디코딩",
    "name": "텍스트 ↔ 이진수 변환",
    "desc": "텍스트와 UTF-8 바이트의 이진수 표기를 서로 바꿉니다.",
    "keywords": "binary ascii bits 2진수",
    "module": "./tools/encoding.js"
  },
  {
    "id": "base-convert",
    "cat": "인코딩 / 디코딩",
    "name": "진법 변환",
    "desc": "2~36진수 정수를 다른 진법으로 바꿉니다.",
    "keywords": "radix binary octal hex decimal 2진수 8진수 10진수 16진수",
    "module": "./tools/encoding.js"
  },
  {
    "id": "roman",
    "cat": "인코딩 / 디코딩",
    "name": "로마 숫자 변환",
    "desc": "1~3999 사이의 정수와 로마 숫자를 서로 바꿉니다.",
    "keywords": "roman numeral 아라비아",
    "module": "./tools/encoding.js"
  },
  {
    "id": "jwt",
    "cat": "인코딩 / 디코딩",
    "name": "JWT 인코딩/디코딩/검증",
    "desc": "JWT를 생성하거나 서명과 클레임을 각각 검증합니다.",
    "keywords": "jwt json web token jsonwebtoken bearer sign verify claims 클레임 HS RS PS ES",
    "transfer": {
      "inputs": [
        {
          "id": "input",
          "label": "JWT 토큰",
          "accepts": [
            "jwt"
          ]
        }
      ],
      "outputs": [
        {
          "id": "payload-json",
          "label": "Payload JSON",
          "type": "json",
          "targets": [
            "json-format",
            "data-convert",
            "json-schema"
          ]
        }
      ]
    },
    "module": "./tools/encoding.js"
  },
  {
    "id": "json-query",
    "cat": "데이터 포맷 변환",
    "name": "JSONPath / JMESPath 테스터",
    "desc": "JSONPath나 JMESPath 식으로 JSON에서 원하는 값만 찾습니다.",
    "keywords": "jsonpath jmespath json query path filter 조회 경로 RFC 9535",
    "module": "./tools/dataformat.js"
  },
  {
    "id": "json-schema",
    "cat": "데이터 포맷 변환",
    "name": "JSON Schema 검증 / 샘플 생성",
    "desc": "JSON을 스키마와 대조하거나 예제 데이터를 만듭니다.",
    "keywords": "json schema validate draft 2020 2019 sample mock 검증 샘플",
    "transfer": {
      "inputs": [
        {
          "id": "json",
          "label": "검증할 JSON",
          "accepts": [
            "json"
          ]
        },
        {
          "id": "schema",
          "label": "JSON Schema",
          "accepts": [
            "json"
          ]
        }
      ]
    },
    "module": "./tools/dataformat.js"
  },
  {
    "id": "data-convert",
    "cat": "데이터 포맷 변환",
    "name": "JSON ↔ YAML ↔ XML ↔ CSV ↔ TOML ↔ ENV",
    "desc": "입력과 출력 형식을 골라 데이터를 변환합니다.",
    "keywords": "convert json yaml xml csv toml env dotenv environment",
    "transfer": {
      "inputs": [
        {
          "id": "input",
          "label": "입력",
          "accepts": [
            "json",
            "yaml",
            "xml",
            "csv",
            "toml",
            "env"
          ],
          "optionsByType": {
            "json": {
              "options": {
                "from": "json"
              }
            },
            "yaml": {
              "options": {
                "from": "yaml"
              }
            },
            "xml": {
              "options": {
                "from": "xml"
              }
            },
            "csv": {
              "options": {
                "from": "csv"
              }
            },
            "toml": {
              "options": {
                "from": "toml"
              }
            },
            "env": {
              "options": {
                "from": "env"
              }
            }
          }
        }
      ],
      "outputs": [
        {
          "id": "format-json",
          "label": "JSON 결과",
          "type": "json"
        },
        {
          "id": "format-yaml",
          "label": "YAML 결과",
          "type": "yaml"
        },
        {
          "id": "format-xml",
          "label": "XML 결과",
          "type": "xml"
        },
        {
          "id": "format-csv",
          "label": "CSV 결과",
          "type": "csv"
        },
        {
          "id": "format-toml",
          "label": "TOML 결과",
          "type": "toml"
        },
        {
          "id": "format-env",
          "label": "ENV 결과",
          "type": "env"
        }
      ]
    },
    "module": "./tools/dataformat.js"
  },
  {
    "id": "json-lines",
    "cat": "데이터 포맷 변환",
    "name": "JSON Lines / NDJSON 변환",
    "desc": "JSON·NDJSON·CSV·YAML을 레코드 단위로 변환합니다.",
    "keywords": "json lines jsonl ndjson newline delimited csv yaml streaming 대용량 줄 변환 단위 파일 다운로드",
    "transfer": {
      "inputs": [
        {
          "id": "input",
          "label": "JSON Lines 데이터",
          "accepts": [
            "json",
            "ndjson",
            "csv",
            "yaml"
          ],
          "optionsByType": {
            "json": {
              "options": {
                "from": "json"
              }
            },
            "ndjson": {
              "options": {
                "from": "ndjson"
              }
            },
            "csv": {
              "options": {
                "from": "csv"
              }
            },
            "yaml": {
              "options": {
                "from": "yaml"
              }
            }
          }
        }
      ],
      "outputs": [
        {
          "id": "json-lines-json",
          "label": "JSON 결과",
          "type": "json"
        },
        {
          "id": "json-lines-ndjson",
          "label": "NDJSON 결과",
          "type": "ndjson"
        },
        {
          "id": "json-lines-csv",
          "label": "CSV 결과",
          "type": "csv"
        },
        {
          "id": "json-lines-yaml",
          "label": "YAML 결과",
          "type": "yaml"
        }
      ]
    },
    "module": "./tools/dataformat.js"
  },
  {
    "id": "list-convert",
    "cat": "데이터 포맷 변환",
    "name": "리스트 변환기",
    "desc": "목록을 정렬하고 중복을 지우거나 구분자를 바꿉니다.",
    "keywords": "list sort unique dedupe join split quote",
    "module": "./tools/dataformat.js"
  },
  {
    "id": "table-convert",
    "cat": "데이터 포맷 변환",
    "name": "To/From 테이블 변환",
    "desc": "CSV·TSV로 표를 만들거나 Markdown 표를 CSV로 바꿉니다.",
    "keywords": "markdown table html ascii",
    "module": "./tools/dataformat.js"
  },
  {
    "id": "color-convert",
    "cat": "데이터 포맷 변환",
    "name": "색상 변환기",
    "desc": "색을 미리 보고 HEX·RGB·HSL·CMYK 값을 확인합니다.",
    "keywords": "color hex rgb hsl cmyk",
    "module": "./tools/dataformat.js"
  },
  {
    "id": "data-unit",
    "cat": "데이터 포맷 변환",
    "name": "데이터 단위 변환기",
    "desc": "바이트를 KB·KiB 등 다른 크기 단위로 환산합니다.",
    "keywords": "byte kb mb gb kib mib size",
    "module": "./tools/dataformat.js"
  },
  {
    "id": "ip-format",
    "cat": "데이터 포맷 변환",
    "name": "IP 주소 형식 변환",
    "desc": "IPv4를 정수, 진법별 표기, IPv6 주소로 바꿉니다.",
    "keywords": "ip decimal hex 6to4 mapped 매핑",
    "module": "./tools/dataformat.js"
  },
  {
    "id": "color-contrast",
    "cat": "데이터 포맷 변환",
    "name": "색상 대비 검사기 (WCAG)",
    "desc": "글자색과 배경색의 대비가 WCAG 기준을 충족하는지 확인합니다.",
    "keywords": "contrast wcag accessibility a11y color ratio 접근성 대비 명암 대비율",
    "module": "./tools/dataformat.js"
  },
  {
    "id": "json-format",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "JSON 포맷/압축/트리 뷰어",
    "desc": "JSON을 들여쓰거나 압축하고 트리로 탐색합니다.",
    "keywords": "json pretty prettify beautify minify tree viewer formatter 정렬 print",
    "transfer": {
      "inputs": [
        {
          "id": "input",
          "label": "JSON",
          "accepts": [
            "json"
          ]
        }
      ],
      "outputs": [
        {
          "id": "json",
          "label": "JSON 결과",
          "type": "json",
          "targets": [
            "data-convert",
            "json-schema"
          ]
        }
      ]
    },
    "module": "./tools/devfmt-format.js"
  },
  {
    "id": "code-format",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "XML/CSS/JS/HTML/SQL/YAML 포맷터",
    "desc": "언어와 들여쓰기를 골라 코드를 정리하거나 압축합니다.",
    "keywords": "beautify minify format pretty 정렬",
    "module": "./tools/devfmt-format.js"
  },
  {
    "id": "syntax-highlight",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "구문 강조 (Syntax Highlighter)",
    "desc": "22개 언어의 코드를 밝은 테마나 어두운 테마로 강조합니다.",
    "keywords": "highlight code color 토크나이저",
    "module": "./tools/devfmt-format.js"
  },
  {
    "id": "markdown-html",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "Markdown → HTML 변환기",
    "desc": "Markdown을 HTML로 바꾸고 결과를 미리 봅니다.",
    "keywords": "markdown md html preview CommonMark GFM 미리보기",
    "module": "./tools/devfmt-format.js"
  },
  {
    "id": "markdown-toc",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "Markdown 목차 생성기",
    "desc": "Markdown 제목을 모아 GitHub 링크가 있는 목차를 만듭니다.",
    "keywords": "markdown md toc table of contents heading anchor slug 목차 헤딩 앵커 번호",
    "module": "./tools/devfmt-format.js"
  },
  {
    "id": "html-strip",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "HTML 렌더링 / 태그 제거",
    "desc": "HTML을 미리 보거나 태그를 뺀 텍스트를 추출합니다.",
    "keywords": "html strip tags render sandbox 샌드박스",
    "module": "./tools/devfmt-format.js"
  },
  {
    "id": "hex-viewer",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "Hex 뷰어 (파일 덤프)",
    "desc": "파일이나 텍스트를 16진수로 보고 파일 형식을 추정합니다.",
    "keywords": "hex dump viewer binary magic number file type xxd signature 매직 넘버",
    "module": "./tools/devfmt-format.js"
  },
  {
    "id": "curl-fetch",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "cURL ↔ fetch 변환기",
    "desc": "cURL 명령과 JavaScript fetch 코드를 서로 바꿉니다.",
    "keywords": "curl fetch api http request convert 변환 요청",
    "module": "./tools/devfmt-convert.js"
  },
  {
    "id": "sql-insert-convert",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "SQL INSERT ↔ JSON/CSV 변환기",
    "desc": "SQL INSERT의 여러 행과 JSON·CSV를 서로 바꿉니다.",
    "keywords": "sql insert json csv values convert mysql postgresql sqlite 변환",
    "module": "./tools/devfmt-convert.js"
  },
  {
    "id": "docker-convert",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "docker run ↔ docker-compose 변환",
    "desc": "docker run 명령과 Compose 설정을 서로 바꿉니다.",
    "keywords": "docker compose container docker-compose.yml",
    "module": "./tools/devfmt-convert.js"
  },
  {
    "id": "json-diff",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "JSON Diff (구조 비교)",
    "desc": "두 JSON에서 추가·삭제·변경된 경로를 찾습니다.",
    "keywords": "json compare diff",
    "module": "./tools/devfmt-diff.js"
  },
  {
    "id": "text-diff",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "텍스트 Diff (라인 비교)",
    "desc": "두 텍스트를 비교하고 차이를 diff 파일로 저장합니다.",
    "keywords": "diff compare text patch unified whitespace difference 비교 공백 통합 라인 텍스트비교 문자열비교",
    "module": "./tools/devfmt-diff.js"
  },
  {
    "id": "regex-tester",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "정규식 테스터 + 치트시트",
    "desc": "정규식과 일치하는 부분을 찾고 치환 결과를 확인합니다.",
    "keywords": "regex regexp pattern match replace cheat sheet reference 문법 치트시트 정규표현식 javascript 실시간",
    "module": "./tools/devfmt-diff.js"
  },
  {
    "id": "crontab",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "Crontab 표현식 생성/설명",
    "desc": "시간대를 선택해 cron 일정과 다음 실행 시각 5회를 확인합니다.",
    "keywords": "cron crontab schedule expression job scheduler timezone next run DST",
    "module": "./tools/devfmt-reference.js"
  },
  {
    "id": "chmod",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "chmod 계산기",
    "desc": "체크박스, 8진수, rwx 표기로 파일 권한을 확인합니다.",
    "keywords": "chmod permission unix 755 심볼릭",
    "module": "./tools/devfmt-reference.js"
  },
  {
    "id": "git-cheatsheet",
    "cat": "코드 포맷팅 / 개발 유틸리티",
    "name": "Git 치트시트",
    "desc": "작업별로 자주 쓰는 Git 명령을 찾아봅니다.",
    "keywords": "git cheat sheet command",
    "module": "./tools/devfmt-reference.js"
  },
  {
    "id": "case-convert",
    "cat": "문자열 / 텍스트",
    "name": "대소문자 변환",
    "desc": "텍스트를 camelCase, snake_case 등으로 바꿉니다.",
    "keywords": "camel snake kebab pascal case kebab-case PascalCase",
    "module": "./tools/stringtools.js"
  },
  {
    "id": "obfuscator",
    "cat": "문자열 / 텍스트",
    "name": "문자열 난독화",
    "desc": "비슷한 문자나 제로폭 문자를 사용해 텍스트 표기를 바꿉니다.",
    "keywords": "obfuscate homoglyph zero width leet 호모글리프 전각 리트",
    "module": "./tools/stringtools.js"
  },
  {
    "id": "slugify",
    "cat": "문자열 / 텍스트",
    "name": "Slugify (URL 슬러그)",
    "desc": "제목을 URL에 넣기 좋은 짧은 문자열로 바꿉니다.",
    "keywords": "slug url seo",
    "module": "./tools/stringtools.js"
  },
  {
    "id": "text-stats",
    "cat": "문자열 / 텍스트",
    "name": "텍스트 통계",
    "desc": "글자·단어·줄 수와 UTF-8 바이트 수를 셉니다.",
    "keywords": "count characters words lines statistics 글자수 세기 문자수 단어수 줄수",
    "module": "./tools/stringtools.js"
  },
  {
    "id": "unicode-inspect",
    "cat": "문자열 / 텍스트",
    "name": "유니코드 문자 분석기",
    "desc": "문자별 코드 포인트와 UTF-8·UTF-16 값을 확인합니다.",
    "keywords": "unicode codepoint inspect utf8 utf16 character 문자 코드포인트 분석 grapheme",
    "module": "./tools/stringtools.js"
  },
  {
    "id": "invisible-chars",
    "cat": "문자열 / 텍스트",
    "name": "숨은 문자 탐지 / 정리",
    "desc": "숨은 문자와 혼동하기 쉬운 문자를 찾아 정리합니다.",
    "keywords": "zero width zwsp bom nbsp invisible hidden homoglyph bidi trojan source 제로폭 숨은문자 공백 위장 양방향 특수",
    "module": "./tools/stringtools.js"
  },
  {
    "id": "emoji-picker",
    "cat": "문자열 / 텍스트",
    "name": "이모지 피커",
    "desc": "한국어나 영어로 이모지를 검색하고 눌러서 복사합니다.",
    "keywords": "emoji picker copy unicode 유니코드",
    "module": "./tools/stringtools.js"
  },
  {
    "id": "ascii-art",
    "cat": "문자열 / 텍스트",
    "name": "ASCII 텍스트 배너 생성기",
    "desc": "영문과 숫자를 큰 ASCII 배너로 만듭니다.",
    "keywords": "ascii art figlet banner 텍스트 배너 아스키 아트",
    "module": "./tools/stringtools.js"
  },
  {
    "id": "hangul-tools",
    "cat": "문자열 / 텍스트",
    "name": "한글 도구 (한/영 변환·초성·로마자)",
    "desc": "한영 타자 오류를 고치거나 초성·자모·로마자를 추출합니다.",
    "keywords": "hangul korean 한영 오타 변환 초성 로마자 romanize jamo dkssud 한/영",
    "module": "./tools/stringtools.js"
  },
  {
    "id": "lorem-ipsum",
    "cat": "문자열 / 텍스트",
    "name": "Lorem Ipsum / 한글 더미 텍스트",
    "desc": "영문이나 한글로 채움용 텍스트를 만듭니다.",
    "keywords": "lorem ipsum dummy filler placeholder text 더미 채움",
    "module": "./tools/stringtools.js"
  },
  {
    "id": "dummy-data",
    "cat": "문자열 / 텍스트",
    "name": "더미 데이터 생성기 (mock)",
    "desc": "가상 인물 정보를 JSON·CSV·SQL로 만듭니다.",
    "keywords": "dummy mock fake data json csv sql seed 테스트 데이터 이름 이메일 전화번호",
    "module": "./tools/stringtools.js"
  },
  {
    "id": "hash",
    "cat": "해싱",
    "name": "해시 생성 (MD/SHA 전체)",
    "desc": "텍스트나 바이트의 MD·SHA 계열 해시를 한 번에 계산합니다.",
    "keywords": "hash md5 sha1 sha256 sha512 sha3 keccak digest checksum Keccak-256 RIPEMD160",
    "module": "./tools/hashing.js"
  },
  {
    "id": "hash-modern",
    "cat": "해싱",
    "name": "BLAKE2 / BLAKE3 / xxHash 생성",
    "desc": "BLAKE2·BLAKE3·xxHash 값을 한 번에 계산합니다.",
    "keywords": "blake blake2 blake2b blake2s blake3 xxhash xxh64 xxh3 keyed hash digest 해시",
    "module": "./tools/hashing.js"
  },
  {
    "id": "hmac",
    "cat": "해싱",
    "name": "HMAC 생성",
    "desc": "메시지와 비밀 키로 HMAC 인증 코드를 만듭니다.",
    "keywords": "hmac mac key",
    "transfer": {
      "outputs": [
        {
          "id": "hash",
          "label": "HMAC 결과",
          "type": "hash",
          "targets": [
            "hash-analyze"
          ]
        }
      ]
    },
    "module": "./tools/hashing.js"
  },
  {
    "id": "hash-analyze",
    "cat": "해싱",
    "name": "해시 분석기",
    "desc": "해시의 길이와 형식으로 알고리즘 후보를 추정합니다.",
    "keywords": "hash identify analyze",
    "transfer": {
      "inputs": [
        {
          "id": "input",
          "label": "해시 값",
          "accepts": [
            "hash"
          ]
        }
      ]
    },
    "module": "./tools/hashing.js"
  },
  {
    "id": "checksum-file",
    "cat": "해싱",
    "name": "파일 해시 (체크섬)",
    "desc": "파일 해시를 계산하고 체크섬 목록과 대조합니다.",
    "keywords": "file checksum verify manifest gnu bsd download digest integrity sha md5 검증",
    "module": "./tools/hashing.js"
  },
  {
    "id": "checksum-crc",
    "cat": "해싱",
    "name": "체크섬 계산기 (CRC / Adler)",
    "desc": "텍스트나 파일의 CRC·Adler 체크섬을 계산합니다.",
    "keywords": "crc crc32 crc16 crc8 adler checksum modbus xmodem ccitt castagnoli CRC-8 CRC-16 CRC-32 CRC-32C Adler-32",
    "module": "./tools/hashing.js"
  },
  {
    "id": "classic-cipher",
    "cat": "암호화 / 복호화",
    "name": "고전 암호 (ROT13 / 카이사르 / 비제네르)",
    "desc": "ROT13·카이사르 등 고전 암호로 문장을 변환합니다.",
    "keywords": "rot13 rot47 caesar shift atbash vigenere railfence classic cipher 시저 카이사르 고전암호 치환 아트바시 비제네르 레일 펜스",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "aes",
    "cat": "암호화 / 복호화",
    "name": "AES 암호화/복호화",
    "desc": "비밀번호나 키로 데이터를 암호화하고 복호화합니다.",
    "keywords": "aes gcm cbc ctr rijndael symmetric authenticated encrypt pbkdf2 openssl 인증 암호화 레거시",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "des",
    "cat": "암호화 / 복호화",
    "name": "DES 암호화/복호화",
    "desc": "기존 DES 데이터와 호환할 때만 사용하세요.",
    "keywords": "des symmetric 레거시 대칭키",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "tripledes",
    "cat": "암호화 / 복호화",
    "name": "Triple DES 암호화/복호화",
    "desc": "기존 3DES 데이터와 호환할 때만 사용하세요.",
    "keywords": "3des triple des 레거시 대칭키",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "blowfish",
    "cat": "암호화 / 복호화",
    "name": "Blowfish 암호화/복호화",
    "desc": "기존 Blowfish 데이터와 호환할 때만 사용하세요.",
    "keywords": "blowfish symmetric 레거시 대칭키",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "xor",
    "cat": "암호화 / 복호화",
    "name": "XOR 암호화",
    "desc": "반복 키로 XOR을 적용하거나 원문을 복원합니다.",
    "keywords": "xor cipher",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "xor-brute",
    "cat": "암호화 / 복호화",
    "name": "XOR 브루트포스",
    "desc": "단일 바이트 XOR의 변환 결과를 비교합니다.",
    "keywords": "xor brute force crack single byte",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "ec-sign",
    "cat": "암호화 / 복호화",
    "name": "ECDSA / Ed25519 서명·검증",
    "desc": "ECDSA·Ed25519 키를 만들고 메시지에 서명하거나 검증합니다.",
    "keywords": "ecdsa ed25519 elliptic curve sign verify keypair p256 p384 p521 eddsa 타원곡선 서명 검증 P-256 P-384 P-521",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "password-hash",
    "cat": "암호화 / 복호화",
    "name": "비밀번호 해시 생성 / 검증",
    "desc": "Argon2·PBKDF2·bcrypt로 비밀번호 해시를 만들고 검증합니다.",
    "keywords": "password hash pbkdf2 bcrypt argon2 argon2id salt verify 비밀번호 해시 검증",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "otp",
    "cat": "암호화 / 복호화",
    "name": "TOTP / HOTP 생성·검증",
    "desc": "일회용 코드를 만들고 검증하거나 등록용 QR을 만듭니다.",
    "keywords": "totp hotp otp authenticator 2fa mfa qr one time password Base32 otpauth 시크릿",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "rsa-keygen",
    "cat": "암호화 / 복호화",
    "name": "RSA 키페어 생성",
    "desc": "RSA 개인키와 공개키를 PEM 형식으로 만듭니다.",
    "keywords": "rsa key pair generate pem",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "rsa-crypt",
    "cat": "암호화 / 복호화",
    "name": "RSA 암호화/복호화·서명/검증",
    "desc": "RSA로 짧은 메시지를 암복호화하거나 서명을 만들고 검증합니다.",
    "keywords": "rsa oaep encrypt decrypt sign verify",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "pgp-keygen",
    "cat": "암호화 / 복호화",
    "name": "PGP 키 생성",
    "desc": "이름과 이메일로 PGP 공개키와 개인키를 만듭니다.",
    "keywords": "pgp gpg key generate openpgp curve25519 rsa 4096 ascii armor 패스프레이즈",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "pgp-crypt",
    "cat": "암호화 / 복호화",
    "name": "PGP 암호화/복호화",
    "desc": "PGP 공개키로 메시지를 암호화하고 개인키로 복호화합니다.",
    "keywords": "pgp gpg encrypt decrypt openpgp curve25519 rsa ascii armor",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "token-gen",
    "cat": "암호화 / 복호화",
    "name": "토큰 / 시크릿 생성기",
    "desc": "무작위 토큰이나 단어로 된 패스프레이즈를 만듭니다.",
    "keywords": "token secret random password generate api key passphrase diceware entropy 패스프레이즈 엔트로피",
    "module": "./tools/cryptotools.js"
  },
  {
    "id": "x509-parse",
    "cat": "공개키 / 인증서",
    "name": "X.509 인증서 파싱",
    "desc": "PEM 인증서의 주체, 발급자, 유효기간을 확인합니다.",
    "keywords": "x509 certificate ssl tls pem parse 확장",
    "transfer": {
      "inputs": [
        {
          "id": "input",
          "label": "PEM 인증서",
          "accepts": [
            "pem"
          ]
        }
      ]
    },
    "module": "./tools/pki.js"
  },
  {
    "id": "pkcs10-csr",
    "cat": "공개키 / 인증서",
    "name": "PKCS#10 CSR 생성 / 파싱",
    "desc": "개인키로 CSR을 만들거나 요청 내용과 서명을 확인합니다.",
    "keywords": "pkcs10 csr certificate signing request create parse san 인증서 서명 요청",
    "transfer": {
      "inputs": [
        {
          "id": "privateKey",
          "label": "개인키 PEM",
          "accepts": [
            "pem"
          ]
        },
        {
          "id": "csr",
          "label": "CSR PEM",
          "accepts": [
            "pem"
          ]
        }
      ],
      "outputs": [
        {
          "id": "csr",
          "label": "CSR PEM",
          "type": "pem"
        }
      ]
    },
    "module": "./tools/pki.js"
  },
  {
    "id": "key-cert-match",
    "cat": "공개키 / 인증서",
    "name": "키·CSR·인증서 일치 확인",
    "desc": "키·CSR·인증서에 담긴 공개키가 같은지 비교합니다.",
    "keywords": "private public key csr certificate match spki fingerprint modulus 키 인증서 일치",
    "transfer": {
      "inputs": [
        {
          "id": "key",
          "label": "개인키 또는 공개키",
          "accepts": [
            "pem"
          ]
        },
        {
          "id": "csr",
          "label": "CSR",
          "accepts": [
            "pem"
          ]
        },
        {
          "id": "certificate",
          "label": "인증서",
          "accepts": [
            "pem"
          ]
        }
      ]
    },
    "module": "./tools/pki.js"
  },
  {
    "id": "certificate-chain",
    "cat": "공개키 / 인증서",
    "name": "인증서 체인 / 신뢰 검증",
    "desc": "인증서 체인을 로컬에서 검증하고 필요할 때만 온라인으로 조회합니다.",
    "keywords": "x509 certificate chain trust verify hostname root intermediate aia ocsp crl revocation 인증서 신뢰 검증 호스트명 앵커",
    "externalRequest": {
      "service": "인증서에 기록된 AIA·OCSP·CRL HTTP(S) 서버",
      "sends": "AIA·CRL 조회 요청, OCSP 인증서 식별자와 접속 IP를",
      "privacy": "“체인 검증”은 입력한 인증서 내용을 외부 서버로 전송하지 않습니다. 온라인 조회 전 대상 주소를 확인하세요.",
      "cors": true,
      "action": "“온라인 AIA·OCSP·CRL 확인” 버튼"
    },
    "transfer": {
      "inputs": [
        {
          "id": "chain",
          "label": "인증서 체인 PEM",
          "accepts": [
            "pem"
          ]
        },
        {
          "id": "anchors",
          "label": "신뢰 앵커 PEM",
          "accepts": [
            "pem"
          ]
        }
      ]
    },
    "module": "./tools/pki.js"
  },
  {
    "id": "asn1-parse",
    "cat": "공개키 / 인증서",
    "name": "ASN.1 Hex 파싱",
    "desc": "DER 데이터를 읽어 ASN.1 구조를 단계별로 표시합니다.",
    "keywords": "asn1 der parse hex",
    "transfer": {
      "inputs": [
        {
          "id": "input",
          "label": "ASN.1 DER",
          "accepts": [
            "asn1",
            "hex",
            "pem"
          ]
        }
      ]
    },
    "module": "./tools/pki.js"
  },
  {
    "id": "pem-hex",
    "cat": "공개키 / 인증서",
    "name": "PEM ↔ Hex 변환",
    "desc": "PEM 블록과 DER의 16진수 표기를 서로 바꿉니다.",
    "keywords": "pem hex der base64 convert",
    "transfer": {
      "inputs": [
        {
          "id": "input",
          "label": "PEM 또는 Hex",
          "accepts": [
            "pem",
            "hex",
            "asn1"
          ]
        }
      ],
      "outputs": [
        {
          "id": "pem",
          "label": "PEM",
          "type": "pem"
        },
        {
          "id": "hex",
          "label": "DER Hex",
          "type": "hex"
        }
      ]
    },
    "module": "./tools/pki.js"
  },
  {
    "id": "jwk-pem",
    "cat": "공개키 / 인증서",
    "name": "JWK ↔ PEM 변환",
    "desc": "JWK와 PEM을 서로 바꾸고 키 지문을 계산합니다.",
    "keywords": "jwk pem spki pkcs8 jwt jose kid thumbprint rfc7638 rsa ec ed25519 키 변환 RFC 7638",
    "transfer": {
      "inputs": [
        {
          "id": "input",
          "label": "JWK 또는 PEM",
          "accepts": [
            "jwk",
            "pem"
          ]
        }
      ],
      "outputs": [
        {
          "id": "pem",
          "label": "PEM",
          "type": "pem"
        },
        {
          "id": "jwk",
          "label": "JWK",
          "type": "jwk"
        }
      ]
    },
    "module": "./tools/pki.js"
  },
  {
    "id": "ssh-hostkey",
    "cat": "공개키 / 인증서",
    "name": "SSH 공개키 파싱",
    "desc": "SSH 공개키의 종류, 크기, 지문을 확인합니다.",
    "keywords": "ssh key fingerprint host rsa ed25519 authorized_keys",
    "module": "./tools/pki.js"
  },
  {
    "id": "privkey-info",
    "cat": "공개키 / 인증서",
    "name": "RSA/EC 개인키 정보",
    "desc": "PEM 개인키의 종류와 크기를 확인하고 공개키를 추출합니다.",
    "keywords": "private key rsa ec dsa info modulus",
    "transfer": {
      "inputs": [
        {
          "id": "input",
          "label": "PEM 개인키",
          "accepts": [
            "pem"
          ]
        }
      ]
    },
    "module": "./tools/pki.js"
  },
  {
    "id": "subnet",
    "cat": "네트워크",
    "name": "IPv4 서브넷 계산기",
    "desc": "IPv4와 CIDR로 네트워크 주소와 호스트 범위를 계산합니다.",
    "keywords": "subnet cidr netmask network broadcast 브로드캐스트",
    "module": "./tools/network.js"
  },
  {
    "id": "ipv4-convert",
    "cat": "네트워크",
    "name": "IPv4 주소 변환기",
    "desc": "IPv4 주소와 2·10·16진수 표기를 서로 바꿉니다.",
    "keywords": "ipv4 decimal binary hex integer 2진수 10진수 16진수",
    "module": "./tools/network.js"
  },
  {
    "id": "ip-range",
    "cat": "네트워크",
    "name": "IP 대역 ↔ CIDR 변환",
    "desc": "IPv4 범위를 CIDR로 묶거나 개별 주소로 펼칩니다.",
    "keywords": "ip range cidr expand list",
    "module": "./tools/network.js"
  },
  {
    "id": "subnet6",
    "cat": "네트워크",
    "name": "IPv6 서브넷 계산기",
    "desc": "IPv6와 CIDR로 주소 범위와 개수를 계산합니다.",
    "keywords": "ipv6 subnet cidr prefix network range ip6.arpa reverse dns 서브넷 네트워크 역방향",
    "module": "./tools/network.js"
  },
  {
    "id": "ipv6-ula",
    "cat": "네트워크",
    "name": "IPv6 ULA 생성기",
    "desc": "서브넷 ID로 IPv6 고유 로컬 주소를 만듭니다.",
    "keywords": "ipv6 ula unique local rfc4193 프리픽스",
    "module": "./tools/network.js"
  },
  {
    "id": "mac-format",
    "cat": "네트워크",
    "name": "MAC 주소 포맷/생성",
    "desc": "MAC 주소의 구분자를 바꾸거나 새 주소를 만듭니다.",
    "keywords": "mac address format vendor oui random 랜덤",
    "module": "./tools/network.js"
  },
  {
    "id": "user-agent",
    "cat": "네트워크",
    "name": "User-Agent 파서",
    "desc": "User-Agent에서 브라우저, 운영체제, 기기 정보를 읽습니다.",
    "keywords": "user agent parse browser os device 디바이스",
    "module": "./tools/network.js"
  },
  {
    "id": "dns-lookup",
    "cat": "네트워크",
    "name": "DNS over HTTPS 조회",
    "desc": "입력한 도메인을 Cloudflare에 보내 DNS 레코드를 조회합니다.",
    "keywords": "dns doh lookup resolve resolver dig nslookup a aaaa mx txt cname",
    "externalRequest": {
      "service": "Cloudflare DNS over HTTPS",
      "sends": "입력한 도메인과 선택한 레코드 타입을",
      "privacy": "Cloudflare에서 접속 IP를 확인할 수 있습니다. 내부 도메인이나 민감한 호스트 이름은 입력하지 마세요.",
      "cors": true
    },
    "module": "./tools/network.js"
  },
  {
    "id": "extract",
    "cat": "네트워크",
    "name": "이메일/URL/IP 추출",
    "desc": "텍스트에서 이메일, URL, 도메인, IP 주소를 찾습니다.",
    "keywords": "extract email url domain ip regex",
    "module": "./tools/network.js"
  },
  {
    "id": "csp-header",
    "cat": "네트워크",
    "name": "CSP 헤더 생성기",
    "desc": "CSP 헤더를 만들고 누락되거나 주의할 설정을 확인합니다.",
    "keywords": "csp content security policy header 보안 헤더 unsafe-inline unsafe-eval Content-Security-Policy",
    "module": "./tools/network.js"
  },
  {
    "id": "http-status",
    "cat": "네트워크",
    "name": "HTTP 상태 코드 참조",
    "desc": "번호나 이름으로 HTTP 상태 코드를 찾습니다.",
    "keywords": "http status code reference 404 500",
    "module": "./tools/network.js"
  },
  {
    "id": "mime-types",
    "cat": "네트워크",
    "name": "MIME 타입 참조",
    "desc": "확장자나 MIME 타입으로 관련 형식을 찾습니다.",
    "keywords": "mime type content-type extension",
    "module": "./tools/network.js"
  },
  {
    "id": "keycode",
    "cat": "네트워크",
    "name": "키코드 뷰어",
    "desc": "키를 눌러 key, code, keyCode 값을 확인합니다.",
    "keywords": "keycode keyboard event key which",
    "module": "./tools/network.js"
  },
  {
    "id": "device-info",
    "cat": "네트워크",
    "name": "기기 정보 뷰어",
    "desc": "현재 브라우저와 화면, 시스템 정보를 확인합니다.",
    "keywords": "device screen browser info viewport",
    "module": "./tools/network.js"
  },
  {
    "id": "unix-time",
    "cat": "날짜 / 시간",
    "name": "Unix 타임스탬프 변환",
    "desc": "Unix 초·밀리초와 날짜를 서로 바꿉니다.",
    "keywords": "unix timestamp epoch time convert posix milliseconds seconds",
    "module": "./tools/datetime.js"
  },
  {
    "id": "datetime-format",
    "cat": "날짜 / 시간",
    "name": "날짜-시간 형식 변환기",
    "desc": "날짜와 시각을 ISO·RFC 또는 원하는 패턴으로 표시합니다.",
    "keywords": "date time format iso rfc strftime 커스텀",
    "module": "./tools/datetime.js"
  },
  {
    "id": "filetime",
    "cat": "날짜 / 시간",
    "name": "Windows Filetime 변환",
    "desc": "Windows FILETIME과 날짜를 서로 바꿉니다.",
    "keywords": "filetime windows ldap ntfs timestamp",
    "module": "./tools/datetime.js"
  },
  {
    "id": "utc-local",
    "cat": "날짜 / 시간",
    "name": "UTC ↔ 로컬 / 시간대 변환",
    "desc": "한 시각을 서울·뉴욕 등 여러 시간대로 비교합니다.",
    "keywords": "utc local timezone convert offset",
    "module": "./tools/datetime.js"
  },
  {
    "id": "stopwatch",
    "cat": "날짜 / 시간",
    "name": "스톱워치 / 타이머",
    "desc": "경과 시간과 랩을 기록하거나 카운트다운을 시작합니다.",
    "keywords": "stopwatch timer countdown chronometer",
    "module": "./tools/datetime.js"
  },
  {
    "id": "date-calc",
    "cat": "날짜 / 시간",
    "name": "날짜 계산기 (D-day / 더하기)",
    "desc": "두 날짜의 차이를 구하거나 기준일에 기간을 더하고 뺍니다.",
    "keywords": "date calculator dday diff add subtract days between 디데이 영업일",
    "module": "./tools/datetime.js"
  },
  {
    "id": "qr-generate",
    "cat": "이미지 / 미디어 / QR",
    "name": "QR 코드 생성기",
    "desc": "텍스트나 URL을 QR 코드로 만들고 PNG로 저장합니다.",
    "keywords": "qr code generate url png 큐알코드 생성기",
    "module": "./tools/media.js"
  },
  {
    "id": "wifi-qr",
    "cat": "이미지 / 미디어 / QR",
    "name": "WiFi QR 코드 생성기",
    "desc": "Wi-Fi 접속 정보를 스캔용 QR 코드로 만듭니다.",
    "keywords": "wifi qr wireless password ssid 와이파이 큐알코드 생성기",
    "module": "./tools/media.js"
  },
  {
    "id": "base64-image",
    "cat": "이미지 / 미디어 / QR",
    "name": "Base64 ↔ 이미지",
    "desc": "이미지와 Base64 데이터 URI를 서로 바꿉니다.",
    "keywords": "base64 image data uri encode decode 베이스64 이미지",
    "transfer": {
      "inputs": [
        {
          "id": "input",
          "label": "Base64 또는 Data URI",
          "accepts": [
            "base64",
            "data-uri"
          ]
        }
      ],
      "outputs": [
        {
          "id": "data-uri",
          "label": "이미지 Data URI",
          "type": "data-uri"
        }
      ]
    },
    "module": "./tools/media.js"
  },
  {
    "id": "image-convert",
    "cat": "이미지 / 미디어 / QR",
    "name": "이미지 포맷 변환기",
    "desc": "이미지를 자르고 회전하거나 크기와 형식을 바꿉니다.",
    "keywords": "image convert png jpeg webp gif bmp svg resize crop rotate flip compress quality metadata exif orientation 회전 반전 자르기 ZIP 이미지변환",
    "module": "./tools/media.js"
  },
  {
    "id": "bg-remove",
    "cat": "이미지 / 미디어 / QR",
    "name": "배경 투명화",
    "desc": "단색 배경을 투명하게 바꾸고 PNG로 저장합니다.",
    "keywords": "background transparent remove alpha chroma key png 로고 도장 스캔",
    "module": "./tools/media.js"
  },
  {
    "id": "qr-read",
    "cat": "이미지 / 미디어 / QR",
    "name": "QR 코드 리더",
    "desc": "카메라로 코드를 스캔하거나 이미지에서 QR을 읽습니다.",
    "keywords": "qr barcode code 128 ean data matrix camera read scan decode reader wifi 바코드 클립보드 큐알코드 리더",
    "module": "./tools/media.js"
  },
  {
    "id": "exif-viewer",
    "cat": "이미지 / 미디어 / QR",
    "name": "EXIF 뷰어 / 메타데이터 제거",
    "desc": "사진의 촬영 정보와 위치를 보고 메타데이터를 지웁니다.",
    "keywords": "exif metadata gps remove strip privacy jpeg png 위치정보 재압축",
    "module": "./tools/media.js"
  },
  {
    "id": "favicon-gen",
    "cat": "이미지 / 미디어 / QR",
    "name": "파비콘 생성기",
    "desc": "이미지 한 장으로 ICO·PNG 아이콘과 HTML 태그를 만듭니다.",
    "keywords": "favicon ico png apple touch icon generator site",
    "module": "./tools/media.js"
  },
  {
    "id": "image-palette",
    "cat": "이미지 / 미디어 / QR",
    "name": "이미지 색상 팔레트 추출",
    "desc": "이미지에서 대표 색상과 각 색의 비율을 추출합니다.",
    "keywords": "palette color extract dominant image 색상 추출 median cut",
    "module": "./tools/media.js"
  },
  {
    "id": "image-ascii-art",
    "cat": "이미지 / 미디어 / QR",
    "name": "이미지 아스키아트 변환기",
    "desc": "밝기에 따라 이미지를 문자 그림으로 바꿉니다.",
    "keywords": "ascii art image to text 텍스트 아트 아스키 그림 변환기 문자셋",
    "module": "./tools/media.js"
  },
  {
    "id": "statistics",
    "cat": "수학 / 논리 / 랜덤",
    "name": "산술 / 통계 계산",
    "desc": "숫자 목록의 합계, 평균, 중앙값, 표준편차를 구합니다.",
    "keywords": "sum average mean median stddev statistics variance",
    "module": "./tools/mathtools.js"
  },
  {
    "id": "bitwise",
    "cat": "수학 / 논리 / 랜덤",
    "name": "비트 논리 연산",
    "desc": "비트 폭을 정해 논리 연산, 시프트, 회전을 계산합니다.",
    "keywords": "bitwise and or xor not shift rotate",
    "module": "./tools/mathtools.js"
  },
  {
    "id": "math-eval",
    "cat": "수학 / 논리 / 랜덤",
    "name": "수식 계산기",
    "desc": "줄마다 수식을 입력해 함수와 상수를 계산합니다.",
    "keywords": "math calculator evaluate expression formula sin cos sqrt log pi",
    "module": "./tools/mathtools.js"
  },
  {
    "id": "percentage",
    "cat": "수학 / 논리 / 랜덤",
    "name": "퍼센트 계산기",
    "desc": "비율, 증감률, 퍼센트 적용 전후의 값을 계산합니다.",
    "keywords": "percent percentage ratio increase decrease",
    "module": "./tools/mathtools.js"
  },
  {
    "id": "unit-converter",
    "cat": "수학 / 논리 / 랜덤",
    "name": "범용 단위 변환기",
    "desc": "단위를 바꾸고 전체 환산표를 확인합니다.",
    "keywords": "단위 변환 길이 넓이 면적 무게 질량 온도 섭씨 화씨 켈빈 부피 속도 unit converter length area weight temperature volume speed",
    "module": "./tools/mathtools.js"
  },
  {
    "id": "random-number",
    "cat": "수학 / 논리 / 랜덤",
    "name": "랜덤 숫자 생성기",
    "desc": "원하는 범위에서 무작위 정수나 실수를 뽑습니다.",
    "keywords": "random number generate dice",
    "module": "./tools/mathtools.js"
  },
  {
    "id": "uuid-generate",
    "cat": "수학 / 논리 / 랜덤",
    "name": "UUID / ULID / NanoID 생성·분석기",
    "desc": "식별자를 만들거나 형식과 생성 시각을 확인합니다.",
    "keywords": "uuid guid ulid nanoid unique id generate analyze validate timestamp variant entropy random v1 v4 v6 v7 메타데이터",
    "module": "./tools/mathtools.js"
  },
  {
    "id": "random-port",
    "cat": "수학 / 논리 / 랜덤",
    "name": "랜덤 포트 생성기",
    "desc": "1024~65535 범위에서 포트 번호를 무작위로 뽑습니다.",
    "keywords": "random port tcp udp",
    "module": "./tools/mathtools.js"
  },
  {
    "id": "gzip",
    "cat": "압축 / 아카이브",
    "name": "Gzip 압축/해제",
    "desc": "텍스트나 파일을 Gzip으로 압축하거나 해제합니다.",
    "keywords": "gzip gz compress file",
    "module": "./tools/archive.js"
  },
  {
    "id": "raw-deflate",
    "cat": "압축 / 아카이브",
    "name": "Raw Deflate/Inflate",
    "desc": "헤더 없이 DEFLATE로 압축하거나 해제합니다.",
    "keywords": "deflate inflate raw zlib",
    "module": "./tools/archive.js"
  },
  {
    "id": "zlib",
    "cat": "압축 / 아카이브",
    "name": "Zlib 압축/해제",
    "desc": "zlib 형식으로 데이터를 압축하거나 해제합니다.",
    "keywords": "zlib deflate compress",
    "module": "./tools/archive.js"
  },
  {
    "id": "lzma",
    "cat": "압축 / 아카이브",
    "name": "LZMA 압축/해제",
    "desc": ".lzma 형식으로 데이터를 압축하거나 해제합니다.",
    "keywords": "lzma alone compress decompress 압축 해제 worker",
    "module": "./tools/archive.js"
  },
  {
    "id": "brotli",
    "cat": "압축 / 아카이브",
    "name": "Brotli 압축/해제",
    "desc": "Brotli 압축 품질을 고르거나 .br 데이터를 해제합니다.",
    "keywords": "brotli br compress decompress web content-encoding 압축 해제 worker",
    "module": "./tools/archive.js"
  },
  {
    "id": "zstd",
    "cat": "압축 / 아카이브",
    "name": "Zstandard 압축/해제",
    "desc": "Zstandard 압축 레벨을 고르거나 .zst 데이터를 해제합니다.",
    "keywords": "zstd zstandard zst compress decompress 압축 해제 worker",
    "module": "./tools/archive.js"
  },
  {
    "id": "bzip2",
    "cat": "압축 / 아카이브",
    "name": "Bzip2 해제",
    "desc": ".bz2 데이터와 파일을 압축 해제합니다.",
    "keywords": "bzip2 bz2 decompress worker",
    "module": "./tools/archive.js"
  },
  {
    "id": "lz4",
    "cat": "압축 / 아카이브",
    "name": "LZ4 압축/해제",
    "desc": "LZ4 프레임을 압축하거나 체크섬을 확인하며 해제합니다.",
    "keywords": "lz4 compress fast",
    "module": "./tools/archive.js"
  },
  {
    "id": "zip",
    "cat": "압축 / 아카이브",
    "name": "ZIP 생성/해제",
    "desc": "여러 파일을 ZIP으로 묶거나 원하는 항목을 추출합니다.",
    "keywords": "zip archive unzip compress extract",
    "module": "./tools/archive.js"
  },
  {
    "id": "tar",
    "cat": "압축 / 아카이브",
    "name": "Tar 아카이브/해제",
    "desc": "파일을 tar로 묶거나 tar·tar.gz에서 추출합니다.",
    "keywords": "tar archive gzip tgz",
    "module": "./tools/archive.js"
  }
]);
