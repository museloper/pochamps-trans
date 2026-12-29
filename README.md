# 포챔스 DB 한국어 도우미 (비공식)

champs.pokedb.tokyo의 일본어 명칭을 한국어로 바꾸는 크롬 확장 프로그램입니다.

## 내 크롬에서 써 보기
1. `chrome://extensions`를 열고 오른쪽 위 **개발자 모드**를 켭니다.
2. **압축해제된 확장 프로그램을 로드합니다**를 눌러 `extension` 폴더를 선택합니다.

## 번역 고치기
| 고칠 것 | 파일 |
|---|---|
| 포켓몬, 도구 등 이름 | `scripts/overrides.json` 수정 후 `node scripts/build-dict.mjs` |
| 리전 폼 등 폼 이름 | `extension/dict/forms.js` |
| 메뉴와 안내 문구 | `extension/dict/ui.js` |

`node scripts/build-dict.mjs --refresh`는 PokeAPI의 최신 데이터를 다시 받습니다.

## 테스트
```
node --test tests/translator.test.mjs
node tests/e2e.mjs pages      # 페이지별로 남은 일본어 출력
node tests/e2e.mjs search     # 한국어 검색
node tests/e2e.mjs settings   # 켜기/끄기, 병기
```

## 배포
`extension/manifest.json`의 `version`을 올리고 `python scripts/package.py`를 실행하면 `dist/`에 업로드용 ZIP이 생깁니다. 등록 문구와 이미지는 `store/`에 있습니다.
