# 데모 앱

`demo/` 는 라이브러리를 쓰는 서버 없는 정적 웹 앱이다. 씬 하나를 브라우저 메모리에 두고 보고 고친다. 새로 고치면
작업이 사라진다(내보내지 않은 변경이 있으면 브라우저가 떠나기 전에 묻는다).

## 화면

| 화면 | 무엇이 보이나                                                                                                                |
| ---- | ---------------------------------------------------------------------------------------------------------------------------- |
| 빈   | 놓기 안내 · "파일 더하기" · "빈 씬으로 시작". three 와 라이브러리 화면을 싣지 않는다                                         |
| 보기 | `TwinViewer`. "배치 편집" 으로 편집기에 간다                                                                                 |
| 편집 | `TwinSceneEditor`. "뷰어" 로 돌아간다(저장하지 않은 변경이 있으면 편집기가 묻는다). 놓은 GLB · DXF 를 `importFile` 로 받는다 |

위 막대에는 파일 더하기 · 새 씬 · 내보내기(씬이 있을 때) · 언어 · 테마 · 저장소 링크가 있다. 새 씬 · 씬 파일 열기는
지금 씬을 닫는다. 내보내지 않은 변경 · 편집기에서 저장하지 않은 변경이 있으면 먼저 묻는다.

탭 아이콘(`public/favicon.svg`)은 app.cvp.run 의 `favicon.svg` 에 이 라이브러리의 배지(분홍색 바탕의 정육면체 둘)를
얹은 것이다. 배지의 색과 그림은 `cvp-*` 라이브러리마다 달라 데모를 여럿 열어도 탭에서 구분된다.

## 파일 받기

창 어디에 놓아도 되고(폴더를 놓으면 안의 파일을 모두 읽는다) "파일 더하기" 로 골라도 된다. `demo/intake/ingest.ts`
가 확장자로 가른다.

| 파일                      | 하는 일                                                                                                                |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `.json`(`.twin.json`)     | 씬 파일로 읽어 씬을 연다(보기). 여럿이면 첫 것만 열고 나머지는 건너뛴다고 알린다                                       |
| `.glb`                    | 씬의 모델 노드가 가리키는데 파일이 없는 모델이면 검사해 곧바로 채운다. 아니면 편집기의 모델 가져오기로 넘긴다          |
| `.dxf`                    | 편집기의 평면도 가져오기로 넘긴다                                                                                      |
| `.png` · `.jpg` · `.webp` | 화면 그림에 더한다(라이브러리의 `inspectScreenImage` 가 형식 · 크기를 본다). 편집기의 바인딩 패널에서 화면 노드에 건다 |
| 그 밖                     | 건너뛰고 알린다                                                                                                        |

형식(MIME)이 빈 그림 파일은 확장자로 형식을 붙여 검사한다. 씬 없이 GLB · DXF · 그림을 놓으면 빈 씬을 열고
받는다. 편집기의 가져오기는 한 번에 하나라, 새 GLB · DXF 를 여럿 놓으면 첫 것만 넘기고 나머지는 다시 놓으라고
알린다.

## 견본

빈 화면의 카드와, 씬을 연 뒤 위 막대의 "견본" 이 `public/samples/` 의 묶음을 고르게 한다(`demo/intake/samples.ts`).
고르면 묶음의 파일을 받아 놓은 파일과 같은 길로 넣는다. 출처 · 라이선스는 `public/samples/LICENSES.md` 다.

| 묶음                  | 파일                                                                         |
| --------------------- | ---------------------------------------------------------------------------- |
| Small production line | 장비 열하나 · 값 채널 아홉 · 1분 각본의 씬(`scripts/twin-samples.mjs`)       |
| From a floor plan     | DXF 를 평면도 가져오기로 들인 작업장 씬. 도면(`floorplan.dxf`)은 카드의 링크 |
| glTF Sample Assets    | Khronos 의 GLB 둘과 그것을 놓은 씬. GLB 가 자리 표시를 곧바로 채운다         |

시험(`demo/intake/samples.test.ts`)이 목록의 파일이 있는지 · 크기 합 · 씬 파일이 스키마를 통과하는지 · 씬이 놓은
모델과 묶음의 GLB 가 같은지 · 합계 5 MB 아래인지 본다. 견본을 바꾸면 `./node scripts/twin-samples.mjs` 로 다시
만들고, 카드 그림(`thumb.png`, 480 × 224)은 데모에서 연 화면을 찍는다.

## 씬 파일

내보내기는 `<씬 이름>.twin.json` 을 내려받는다. 꼴은 [문서 형식](document-format.md) 의 "내보내기 파일" 이다
(`demo/intake/export.ts`). 읽기(`demo/intake/twin-file.ts`)는 zod 로 형식 표지 · 버전 · 내용을 검사하고, 문서는
`parseTwinDocument` 로 다시 고른다. 읽지 못한 까닭(JSON 아님 · 형식 아님 · 모르는 버전 · 내용 틀림)을 알린다.

- 놓은 GLB · 화면 그림은 싣지 않는다. 내보낼 때 빠진 파일(놓인 모델 · 건 그림)의 이름을 알린다
- 편집기에서 저장하지 않은 변경은 싣지 않는다(내보내기는 저장된 씬을 쓴다). 있으면 알린다
- 바인딩의 id 는 싣지 않는다. 열 때 새로 매긴다
- 모델 id 는 파일 내용의 SHA-256 앞 16 바이트(32 자 16진수)다(`demo/intake/model-id.ts`). 같은 GLB 를 다시 놓으면 같은
  id 라, 내보낸 씬을 연 뒤 GLB 를 놓으면 자리 표시였던 노드가 채워진다

## 메모리 host

`demo/host/` 가 [host 포트](host-port.md) 를 필수 항목과 선택 묶음 전부로 구현한다.

| 파일         | 내용                                                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `store.ts`   | 상태 하나(`DemoState`: 씬 · 값 · 모델 · 화면 그림 · 시나리오 · 녹화 · 조각 · 썸네일 · `dirtySinceExport` · `revision`)와 구독     |
| `actions.ts` | 상태를 바꾸는 함수. 포트의 변경(저장 · 바인딩 · 값 · 모델 · 그림 · 시나리오 · 녹화)과 앱의 일(새 씬 · 씬 파일 열기 · 내보냄 표시) |
| `host.ts`    | `DEMO_HOST`: 상태를 `useSyncExternalStore` 로 읽는 훅과 변경 훅(`mutation.ts`)                                                    |

- 문서 저장은 읽은 버전이 아니면 `scene_conflict` 로 던진다(포트의 `saveConflict`). 씬에 놓인 모델 지우기는
  `model_in_use` 다. 오류 문구는 데모의 `hostError.*` 다
- 모델 · 화면 그림의 주소는 object URL 이다. 지우거나 새 씬 · 씬 파일을 열면 해제한다
- 내보낼 것이 바뀌면(문서 · 바인딩 · 값 · 시나리오) `dirtySinceExport` 가 서고, 내보내면 내린다
- 새 씬 · 씬 파일을 열면 `revision` 이 올라 작업 화면을 새로 만든다(편집 세션 · 뷰어 상태를 비운다)

## 덩어리

빈 화면이 받는 것은 진입 덩어리(`index`)와 React(`react`) 뿐이다. 작업 화면(`Workspace`: 라이브러리 화면 · 문구)과
파일 받기(`ingest`: zod 검사 · GLB 검사)는 처음 쓸 때 읽는다. `package.json` 의 `config.demoChunks` 가 three 를 두
덩어리(`three` · `three-addons`)로 뗀다.

| 덩어리(Phase 7 에 잰 값)       | 크기   | gzip   |
| ------------------------------ | ------ | ------ |
| 첫 화면(`index` · `react`)     | 520 KB | 166 KB |
| `Workspace`                    | 628 KB | 188 KB |
| `three` · `three-addons`       | 839 KB | 212 KB |
| zod · 검사 공용(`model-id` 등) | 91 KB  | 26 KB  |

zod 4 는 객체 스키마를 만들 때 `Function('')` 으로 eval 을 써도 되는지 떠본다. CSP 가 그 시도를 위반으로 적으므로
`demo/zod-jitless.ts` 가 `z.config({jitless: true})` 로 떠보기를 끈다. `demo/main.tsx` 가 이 모듈을 앱보다 먼저
가져온다. 앱이 가져오는 데모 host 가 `@cvprun/twin/core` 의 스키마를 쓰므로, 본문에서 부르면 스키마가 이미 만들어진
뒤다.

## 경계

| 자리         | 가져올 수 있는 것                                                   |
| ------------ | ------------------------------------------------------------------- |
| `src/`       | `@/…`(자기 `src/`)와 npm 패키지                                     |
| `demo/`      | `~/…`(자기 `demo/`) · `@cvprun/twin` 과 그 공개 진입점 · npm 패키지 |
| `e2e-tests/` | Playwright 와 Node 내장 모듈                                        |

ESLint `no-restricted-imports` 가 편집 중에 알리고, `src/boundary.test.ts` 가 동적 `import()` · `new URL()` ·
`vi.mock()` 의 경로까지 본다. 데모는 패키지 이름으로만 라이브러리를 가져오므로 공개 진입점에 없는 것은 쓰지
못한다. 개발 · 빌드에서는 `scripts/package-info.mjs` 의 별칭이 패키지 이름을 `src/` 로 잇는다.

`src/core.ts`(`@cvprun/twin/core`)에서 닿는 모듈은 `react` · `react-dom` · `three` · DOM 전역을 쓰지 않는다.
`src/boundary.test.ts` 가 진입점에서 `@/…` 로 닿는 파일을 모두 읽어 본다.

`src/` 안에도 층의 경계가 있다([공개 API](api.md) 의 "층"). 같은 두 장치가 본다.

| 자리                                                                                                             | 가져오지 않는 것                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| L1 화면 조각(`src/editor/components/` · `src/viewer/components/` · `src/scene/*.tsx` · `src/canvas/*.tsx`)       | `@/host/…` · 세션 스토어(`@/*/state/…`) · 데이터 훅(`@/*/hooks/…`). 소스에 `localStorage` · `sessionStorage` 도 없다 |
| 세션 스토어(`src/editor/state/`)                                                                                 | `react` · `react-dom` · `@/host/…`                                                                                   |
| 순수 로직(`src/lib/`)                                                                                            | `@/editor` · `@/viewer` · `@/host` · `@/canvas` · `@/scene` 와 그 아래                                               |
| 진입점 파일(`src/index.ts` · `core.ts` · `editor.ts` · `viewer.ts` · `testing.ts`) 밖의 모듈(시험 · 스토리 제외) | 진입점 모듈(`@/core` · `@/editor` · `@/viewer` · `@/index` · `@/testing`)                                            |
| 시험 도구 진입점(`src/testing.ts`)에서 닿는 모듈                                                                 | 시험 틀(`vitest` · `@testing-library/*` · `storybook`)과 `three`. `react` 만 가져온다                                |
| 제품 진입점(`src/index.ts` · `core.ts` · `editor.ts` · `viewer.ts`)에서 닿는 모듈                                | 가짜 host(`src/host/fake-host.ts`) · 캔버스 대역(`src/canvas/canvas-double.tsx`)                                     |

아직 규칙을 어기는 파일을 이름으로 두는 예외 목록(`scripts/boundary-exceptions.mjs` 의 `BOUNDARY_EXCEPTIONS`)은 비어
있다. 시험 · 스토리는 층 규칙 밖이다(host 로 그려 보거나 진입점으로 조립해 본다).

## 부수 효과

루트 `package.json` 의 `"sideEffects": ["**/*.css"]` 는 라이브러리 소비자를 위한 값이다. 데모 파일까지
부수 효과가 없다고 읽히면 데모 빌드가 비어 버리므로 `demo/package.json` 이 `"sideEffects": true` 로 덮는다.

## 헤더

`public/_headers` 가 Cloudflare Pages 의 응답 헤더(CSP 등)다. `./dev` 는 이 파일을 쓰지 않으므로 E2E 는
`npm run preview`(`wrangler pages dev dist`)로 띄운 결과를 본다.
