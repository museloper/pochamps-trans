<div align="center">

<img src="extension/icons/128.png" width="112" alt="포챔스 DB 한국어 도우미 아이콘">

# 포챔스 DB 한국어 도우미

**일본어로만 제공되는 포켓몬 배틀 데이터베이스([챔피언스](https://champs.pokedb.tokyo/), [스칼렛·바이올렛](https://sv.pokedb.tokyo/))를 한국어로 보여주는 비공식 크롬 확장 프로그램**

[![Release](https://img.shields.io/github/v/release/museloper/pochamps-trans?label=release&color=2563eb)](https://github.com/museloper/pochamps-trans/releases/latest) ![Manifest V3](https://img.shields.io/badge/Manifest-V3-2563eb) ![데이터 수집 없음](https://img.shields.io/badge/데이터_수집-없음-22a06b)

[설치](#설치) · [기능](#기능) · [개인정보](#개인정보) · [개발](#개발)

</div>

![번역 전후 비교](store/before-after.png)

## 기능

| 기능 | 설명 |
|---|---|
| **명칭 번역** | 포켓몬, 기술, 특성, 도구, 성격, 타입을 한국어 명칭으로 표시 |
| **폼까지 구분** | 메가진화, 리전 폼, 로토무 폼 등 `ヤドキング (ガラル)` → `야도킹 (가라르)` |
| **한국어 검색** | 검색창과 랭킹 필터에 `한카`만 입력해도 한카리아스를 찾음 |
| **일본어 함께 표시** | `한카리아스 (ガブリアス)`처럼 원문 병기 |
| **즉시 켜기/끄기** | 새로고침 없이 원문으로 전환 |
| **바로가기** | 확장 프로그램 아이콘에서 지원 사이트로 이동 |

![한국어 검색](store/screenshot-2.png)

## 설치

**[크롬 웹 스토어에서 설치하기](https://chromewebstore.google.com/detail/dbcjppnmfebeidccmpfggmplkkaplckh)**

스토어 페이지에서 **Chrome에 추가**를 누른 뒤 지원 사이트에 접속하면 자동으로 번역됩니다.

<details>
<summary><b>ZIP 파일로 직접 설치하기</b></summary>

1. [최신 릴리스](https://github.com/museloper/pochamps-trans/releases/latest)에서 `pochamps-trans-x.x.x.zip`을 내려받아 압축을 풉니다.
2. 크롬에서 `chrome://extensions`를 열고 오른쪽 위 **개발자 모드**를 켭니다.
3. **압축해제된 확장 프로그램을 로드합니다**를 눌러 압축을 푼 폴더를 선택합니다.

</details>

설정은 브라우저 오른쪽 위의 확장 프로그램 아이콘을 누르면 바꿀 수 있습니다.

## 개인정보

어떤 정보도 수집하거나 전송하지 않습니다. 번역은 확장에 들어 있는 사전으로 브라우저 안에서만 이루어집니다.

| 권한 | 용도 |
|---|---|
| `champs.pokedb.tokyo`, `sv.pokedb.tokyo` | 두 사이트의 화면을 번역 |
| `storage` | 켜기/끄기와 병기 설정 저장 |

자세한 내용은 [개인정보처리방침](https://museloper.github.io/pochamps-trans-privacy/)에 있습니다.

## 알려진 제한

- 기술과 특성의 설명문, 가이드와 이용약관 본문은 일본어로 표시됩니다.
- 트레이너 이름과 구축 기사 제목은 작성자가 쓴 원문을 유지합니다.
- 스칼렛·바이올렛판의 원그래프 안 글자는 그림이라 일본어로 표시됩니다. 그래프 아래 목록은 번역됩니다.
- 최신 메가스톤과 일부 폼 이름은 게임 내 표기와 다를 수 있습니다.

오역이나 번역되지 않은 말을 발견하면 [이슈](https://github.com/museloper/pochamps-trans/issues)로 알려 주세요. 페이지 주소와 일본어 원문을 함께 적어 주시면 빠르게 고칠 수 있습니다.

## 개발

외부 라이브러리나 빌드 과정 없이 `extension` 폴더를 그대로 크롬에 불러올 수 있습니다.

```text
extension/
├─ translator.js   일본어 문구 → 한국어 변환
├─ content.js      화면 번역, 나중에 그려지는 내용 감지
├─ search.js       한국어 검색
├─ popup.*         설정 창
└─ dict/           명칭, 폼 이름, 메뉴 문구 사전
scripts/           사전 생성, 아이콘 생성, ZIP 묶기
tests/             번역 단위 테스트, 실제 크롬 테스트
```

<details>
<summary><b>번역 고치기</b></summary>

| 고칠 것 | 파일 |
|---|---|
| 포켓몬, 도구 등 명칭 | `scripts/overrides.json` 수정 후 `node scripts/build-dict.mjs` |
| 리전 폼 등 폼 이름 | `extension/dict/forms.js` |
| 메뉴와 안내 문구 | `extension/dict/ui.js` |

`node scripts/build-dict.mjs --refresh`는 PokeAPI의 최신 데이터를 다시 받습니다.

</details>

<details>
<summary><b>테스트와 배포</b></summary>

Node.js 22 이상과 크롬이 필요합니다. ZIP 묶기에는 Python을 사용합니다.

```sh
node --test tests/translator.test.mjs   # 번역 규칙
node tests/e2e.mjs pages                # 페이지별로 남은 일본어 확인
node tests/e2e.mjs search               # 한국어 검색
node tests/e2e.mjs settings             # 켜기/끄기, 병기, 바로가기
node tests/e2e.mjs sv                   # 스칼렛·바이올렛판
```

`extension/manifest.json`의 `version`을 올리고 `python scripts/package.py`를 실행하면 `dist/`에 업로드용 ZIP이 생깁니다.

</details>

## 출처와 고지

- 명칭 데이터: [PokeAPI](https://github.com/PokeAPI/pokeapi) ([BSD-3-Clause](extension/LICENSE-PokeAPI.txt))
- 개인이 만든 비공식 도구이며 배틀 데이터베이스 챔피언스, 닌텐도, 주식회사 포켓몬, 크리쳐스, 게임프리크와 관련이 없습니다. 포켓몬 관련 명칭과 이미지의 권리는 각 권리자에게 있습니다.
