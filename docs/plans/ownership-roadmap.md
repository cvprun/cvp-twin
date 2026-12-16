# 소유 경계 정리 로드맵

> **상태: 구현 완료 (2026-12-16). push · 태그 · 게시 대기.** 받아 쓰는 앱이 tarball 로 올리기 플랜을 진행한다(§7).

받아 쓰는 앱(twin.cvp.run)이 `0.6.0` 으로 올린 뒤 화면 쪽 경계는 좁아졌다. 남은 결합은 "누구의 것인가" 가 어긋난
자리에 있다. 서버가 정하는 한도가 라이브러리에 적혀 있고, 카탈로그의 행에 host 의 열이 남아 있고, 형식의 호환을
받아 쓰는 쪽의 시험이 지키고, 빌더의 모습이 바뀐 것을 사람이 기억해야 하고, 인스턴스를 함께 써야 하는 `zod` 가
`dependencies` 에 있다. 이 저장소에서 다섯을 고치고 주석을 정리해 `0.7.0` 으로 낸다. 다 짠 화면의 동작과 그림,
한도를 주지 않는 host 의 문구는 바꾸지 않는다.

## 1. 요구 사항 (사용자 결정, 2026-12-16)

요청 원문: "cvp-twin 라이브러리와 통합되었는데, 응집도과 결합도 등을 생각하여 더욱 좋은 추천안이 있다면 알려줘." →
추천 여섯을 보고한 뒤 "추천안 대로 플렌 파일 작성해줘."

| 항목 | 결정                                                                                                     |
| ---- | -------------------------------------------------------------------------------------------------------- |
| 범위 | 추천 여섯을 모두 한다(아래 표의 S1 ~ S6)                                                                 |
| 버전 | `0.7.0` 하나로 낸다. S1 · S2 · S5 가 호환이 어긋나는 변경이고 S3 · S4 는 더하는 변경이다                 |
| 플랜 | 두 저장소에 하나씩 둔다. 이 파일은 라이브러리의 것이고, 받아 쓰는 앱은 자기 저장소에 올리기 플랜을 둔다  |
| 순서 | 이 저장소를 먼저 끝낸다. 받아 쓰는 쪽은 게시 전에 로컬 tarball 로 맞춰 보고, 게시 뒤에 버전을 올린다(§7) |
| 진행 | 이 파일을 쓴 뒤 구현하지 않고 기다린다. 사용자가 지시하면 Phase 0 부터 시작한다                          |

| #   | 추천안                                     | 이 저장소에서 하는 일                                                                            |
| --- | ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| S1  | 서버의 정책을 host 가 준다                 | 올리기 한도를 포트의 선택 항목 `limits` 로 받는다. `core` 에서 한도 상수 둘을 뺀다               |
| S2  | 행의 소유를 끝까지 가른다                  | `TwinAsset` 에서 화면이 읽지 않는 열 넷을 뺀다                                                   |
| S3  | 형식의 호환과 시험 도구를 이 저장소가 든다 | 진입점 `@cvprun/twin/testing`(가짜 host · 캔버스 대역)을 내고, 받아 쓰는 앱의 계약 시험을 받는다 |
| S4  | 빌더의 모습이 바뀐 것을 자료로 낸다        | 내장 에셋마다 모습의 표지(`look`)를 생성 파일에 싣고 `builtinAssetLook(slug)` 로 낸다            |
| S5  | `zod` 를 피어 의존으로                     | `dependencies` 에서 `peerDependencies` 로 옮긴다                                                 |
| S6  | 작은 것                                    | 주석이 가리키는 다른 저장소의 파일 · 결정 번호를 지운다                                          |

## 2. 배경 (현황 조사)

### 2.1 기준

| 항목      | 값                                                                                 |
| --------- | ---------------------------------------------------------------------------------- |
| 기준 커밋 | `58b479e`(`0.6.0`)                                                                 |
| 진입점    | `@cvprun/twin` · `/core` · `/editor` · `/viewer`                                   |
| 시험      | 206 파일 · 2,869건, E2E 20건(Phase 0 에서 다시 쟀다. 앞 플랜 Phase 7 의 값과 같다) |
| 묶음 무게 | 아래 표(`./node scripts/entry-weight.mjs`)                                         |
| 작업 트리 | 깨끗하다                                                                           |

| 경우                            | 바이트  | 한도   |
| ------------------------------- | ------- | ------ |
| core: 스키마 여섯과 상수        | 3,041   | 16,000 |
| core: 상수만                    | 56      |        |
| core: 문서 · 기록 · 값 함수     | 3,581   | 16,000 |
| core: defaultTwinNodes          | 13,368  | 21,000 |
| core: builtinTwinAssets         | 60,267  | 80,000 |
| 루트: twinI18n 만               | 40,404  | 64,000 |
| 루트: createThumbnailSession 만 | 350,468 |        |
| viewer: TWIN_VR_DEFAULTS 만     | 81      | 4,000  |
| viewer: TwinViewer              | 470,849 |        |
| editor: TwinSceneEditor         | 528,730 |        |

### 2.2 서버의 정책이 라이브러리에 적혀 있다 (S1)

- `src/lib/twin/model-import.ts` 의 `MODEL_LIMITS.maxBytes`(200 MiB)는 올리기 전 검사(`inspectGlb`)가 쓰는 수다. 주석이
  받아 쓰는 앱의 표를 가리킨다("DB CHECK 와 같은 값이다"). 진입점으로 내지 않으므로 host 가 읽을 수도, 바꿀 수도 없다
- `src/types/twin.ts` 의 `TWIN_SCREEN_IMAGE_MAX_BYTES`(10 MiB) · `TWIN_SCREEN_IMAGE_MAX_SIDE`(16384)는 `core` 가 낸다.
  `inspectScreenImage`(`src/lib/twin/screen-image-file.ts`)가 이 둘로 거르고, 받아 쓰는 앱의 서버가 같은 상수를 자기
  한도로 쓴다
- 거절 문구에 수가 글자로 적혀 있다(`src/i18n/locales/{ko,en}.json`): `model.reject.tooLarge`("200 MiB 를 넘습니다") ·
  `screenImage.limits`("PNG · JPEG · WebP, 10 MiB 까지") · `screenImage.rejected.tooLarge` · `screenImage.rejected.tooWide`
- 그래서 서버가 한도를 낮추면 대화상자는 통과시키고 다 올린 뒤에 서버가 거절한다. 한도를 올리면 대화상자가 막는다.
  어느 쪽이든 라이브러리를 새로 내야 맞는다
- 검사를 부르는 곳은 L2 훅 둘이다: `src/editor/hooks/useModelImport.ts`(`inspectGlb`) ·
  `src/editor/hooks/useScreenImageLibrary.ts`(`inspectScreenImage`). 문구는 `ModelImportDialog.tsx` 와
  `ScreenImageLibrary.tsx`, 그리고 `useScreenImageLibrary` 가 그린다. 데모(`demo/intake/ingest.ts`)도 두 검사를 부른다
- 삼각형 수의 한도(`warnTriangles` · `maxTriangles`)는 브라우저가 그릴 수 있는가의 문제라 서버의 정책이 아니다

### 2.3 `TwinAsset` 만 좁혀지지 않았다 (S2)

- `0.5.0` 이 행 타입 일곱(`TwinScene` · `TwinSceneDetail` · `TwinDocumentSaved` · `TwinScenario` · `TwinRecording` ·
  `TwinModel` · `TwinScreenImage`)을 화면이 읽는 열로 좁혔다(`src/types/twin.test.ts` 가 열의 집합을 고정한다).
  `TwinAsset` 은 그대로 15열이다
- 화면이 읽지 않는 열이 넷이다. `git grep` 으로 `src` · `demo` 의 시험 · 스토리 · 가짜 host 밖을 보면 `source_url` ·
  `has_model` · `thumbnail_version` · `updated_at` 을 읽는 곳이 0건이다. 쓰는 곳은 내장 카탈로그뿐이다
  (`src/lib/twin/parametric/catalog.ts` 의 `builtinAssetOf`, `seed.ts`)
- 그 넷을 채우려고 라이브러리가 값을 지어낸다: `BUILTIN_UPDATED_AT = '1970-01-01T00:00:00.000Z'` · `has_model: false` ·
  `thumbnail_version: null` · `BUILTIN_SOURCE_URL`
- `thumbnail_version` 을 읽는 것은 host 다. 포트의 `assetThumbnailUrl(asset)` 이 받은 행에서 그 열을 읽어 주소를
  만든다. `AssetBrowser.tsx` 는 `useAssets` 가 준 객체를 그대로 `thumbnailUrl(asset)` 에 넘긴다

### 2.4 시험 도구를 내지 않고, 형식의 호환을 받아 쓰는 쪽이 지킨다 (S3)

- 가짜 host(`src/host/fake-host.ts` 의 `createFakeHost` · `fakeScene`)는 포트대로 동작하는 메모리 host 다. 진입점으로
  내지 않는다(`docs/guides/api.md` 가 그렇게 적는다). `src/host/testing.tsx`(`renderWithHost`)와 `src/host/story.tsx`
  (`withHost`)는 시험 틀 · Storybook 을 가져온다
- 캔버스 대역이 시험 파일 다섯에 지역으로 있다(`src/editor/TwinSceneEditor.test.tsx` · `src/editor/composition.test.tsx` ·
  `src/editor/components/TwinSceneEditorBody.test.tsx` · `src/viewer/composition.test.tsx` ·
  `src/viewer/components/TwinViewerBody.test.tsx`). 받아 쓰는 앱도 자기 대역을 손으로 만들어 쓴다. 그 대역은 props 를
  `Record<string, unknown>` 으로 받아 `TwinCanvasProps` 가 바뀌어도 컴파일이 알리지 못한다
- 받아 쓰는 앱은 엔진의 사본을 이 패키지로 바꿀 때 순수 계산의 골든 시험을 썼다. 스키마의 판정표(419줄) · 빌더
  113종의 정의(스냅숏 약 120 KB) · 새 씬의 첫 노드가 그 안에 있다. 형식과 빌더는 이 저장소의 것인데 호환은 앱의
  CI 가 지킨다. 그래서 어긋난 것을 게시한 뒤에야 안다
- 이 저장소에는 스냅숏 시험이 없다. `src/schemas/twin.test.ts` 는 9건이다

### 2.5 빌더의 모습이 바뀐 것을 자료로 알 수 없다 (S4)

- 내장 카탈로그는 생성 파일(`src/lib/twin/parametric/catalog-rows.ts`)에서 만든 정적 행이다. 행에는 이름 · 분류 ·
  매개변수 · 발자국이 있고 모습(지오메트리)을 나타내는 값이 없다
- 썸네일을 구워 두는 host 는 버전을 올릴 때 어느 그림이 낡았는지 알 수 없다. 받아 쓰는 앱은 빌더의 정점 수를
  스냅숏으로 적어 두고 올릴 때마다 다시 만들어 차이를 읽은 뒤, 배포하고 손으로 다시 굽는다
- 그림을 정하는 것은 셋이다: 빌더가 만든 메시, 재질의 값(`parametric/materials.ts`), 썸네일 렌더러의 설정
  (`src/lib/twin/asset-thumbnail.ts` 의 화각 · 여백 · 조명 · 톤 매핑 · 크기 · 품질). 렌더러의 수는 파일 곳곳에 글자로
  적혀 있다

### 2.6 `zod` 가 `dependencies` 다 (S5)

- `core` 는 스키마 객체(`twinDocumentSchema` · `twinChannelKeySchema` 등)를 공개 API 로 낸다. 받아 쓰는 앱은 그것을
  자기 요청 스키마에 끼운다(`z.record(twinChannelKeySchema, …)`). 두 쪽의 `zod` 가 다른 사본이면 이 조합이 어긋난다
- 지금은 `dependencies` 의 `"zod": "^4.6.7"` 이라 host 의 범위와 겹치지 않으면 npm 이 사본을 하나 더 설치한다. 받아
  쓰는 앱은 설치한 뒤 잠금 파일을 읽는 시험으로 잡는다
- `peerDependencies` 는 `i18next` · `react` · `react-dom` · `react-i18next` 넷이다. 모두 인스턴스를 함께 써야 하는
  패키지다

### 2.7 주석이 다른 저장소를 가리킨다 (S6)

- `src/types/twin.ts`: 머리 주석이 받아 쓰는 앱의 마이그레이션 파일 · 스키마 파일 · 표를 견주는 시험 파일의 경로를 적는다.
  "표의 CHECK 와 같다" 가 넷, 앱의 플랜 결정 번호(`(D10)`)와 앱의 REST 경로(`DELETE …/screen-images/:id`)가 하나씩 있다
- `src/lib/twin/model-import.ts`("DB CHECK …") · `src/lib/twin/values.ts`(`(D10)`) · `src/schemas/twin.ts`
  (`PUT …/scenes/:id/bindings`) · `src/canvas/TwinCanvas.tsx`(옮겨 온 두 앱의 이름을 들어 차이를 적는다)
- 출처와 옮기며 바꾼 것은 `docs/guides/origin.md` 가 적는 자리다

### 2.8 재사용하는 것과 바꾸는 것

| 그대로 쓴다                                                                     | 바꾼다                                                       |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| host 포트의 훅 꼴 · 선택 묶음 다섯 · 메서드 꼴(인자를 양방향으로 맞춰 본다)     | 포트에 선택 항목 `limits` 를 더한다                          |
| 가짜 host(`fake-host.ts`)의 동작                                                | 진입점 `testing` 으로 낸다                                   |
| 카탈로그 생성 방식(`UPDATE_TWIN_CATALOG=1` 로 `catalog.test.ts` 가 다시 쓴다)   | 생성 파일의 행에 `look` 을 더한다                            |
| `package.json` 의 `exports` 에서 진입점을 읽는 빌드(`scripts/package-info.mjs`) | `exports` 에 `./testing` 을 더한다. 스크립트는 고치지 않는다 |
| 행의 열을 컴파일 시점에 고정하는 시험(`src/types/twin.test.ts`)                 | 여덟 번째로 `TwinAsset` 을 더한다                            |

### 2.9 함정

1. **문구를 덮어쓴 host.** 문구 넷에 보간(`{{size}}` · `{{side}}`)이 생긴다. `cvpTwin` 의 문구를 자기 번역으로 덮어쓴
   host 는 옛 숫자가 글자로 남는다. `Upgrade notes` 에 키 넷을 적는다
2. **타입 빌드의 제외 규칙.** `tsconfig.lib.json` 은 `src/**/testing.tsx` · `src/**/*.testing.ts` · `src/test` 를 타입
   빌드에서 뺀다. 새 진입점은 `src/testing.ts`(확장자 `.ts`)라 걸리지 않는다. `src/host/testing.tsx` 는 내부용으로 남는다
3. **넓은 행을 돌려받는 약속(D5).** 포트가 메서드 꼴이라 host 는 `assetThumbnailUrl(asset: 자기_넓은_행)` 으로 구현할
   수 있다. 타입은 라이브러리가 host 가 준 객체가 아닌 것을 넘기는 것을 잡지 못한다. 시험으로 고정한다
4. **`look` 의 결정성.** 부동소수의 끝자리가 달라지면 표지가 달라진다. 정점을 0.1 mm 로 반올림한 정수로 센다. Node 는
   저장소의 `./node` 를 쓴다
5. **피어 의존을 잃는 자리.** `zod` 를 `dependencies` 에서 빼면 데모 · 시험 · Storybook · 꾸러미 스모크가 찾지 못할 수
   있다. `devDependencies` 에 같은 범위로 둔다
6. **공개 저장소.** 받아 온 계약 시험의 주석에 앱 저장소의 경로가 남지 않게 한다
7. **`core` 의 무게.** `look` 113개가 `core: builtinTwinAssets` 에 약 4 kB 를 더한다. 한도(80,000 B) 안인지 잰다
8. **E2E.** 이 컴퓨터에서는 병렬이면 WebGL 초기화가 늦어 시간 초과가 난다. 앞 플랜처럼 워커 하나로 잰다

## 3. 결정 사항

| #   | 결정                                                                                                                                       | 까닭                                                                                                                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| D1  | 한도는 포트의 선택 항목 `limits` 하나로 받는다. 선택 묶음(`models` · `screenImages`)에 나눠 넣지 않는다                                    | 선택 묶음은 기능의 있고 없음이다. 한도는 값 셋이고 host 의 한 파일(서버의 한도)에서 온다                                      |
| D2  | 한도의 기본값은 `0.6.0` 에 적혀 있던 수다(200 MiB · 10 MiB · 16384)                                                                        | 한도를 주지 않는 host(데모 · 가짜 host)의 판정과 문구가 그대로다                                                              |
| D3  | `TWIN_SCREEN_IMAGE_MAX_BYTES` · `TWIN_SCREEN_IMAGE_MAX_SIDE` 를 `core` 에서 뺀다. `TWIN_SCREEN_IMAGE_TYPES` 는 둔다                        | 앞의 둘은 서버가 정한다. 형식의 목록은 화면이 그릴 수 있는 것이라 라이브러리의 것이다                                         |
| D4  | 삼각형 수의 한도는 라이브러리에 둔다(`MODEL_LIMITS` 에서 `maxBytes` 만 뺀다)                                                               | 브라우저가 그릴 수 있는가의 판정이다. 서버는 삼각형을 세지 않는다                                                             |
| D5  | `TwinAsset` 에서 넷을 뺀다. `assetThumbnailUrl(asset)` 의 인자는 그대로 두고, host 가 준 객체를 그대로 넘긴다는 것을 약속으로 적는다       | slug 로 바꾸면 host 가 자기 목록을 다시 찾아야 한다. 메서드 꼴이라 host 는 넓은 행 타입으로 받는다(함정 3)                    |
| D6  | 시험 도구는 진입점 `./testing` 으로만 낸다. 루트(`@cvprun/twin`)가 다시 내지 않는다                                                        | 루트를 가져온 앱의 묶음에 가짜 host 가 닿지 않는다                                                                            |
| D7  | 시험 도구는 시험 틀(vitest · `@testing-library/*` · Storybook)을 가져오지 않는다. `renderWithHost` · `withHost` 는 내지 않는다             | `dependencies` · `peerDependencies` 에 없는 패키지를 가져오면 `pack:check` 가 막는다. 받아 쓰는 쪽의 시험 틀을 정하지 않는다  |
| D8  | 캔버스 대역은 스파이를 품지 않는다. 받은 props 를 보여 주고, `ref` 로 내는 통로는 시험이 준다                                              | D7. 받아 쓰는 쪽이 자기 틀의 스파이(`vi.fn` 등)를 넣는다                                                                      |
| D9  | 받아 온 계약 시험은 `src/test/contract/` 에 둔다. 그 스냅숏을 고치는 것은 형식이나 빌더의 정의를 일부러 바꿀 때뿐이다                      | `src/test` 는 타입 빌드에서 빠진다. 스냅숏이 저장된 형식의 약속이므로 고친 줄을 `CHANGELOG.md` 에 적는다                      |
| D10 | `look` 은 생성 파일에 적어 둔 글자다. 실행 때 계산하지 않는다                                                                              | `0.6.0` 의 약속(내장 카탈로그는 빌더를 실행하지 않는다)을 지킨다. 서버가 그대로 읽는다                                        |
| D11 | `look` 의 재료는 기본 매개변수의 메시 · 그 메시가 쓰는 재질의 값 · 썸네일 설정(`THUMBNAIL_STYLE`)이다. 손으로 올리는 판 번호를 두지 않는다 | 구운 그림을 바꾸는 것 전부다. 판 번호는 올리는 것을 잊는다                                                                    |
| D12 | `look` 을 `TwinAsset` 에 넣지 않고 `builtinAssetLook(slug)` 로 낸다                                                                        | 화면이 읽지 않는 값이다(S2 의 규칙). 썸네일을 굽는 host 만 읽는다                                                             |
| D13 | `zod` 만 피어로 옮긴다. `three` · `zustand` · `zundo` · `@radix-ui/*` 는 `dependencies` 에 둔다                                            | `zod` 는 스키마 객체를 공개 API 로 내고 host 가 자기 스키마에 끼운다. 나머지는 공개 API 가 그 패키지의 객체를 주고받지 않는다 |
| D14 | 피어의 범위는 지금의 범위 그대로 `^4.6.7` 이다                                                                                             | 이 범위로 시험했다. 지금 한 벌로 설치되는 host 는 그대로 설치된다                                                             |
| D15 | 코드 주석은 지금의 계약만 적는다. 다른 저장소의 파일 · 결정 번호는 지우고, 출처는 `docs/guides/origin.md` 에 둔다                          | 공개 저장소의 독자가 따라갈 수 없는 참조다                                                                                    |
| D16 | 다 짠 화면(`TwinViewer` · `TwinSceneEditor`)과 화면 훅 · 본문의 prop 은 바꾸지 않는다. 더하는 것은 선택 prop 뿐이다                        | 받아 쓰는 쪽의 페이지가 그대로 컴파일된다                                                                                     |

## 4. 설계

### 4.1 올리기 한도 (S1)

`src/lib/twin/limits.ts`(새 파일. React · three · DOM 을 쓰지 않는다)

```ts
/** 올리기 전 검사가 쓰는 한도. host 가 자기 서버의 값을 준다(`TwinHost.limits`). */
export interface TwinLimits {
  /** 모델(GLB) 한 장의 바이트 상한. */
  modelMaxBytes: number;
  /** 화면 그림 한 장의 바이트 상한. */
  screenImageMaxBytes: number;
  /** 화면 그림의 가로 · 세로 상한(px). */
  screenImageMaxSide: number;
}

/** host 가 한도를 주지 않았을 때의 값. */
export const TWIN_DEFAULT_LIMITS: TwinLimits = {
  modelMaxBytes: 200 * 1024 * 1024,
  screenImageMaxBytes: 10 * 1024 * 1024,
  screenImageMaxSide: 16384,
};

/** 빠진 항목과 쓸 수 없는 값(유한한 양수가 아닌 것)을 기본값으로 채운다. */
export function resolveTwinLimits(limits?: Partial<TwinLimits>): TwinLimits;

/** 바이트 상한을 문구에 넣을 글자로 바꾼다. 1 MiB 이상은 MiB, 그 아래는 KiB 이고 소수는 한 자리까지다. */
export function byteLimitText(bytes: number): string;
```

- `src/host/host.ts`: `TwinHost` 에 `limits?: Partial<TwinLimits>` 를 더한다. 주석에 "서버가 정한 올리기 한도. 주면 올리기
  전 검사가 그 값으로 거르고 거절 문구가 그 값을 적는다. 빼거나 일부만 주면 나머지는 기본값이다" 를 적는다. 루트가
  `TwinHostLimits = Partial<TwinLimits>` 를 타입으로 낸다
- `src/host/hooks.ts`: `useHostLimits(): TwinLimits`. host 객체가 같으면 같은 객체를 돌려준다(`useMemo`)
- `inspectGlb(file, limits?: Pick<Partial<TwinLimits>, 'modelMaxBytes'>)` ·
  `inspectScreenImage(file, limits?: Pick<Partial<TwinLimits>, 'screenImageMaxBytes' | 'screenImageMaxSide'>)`. 둘째
  인자가 없으면 기본값이다(데모의 `ingest.ts` 는 고치지 않는다)
- L2: `useModelImport` · `useScreenImageLibrary` 가 `useHostLimits()` 를 읽어 검사에 넘긴다. 두 훅의 결과에 `maxBytes` 를
  더한다. `useScreenImageLibrary` 가 만드는 거절 문구는 그 값으로 보간한다
- L1: `ModelImportDialog` · `ScreenImageLibrary` 에 선택 prop `maxBytes?: number` 를 더한다. 없으면 기본값이다. 조각은
  host 를 읽지 않는다
- 문구(ko · en): `model.reject.tooLarge` · `screenImage.limits` · `screenImage.rejected.tooLarge` 는 `{{size}}` 를,
  `screenImage.rejected.tooWide` 는 `{{side}}` 를 받는다. 기본값으로 그리면 `0.6.0` 과 같은 글자다
- 뺀다: `core` 의 `TWIN_SCREEN_IMAGE_MAX_BYTES` · `TWIN_SCREEN_IMAGE_MAX_SIDE`, `MODEL_LIMITS.maxBytes`
- 낸다: `core` 에 `TWIN_DEFAULT_LIMITS` · `resolveTwinLimits` · `byteLimitText` · 타입 `TwinLimits`, 루트에 타입
  `TwinHostLimits`
- 가짜 host 는 `overrides` 로 `limits` 를 받는다(포트의 멤버다). 데모 host 는 주지 않는다

시험

| 파일                                     | 보는 것                                                                                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/twin/limits.test.ts`(새 파일)   | 기본값 · 일부만 준 한도 · 쓸 수 없는 값(0 · 음수 · `NaN` · 무한대) · `byteLimitText` 의 표(200 MiB · 1.5 MiB · 512 KiB · 1 KiB) |
| `src/lib/twin/model-import.test.ts`      | 한도를 주면 그 크기에서 `tooLarge` 다. 주지 않으면 200 MiB 다. 삼각형 판정은 한도와 무관하다                                    |
| `src/lib/twin/screen-image-file.test.ts` | 한도를 주면 그 크기 · 그 변에서 `tooLarge` · `tooWide` 다. 주지 않으면 앞과 같다                                                |
| `src/host/hooks.test.tsx`                | `useHostLimits` 가 빠진 항목을 기본값으로 채우고 같은 host 에서 같은 객체를 준다                                                |
| `src/editor/hooks/` 의 두 훅 시험        | host 가 `limits` 를 주면 검사가 그 값으로 거르고 문구에 그 값이 적힌다                                                          |
| `src/i18n` 의 시험                       | 키 넷이 두 언어 모두 보간 토큰을 가진다                                                                                         |

### 4.2 `TwinAsset` 좁히기 (S2)

- `src/types/twin.ts`: `TwinAsset` 에서 `source_url` · `has_model` · `thumbnail_version` · `updated_at` 을 뺀다. 남는 열은
  11개다(`slug` · `name` · `category` · `tags` · `author` · `license` · `is_parametric` · `builder_id` · `params_schema` ·
  `bbox` · `anim_slots`)
- `src/types/twin.test.ts`: 여덟 번째로 `TwinAsset` 의 열을 고정한다. "host 는 더 넓은 행을 넘겨도 된다" 에 에셋을 더한다
- `src/lib/twin/parametric/catalog.ts` · `seed.ts`: 넷을 채우지 않는다. `BUILTIN_SOURCE_URL` · `BUILTIN_UPDATED_AT` 을
  지운다. `catalog.test.ts` 의 그 단언을 지운다
- `src/host/host.ts` 의 `assetThumbnailUrl` 주석: "인자는 `useAssets` 가 준 객체 그대로다. host 가 더 넓은 행을 주었으면
  그 열(썸네일의 갱신 표지 등)을 읽어도 된다"
- 가짜 host · 데모 host · 스토리의 에셋 준비물에서 넷을 지운다(객체 리터럴의 넘치는 속성은 컴파일이 알린다)
- GLB 가 있는가는 지금처럼 `assetModelUrl(slug)` 이 주소를 주는가로 정한다(`has_model` 을 읽는 코드는 없었다)

시험

| 파일                                           | 보는 것                                                                                                     |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `src/types/twin.test.ts`                       | 여덟 타입의 열(컴파일 시점)                                                                                 |
| `src/editor/hooks/useTwinAssetCatalog` 의 시험 | host 가 넓은 행(`thumbnail_version` 을 가진 객체)을 주면 `assetThumbnailUrl` 이 그 객체를 받는다(같은 참조) |
| `src/editor/components/AssetBrowser` 의 시험   | `thumbnailUrl` 이 목록의 객체를 그대로 받는다                                                               |

### 4.3 시험 도구의 진입점 (S3)

`package.json` 의 `exports` 에 `"./testing"` 을 더한다(`types` · `import`). 진입점 파일은 `src/testing.ts` 다.

```ts
// src/testing.ts
export {
  createFakeHost,
  fakeScene,
  type FakeTwinHost,
  type FakeTwinHostSeed,
  type FakeTwinHostState,
} from '@/host/fake-host';
export {
  createTwinCanvasDouble,
  type TwinCanvasDouble,
  type TwinCanvasDoubleOptions,
} from '@/canvas/canvas-double';
```

```ts
// src/canvas/canvas-double.tsx (새 파일, L1. 시험 틀을 가져오지 않는다)
export interface TwinCanvasDoubleOptions {
  /** `ref` 로 내는 통로. 주지 않은 항목은 `view: null` · `capture: () => null` · `immersive: null` 이다. */
  handle?: Partial<TwinCanvasHandle>;
  /** 그리는 상자의 `data-testid`. 기본은 `twin-canvas-double` 이다. */
  testId?: string;
}

export interface TwinCanvasDouble {
  /** 본문의 `Canvas` prop 이나 캔버스 모듈의 자리에 넣는다. 빈 상자 하나를 그린다. */
  Canvas: TwinCanvasComponent;
  /** 붙어 있는 캔버스가 마지막으로 받은 props. 붙지 않았으면 null 이다. */
  readonly props: TwinCanvasProps | null;
}

export function createTwinCanvasDouble(
  options?: TwinCanvasDoubleOptions
): TwinCanvasDouble;
```

- 대역은 받은 props 를 `useLayoutEffect` 에서 적고, 떨어질 때 `null` 로 되돌린다. `ref` 에는 `handle` 을 낸다
  (`useImperativeHandle`). WebGL 을 만들지 않는다
- 시험 파일 다섯의 지역 대역을 `createTwinCanvasDouble` 로 바꾼다. 받은 props 는 `double.props` 로 읽는다
- `src/boundary.test.ts`: `ENTRY_FILES` 에 `src/testing.ts` 를, `ENTRY_SPECIFIERS` 에 `@/testing` 을 더한다. 새 규칙
  둘을 더한다: `src/testing.ts` 에서 닿는 모듈은 `vitest` · `@testing-library/*` · `storybook` 을 가져오지 않는다.
  `src/index.ts` 에서 닿는 모듈에 `host/fake-host` · `canvas/canvas-double` 이 없다
- `scripts/package-info.mjs` · `vite.lib.config.ts` · `scripts/pack-check.mjs` 는 `exports` 를 읽으므로 고치지 않는다.
  `pack:check` 의 진입점별 스모크가 `testing` 을 함께 본다
- `docs/guides/api.md` 의 "진입점" 표에 줄을 더하고 "시험 도구(`@cvprun/twin/testing`)" 절을 쓴다.
  `docs/guides/host-port.md` 의 "가짜 host" 를 맞춘다

시험

| 파일                                         | 보는 것                                                                                                                                         |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/canvas/canvas-double.test.tsx`(새 파일) | 붙으면 props 가 보이고 떨어지면 `null` 이다 · 다시 그리면 마지막 props 다 · `ref` 가 준 통로를 낸다 · 통로를 주지 않으면 기본 통로다 · `testId` |
| `src/boundary.test.ts`                       | 위의 두 규칙. 어기는 가져오기를 잡는지도 본다                                                                                                   |
| 시험 파일 다섯                               | 고친 뒤에도 건수가 같다                                                                                                                         |

### 4.4 계약 시험 받기 (S3)

받아 쓰는 앱의 골든 시험 가운데 형식과 빌더의 정의를 보는 셋을 `src/test/contract/` 로 받는다. 앱은 `0.7.0` 으로 올린 뒤
자기 쪽의 셋을 지운다.

| 받는 파일          | 보는 것                                                                                              | 스냅숏    |
| ------------------ | ---------------------------------------------------------------------------------------------------- | --------- |
| `schemas.test.ts`  | 스키마 열하나의 판정표(통과한 값 · 거절한 경로와 코드), 저장된 문서 · 바인딩 · 각본이 통과한다       | 약 23 KB  |
| `catalog.test.ts`  | 빌더 113종의 순서 · 이름 키 · 분류 · 태그 · 매개변수 · 채널 · 기본값, 매개변수 보정과 옛 이름의 이관 | 약 120 KB |
| `defaults.test.ts` | 새 씬의 첫 노드와 그 문서의 글자                                                                     | 약 2 KB   |

- 준비물(`fixtures/bindings.ts` · `fixtures/documents.ts` · `fixtures/scenarios.ts`)과 도우미(`stable.ts`)를 함께 받는다
- 시험은 `@/core` 에서 가져온다(시험은 진입점 규칙의 예외다). 단언과 스냅숏은 받은 글자 그대로다. 머리 주석만 이
  저장소의 말로 다시 쓴다(함정 6)
- 받은 그대로 통과해야 한다. 통과하지 않으면 `0.6.0` 뒤에 형식이나 빌더가 바뀐 것이므로 멈추고 원인을 찾는다
- 규칙(D9)을 `CLAUDE.md` 의 "시험" 과 `docs/guides/document-format.md` 에 적는다: 이 폴더의 스냅숏은 저장된 형식의
  약속이다. 형식이나 빌더의 정의를 일부러 바꿀 때만 `./test run src/test/contract -u` 로 고치고, 바뀐 줄을
  `CHANGELOG.md` 에 적는다
- 빌더의 모습(정점 수 · 발자국)의 스냅숏은 받지 않는다. `look`(§4.5)이 대신한다. 메시의 꼴(유한한 값 · 재질 구간)은
  `src/lib/twin/parametric/registry.test.ts` 가 이미 본다

### 4.5 모습의 표지 (S4)

```ts
// src/lib/twin/parametric/catalog-rows.ts (생성 파일)
export type BuiltinCatalogRow = Pick<
  TwinAsset,
  'slug' | 'name' | 'category' | 'tags' | 'params_schema' | 'bbox' | 'anim_slots'
> & {
  /** 구운 그림의 표지. 빌더 · 재질 · 썸네일 설정이 바뀌어 그림이 달라지면 바뀐다. */
  look: string;
};

// src/lib/twin/parametric/catalog.ts
/** 내장 에셋의 모습 표지. 내장 에셋이 아니면 null 이다. 빌더를 실행하지 않는다. */
export function builtinAssetLook(slug: string): string | null;
```

- `src/lib/twin/thumbnail-style.ts`(새 파일, 순수): `THUMBNAIL_STYLE` 에 그림을 정하는 수를 모은다. 크기(256) · 형식 ·
  품질(0.85) · 화각(35) · 여백(0.08) · 톤 매핑과 노출 · 조명 셋(색 · 세기 · 위치) · 배경(투명). `asset-thumbnail.ts` 는 이
  객체에서 읽고 수를 글자로 적지 않는다. `THUMBNAIL_SIZE` · `THUMBNAIL_QUALITY` · `THUMBNAIL_MIME` 은 이 객체의 값을
  다시 낸다
- `src/lib/twin/parametric/look.testing.ts`(새 파일. 타입 빌드에서 빠진다): `lookOf(builder): string`. 재료를 키를 정렬한
  JSON 으로 적어 SHA-256 을 내고 앞 16자를 쓴다(`node:crypto`). 재료는 아래 셋이다
  - 기본 매개변수로 지은 메시: `positions` 는 `Math.round(v * 1e4)`, `normals` 는 `Math.round(v * 1e3)` 의 정수 배열,
    `groups` · `screens` · `environment` 는 그대로
  - 그 메시의 `groups` 가 쓰는 재질 키마다 `materials.ts` 가 가진 값
  - `THUMBNAIL_STYLE`
- `catalog.test.ts`: 생성(`UPDATE_TWIN_CATALOG=1`)이 `look` 을 함께 적는다. "빌더 레지스트리로 만든 행과 같다" 가
  `look` 까지 견준다. 빌더 · 재질 · 썸네일 설정을 고치면 이 시험이 실패하고, 다시 쓴 생성 파일의 diff 에 어느 에셋의
  표지가 바뀌었는지 남는다
- `builtinTwinAssets()` 가 돌려주는 행(`TwinAsset`)에는 `look` 을 싣지 않는다(D12). `core` 가 `builtinAssetLook` 을 낸다
- `docs/guides/host-port.md` 의 "카탈로그 썸네일" 에 쓰는 법을 적는다: 구울 때 `builtinAssetLook(slug)` 을 그림과 함께
  적어 두고, 나중에 지금의 값과 다르면 다시 굽는다. `null`(host 가 더한 GLB 에셋)은 host 가 자기 표지를 쓴다
- 버전을 낼 때 `git diff <앞 태그> -- src/lib/twin/parametric/catalog-rows.ts` 에서 바뀐 `look` 의 수를 세어
  `CHANGELOG.md` 의 `Upgrade notes` 에 적는다

시험

| 파일                                            | 보는 것                                                                                                                                           |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/twin/parametric/catalog.test.ts`       | 생성 파일의 `look` 이 지금 계산한 것과 같다 · 113개가 모두 16자다 · `builtinAssetLook` 이 내장 slug 에 값을, 모르는 slug 에 `null` 을 준다        |
| `src/lib/twin/parametric/look.test.ts`(새 파일) | 같은 빌더를 두 번 지어도 같다 · 정점 하나를 1 mm 옮기면 다르다 · 재질의 색을 바꾸면 다르다 · 썸네일 설정을 바꾸면 다르다 · 0.01 mm 의 차이는 같다 |
| `src/lib/twin/asset-thumbnail.test.ts`          | 카메라 계산이 `THUMBNAIL_STYLE` 의 화각 · 여백을 쓴다(앞의 단언이 그대로 통과한다)                                                                |
| `src/boundary.test.ts`                          | `src/core.ts` 에서 닿는 모듈에 `node:` 가 없다(앞의 규칙이 그대로 본다)                                                                           |

### 4.6 `zod` 를 피어 의존으로 (S5)

- `package.json`: `dependencies` 의 `zod` 를 지우고 `peerDependencies` 에 `"zod": "^4.6.7"`, `devDependencies` 에 같은
  범위를 넣는다. `./npm install` 로 잠금 파일을 맞춘다
- `scripts/package-info.mjs` 의 `externals` 는 두 목록을 합치므로 빌드는 그대로 `zod` 를 묶지 않는다. `pack:check` 의
  "가져오는 패키지가 `dependencies` · `peerDependencies` 에 있다" 도 그대로 통과한다
- 꾸러미 스모크(`.pack-smoke`)가 피어를 설치하는지 본다. 설치하지 않으면 스모크 프로젝트의 의존성에 `zod` 를 더한다
- 문서: `docs/guides/publishing.md` 의 "의존성", `docs/guides/api.md` · `docs/guides/host-port.md` 의 "host 가 갖출 것"
  (설치할 것에 `zod` 를 더한다), `README.md` · `README.ko.md` 의 설치 줄

### 4.7 주석 정리 (S6)

- §2.7 의 주석을 지금의 계약으로 다시 쓴다. 예: "표의 CHECK 와 같다" → "host 의 저장소가 같은 목록을 받아야 한다",
  "`DELETE …/screen-images/:id` 의 응답" → "화면 그림 지우기의 결과"
- 캔버스의 출처 주석(옮겨 온 두 앱의 차이)은 `docs/guides/origin.md` 의 "옮기며 바꾼 것" 에 이미 있는지 보고, 없으면
  옮긴 뒤 지운다
- 검증: `git grep -nE "migrations/|src/(worker|shared)/|표의 CHECK|DB CHECK|\(D[0-9]+\)" -- src ':!src/test/contract'` 가
  0건이다

### 4.8 문서와 변경 기록

- `docs/guides/host-port.md`: "꼴" · "필수 항목" 의 표(선택 항목 `limits`), "행의 꼴"(`TwinAsset` 11열), "카탈로그를 내는
  법"(host 의 열은 host 가 더한다), "카탈로그 썸네일"(`look`), "가짜 host"(`testing` 진입점), "host 가 갖출 것"(`zod`)
- `docs/guides/api.md`: "진입점"(`testing`), "파일 검사"(한도 인자), "공용"(`TwinHostLimits`), "host 가 갖출 것"
- `docs/guides/publishing.md`: "의존성"(`zod`), "묶음 무게"(다시 잰 값)
- `src/host/fake-host.ts` · `demo/host/` 를 포트에 맞춘다(`CLAUDE.md` 의 "경계")
- `CHANGELOG.md` 의 `0.7.0` 절(영어)
  - Breaking changes: `zod` 가 피어다 · `TwinAsset` 의 열 넷이 빠졌다 · `core` 의 한도 상수 둘이 빠졌다
  - Added: `TwinHost.limits` · `TWIN_DEFAULT_LIMITS` · `@cvprun/twin/testing` · `builtinAssetLook`
  - Upgrade notes: 자기 서버의 한도를 `limits` 로 준다 · 덮어쓴 문구 넷에 보간을 넣는다 · 에셋의 host 열을 자기 행
    타입에 둔다 · 구운 썸네일에 `look` 을 적는다 · `zod` 를 설치한다

## 5. 진행 방식 (모든 Phase 공통)

1. Phase 구현
2. `./run format` → `./check-all.sh` 통과(format · lint · build · pack · storybook · test · e2e). 시험 출력의 콘솔 블록은
   실패로 본다(`env -u AI_AGENT -u CLAUDECODE NO_COLOR=1 ./test run`)
3. 이 파일의 해당 Phase 체크리스트를 `[x]` 로 바꾸고, 구현 중 드러난 사실을 그 Phase 아래에 적는다
4. `/git-commit`(영어 Conventional Commits, 제목 50자 이내, 파일을 지목해 `git add`, push 하지 않는다)
5. 다음 Phase

- `node` · `npm` · `npx` 대신 `./node` · `./npm` · `./npx` 를 쓴다
- E2E 가 병렬에서 시간 초과로 실패하면 `./check-all.sh --skip e2e` 뒤 `./npx playwright test --workers=1` 로 잰다
- push · 태그 · 게시는 사용자가 한다(§7)
- 공개 저장소다. 받아 쓰는 앱의 경로 · 개인 이름 · 이메일을 적지 않는다

## 6. Phase

### Phase 0 — 플랜 등록과 기준

- [x] 이 파일을 쓰고 [CLAUDE.md](../../CLAUDE.md) 의 "진행 중인 플랜" 에 줄을 더한다
- [x] 기준을 잰다: `./test run` 의 파일 · 건수, E2E 건수, `./node scripts/entry-weight.mjs` 의 표. §2.1 에 적는다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

드러난 사실

- 점검 한 번(E2E 제외)은 약 1분 15초, E2E 는 워커 하나로 약 1분이다. E2E 는 Phase 마다 `./npx playwright test --workers=1`
  로 따로 잰다(§5)

### Phase 1 — `zod` 를 피어 의존으로 (S5)

- [x] `package.json` 의 세 목록을 고치고 잠금 파일을 맞춘다(§4.6)
- [x] `./run build:lib` 뒤 `dist-lib` 의 JS 가 `zod` 를 묶지 않고 가져오는지 본다(`grep -l "from 'zod'" dist-lib/schemas`)
- [x] `./run pack:check` 가 통과한다. 스모크가 `zod` 를 찾지 못하면 스모크 프로젝트의 의존성을 고친다
- [x] 문서 넷을 맞춘다(§4.6)
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

드러난 사실

- 꾸러미 스모크는 풀어 둔 꾸러미에서 위로 올라가 저장소의 `node_modules` 를 찾는다. `devDependencies` 의 `zod` 로 그대로
  통과해 스모크 프로젝트는 고치지 않았다
- 잠금 파일에서 `zod` 는 그대로 한 벌(`4.6.7`)이고 `dev` 표시만 붙었다

### Phase 2 — 올리기 한도를 host 가 준다 (S1)

- [x] `src/lib/twin/limits.ts` 와 그 시험을 쓴다(§4.1)
- [x] 두 검사가 한도를 인자로 받는다. `MODEL_LIMITS.maxBytes` 와 `core` 의 상수 둘을 지운다
- [x] 포트에 `limits` 를, `host/hooks.ts` 에 `useHostLimits` 를 더한다. L2 훅 둘이 읽어 넘긴다
- [x] L1 조각 둘에 선택 prop 을 더하고 문구 넷을 보간으로 바꾼다(ko · en)
- [x] `src/core.ts` · `src/index.ts` 의 내보내기를 맞춘다. `git grep -n "TWIN_SCREEN_IMAGE_MAX" -- src demo` 가 0건이다
- [x] §4.1 의 시험이 통과한다. 한도를 주지 않은 화면의 문구가 `0.6.0` 과 같은 글자인 것을 시험이 본다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

드러난 사실

- 화면 그림 조각의 prop 을 `limits`(`{maxBytes, maxSide}`)가 아니라 `maxBytes` 하나로 냈다. 조각이 그리는 것은 크기 안내
  한 줄뿐이라 변의 한도를 받을 까닭이 없고, 모델 대화상자의 prop 과 이름이 같아진다(§4.1 을 고쳤다)
- 기본 한도 객체는 얼려 둔다(`Readonly<TwinLimits>`). `resolveTwinLimits` 는 늘 새 객체를 돌려준다
- `useHostLimits` 는 진입점으로 내지 않았다. 직접 짠 화면은 두 훅이 돌려주는 `maxBytes` 를 쓴다
- 문구가 한도를 글자로 적던 때와 같은지는 `src/i18n/limit-messages.test.ts`(두 언어)와 조각의 `*.limits.test.tsx` 둘이
  실제 문구 묶음으로 본다. 앞의 조각 시험은 문구를 키로 바꿔 그리므로 보간을 보지 못한다
- 시험: 210 파일 · 2,907건(+4 파일 · +38건)

### Phase 3 — `TwinAsset` 을 좁힌다 (S2)

- [x] `TwinAsset` 에서 넷을 빼고 `src/types/twin.test.ts` 에 여덟 번째를 더한다(§4.2)
- [x] `catalog.ts` · `seed.ts` · 가짜 host · 데모 host · 스토리의 준비물을 맞춘다. `./run build` 의 타입 오류가 0 이다
- [x] `assetThumbnailUrl` 이 host 의 객체를 그대로 받는다는 시험 둘을 더한다
- [x] `git grep -nE "source_url|has_model|thumbnail_version|BUILTIN_UPDATED_AT" -- src demo` 에 시험의 "넓은 행" 준비물만
      남는다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

드러난 사실

- 데모 host · 스토리 · 가짜 host 에는 네 열을 적은 곳이 없었다(모두 `builtinTwinAssets()` 를 그대로 쓴다). 고친 준비물은
  시험 넷뿐이다
- `AssetBrowser` 의 시험은 썸네일 주소를 `thumbnail_version` 으로 정하던 대역을 그대로 두고, 그 열을 가진 넓은 행
  (`StoredAsset`)을 시험 안에 따로 적었다. 조각이 목록의 객체를 그대로 넘기는지를 같은 참조로 본다
- `BUILTIN_SOURCE_URL` · `BUILTIN_UPDATED_AT` 은 진입점으로 낸 적이 없어 공개 API 에서 빠지는 이름은 없다
- 시험: 210 파일 · 2,910건(+3건)

### Phase 4 — 모습의 표지 (S4)

- [x] `src/lib/twin/thumbnail-style.ts` 를 쓰고 `asset-thumbnail.ts` 가 거기서 읽게 한다. 그림이 그대로인지 E2E 의 썸네일
      건과 Storybook 으로 본다
- [x] `look.testing.ts` 와 `look.test.ts` 를 쓴다(§4.5)
- [x] `catalog.test.ts` 의 생성이 `look` 을 적게 하고 `UPDATE_TWIN_CATALOG=1` 로 생성 파일을 다시 쓴다. diff 가 행마다
      `look` 한 줄이 는 것뿐인지 본다
- [x] `builtinAssetLook` 을 쓰고 `core` 에서 낸다. `core: builtinTwinAssets` 의 무게가 한도 안이다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

드러난 사실

- 생성 파일의 diff 는 머리 주석 · 타입과 행마다 `look` 한 줄(113줄)뿐이다. 다시 써도 같은 파일이 나온다
- `core: builtinTwinAssets` 의 무게는 62,815 B 다(앞 60,267 B, 한도 80,000 B). `look.testing.ts` 는 빌드 결과에 없다
- 생성 실행(`UPDATE_TWIN_CATALOG=1`)이 다시 쓴 파일을 같은 실행에서 다시 읽어 견주던 것은 뜻이 없었다. 시험 실행기가
  이미 읽어 둔 모듈을 그대로 돌려줘, 앞에는 행이 그대로라 통과했을 뿐이다. 생성 실행은 쓴 글에 행마다 표지가 있는지만
  보고, 적어 둔 행을 보는 건들은 그 실행에서 건너뛴다(`describe.skipIf`). 견주기는 다음의 보통 실행이 한다
- 표지의 재료에 메시가 쓰지 않는 재질은 넣지 않았다. 재질 하나를 고치면 그 재질을 쓴 에셋의 표지만 바뀐다
  (`look.test.ts` 의 "쓰지 않는 재질의 색을 바꿔도 같다"). 기준점(`anchors`)은 그리지 않으므로 재료가 아니다
- 썸네일 설정에 방위 · 고도 · 가장 작은 반지름 · 색 공간 · 환경맵의 흐림도 모았다(§4.5 에 적지 않은 수다). 렌더러가
  읽는 수는 모두 `THUMBNAIL_STYLE` 에 있다
- 시험: 211 파일 · 2,925건(+1 파일 · +15건)

### Phase 5 — 시험 도구의 진입점 (S3)

- [x] `src/canvas/canvas-double.tsx` 와 그 시험을 쓴다(§4.3)
- [x] `src/testing.ts` 를 쓰고 `package.json` 의 `exports` 에 더한다
- [x] `src/boundary.test.ts` 에 진입점과 규칙 둘을 더한다
- [x] 시험 파일 다섯의 지역 대역을 바꾼다. 건수가 같다
- [x] `./run pack:check` 의 스모크가 `testing` 진입점을 tsc · vite 로 통과시킨다. tarball 에 `dist-lib/testing.js` ·
      `testing.d.ts` 가 있다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

드러난 사실

- 대역의 통로는 받은 `handle` 을 베끼지 않고 부를 때마다 읽는다. 편집기의 시험이 캔버스가 붙은 뒤에 "이제 찍힌다" 로
  바꾸는데(`handle.capture = …`), 핸들은 붙을 때 한 번 나가므로 베껴 두면 그 변경이 보이지 않는다
- 대역의 상자에 받은 `className` 과 노드 수(`data-node-count`)를 싣는다. 지역 대역 다섯 가운데 둘이 노드 수를 글자로,
  하나가 `className` 을 그렸다. 그 단언은 `data-node-count` 속성을 보는 것으로 바꿨다(건수는 5 · 8 · 7 · 8 · 37 로 같다)
- 편집기의 시험 하나는 캔버스가 받은 props 를 모두 모아 본다(닫고 다시 열었을 때 앞의 노드가 그려진 적이 없는가).
  대역은 마지막 props 만 주므로 그 시험이 대역을 감싸 기록한다. 대역에 기록을 두지 않았다
- `@cvprun/twin/testing` 은 `FakeHostError` 와 `TWIN_CANVAS_DOUBLE_TEST_ID` 도 낸다(§4.3 의 목록에 없던 이름이다). 가짜
  host 의 충돌 · 거절을 시험이 가려 읽고, 상자를 이름으로 찾는다
- 경계 규칙을 셋 더했다. §4.3 의 둘에 "시험 도구 진입점에서 닿는 모듈의 바깥 패키지는 `react` 뿐이다" 를 더했고, 금지
  패키지에 three 를 넣었다. 제품 진입점 넷 모두에서 가짜 host · 캔버스 대역에 닿지 않는지를 본다
- `scripts/pack-check.mjs` 의 스모크는 `exports` 의 진입점을 모두 가져오므로 고치지 않았다. 브라우저 스모크
  (`scripts/pack-smoke-browser.mjs`)는 제품 진입점 넷만 연다
- 시험: 212 파일 · 2,946건(+1 파일 · +21건)

### Phase 6 — 계약 시험 받기 (S3)

- [x] `src/test/contract/` 에 시험 셋 · 준비물 셋 · `stable.ts` · 스냅숏 셋을 받는다(§4.4). 가져오는 줄과 머리 주석만
      고친다
- [x] 받은 그대로 통과한다(`./test run src/test/contract`). 쓰이지 않는 스냅숏이 0 이다
- [x] `dist-lib` 와 tarball 에 `test/contract` 가 없다
- [x] 규칙을 `CLAUDE.md` 와 `docs/guides/document-format.md` 에 적는다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

드러난 사실

- 받은 그대로 통과했다(시험 셋 · 28건). 스냅숏 셋은 받은 파일과 한 글자도 다르지 않고, 쓰이지 않는 스냅숏이 없다.
  `0.6.0` 뒤에 형식과 빌더의 정의가 바뀌지 않았다는 뜻이다
- 준비물 `fixtures/bindings.ts` 는 시험 파일이 아니라 진입점을 가져올 수 없다. 타입을 `@/types/twin` 에서 가져온다
- 준비물의 머리 주석이 받아 쓰는 앱의 표 이름을 적고 있어 host 의 말로 다시 썼다. 시험의 이름(스냅숏의 열쇠)은 그대로다
- `src/test` 는 타입 빌드에서 빠지고(`tsconfig.lib.json`) 어느 진입점에서도 닿지 않아 `dist-lib` 와 tarball 에 없다
- 시험: 215 파일 · 2,974건(+3 파일 · +28건)

### Phase 7 — 주석 · 문서 · 변경 기록

- [x] 주석을 정리한다(§4.7). 검증의 `git grep` 이 0건이다
- [x] 안내서 셋과 `README` 둘을 맞춘다(§4.8)
- [x] `CHANGELOG.md` 의 `0.7.0` 절을 쓴다. 바뀐 `look` 의 수를 적는다(이 플랜은 빌더를 고치지 않으므로 0 이어야 한다)
- [x] `package.json` 의 버전을 `0.7.0` 으로 올린다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

드러난 사실

- 검증의 `git grep` 에 스물일곱 줄이 걸렸다(§2.7 에 적은 것보다 많다). 대부분은 받아 쓰는 앱의 플랜 결정 번호를 단
  꼬리표(`(D7)` 등)였고 시험 파일에도 넷 있었다. 꼬리표는 지우고, 표 · 경로를 가리키던 문장은 "host 의 저장소가 같은
  목록 · 상한을 받아야 한다" 로 다시 썼다. 같은 종류인 "로드맵 D1" 꼴의 꼬리표 일곱도 함께 지웠다
- 캔버스의 출처 주석 셋 가운데 주소 둘은 `docs/guides/origin.md` 에 이미 있었다. 화면에 거는 것이 이미지라는 것만 그
  문서에 옮기고 주석에서 지웠다
- 바뀐 `look` 은 견줄 것이 없다(`0.7.0` 이 처음 적는다). `0.6.0` 태그 뒤로 빌더 · 재질 · 썸네일의 수는 바뀌지 않았다
  (`git diff 0.6.0` 에 걸리는 것은 주석과 수를 한 객체로 모은 것뿐이다). 변경 기록에 "그림은 그대로이고, 표지를 적으려면
  한 번 다시 굽는다" 로 적었다
- 버전을 올린 뒤의 묶음 무게: `core: builtinTwinAssets` 62,815 B · 루트 `twinI18n` 40,420 B ·
  `createThumbnailSession` 351,053 B · `TwinSceneEditor` 530,316 B. 나머지는 Phase 0 과 같다
  (`docs/guides/publishing.md` 의 표를 고쳤다)

### Phase 8 — 전체 검증

- [x] `./check-all.sh` 의 모든 단계가 통과한다
- [x] `env -u AI_AGENT -u CLAUDECODE NO_COLOR=1 ./test run` 의 콘솔 블록과 미처리 예외가 0 이다
- [x] E2E 20건이 통과한다(워커 하나)
- [x] 시험 수 · 묶음 무게를 §2.1 과 견줘 적는다
- [x] tarball 을 저장소 밖에 만든다(`./run build:lib` 뒤 `./npm pack --pack-destination <밖의 폴더>`). 받아 쓰는 앱이
      이것으로 맞춰 본다
- [x] 상태 줄을 "구현 완료(push · 태그 · 게시 대기)" 로 바꾸고 `CLAUDE.md` 의 줄을 고친다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

검증 결과(2026-12-16, 버전 `0.7.0`)

| 항목                        | Phase 0(`0.6.0`)   | Phase 8(`0.7.0`)   |
| --------------------------- | ------------------ | ------------------ |
| 시험                        | 206 파일 · 2,869건 | 215 파일 · 2,974건 |
| 콘솔 블록 · 미처리 예외     | 0                  | 0                  |
| E2E(워커 하나)              | 20건               | 20건               |
| `core`: 스키마 여섯과 상수  | 3,041 B            | 3,041 B            |
| `core`: `defaultTwinNodes`  | 13,368 B           | 13,368 B           |
| `core`: `builtinTwinAssets` | 60,267 B           | 62,815 B           |
| 루트: `twinI18n` 만         | 40,404 B           | 40,420 B           |
| 루트: 썸네일 세션만         | 350,468 B          | 351,053 B          |
| `viewer`: `TwinViewer`      | 470,849 B          | 470,849 B          |
| `editor`: `TwinSceneEditor` | 528,730 B          | 530,316 B          |

- `./check-all.sh --skip e2e` 의 일곱 단계(format · lint · build · pack · storybook · test)가 통과했고, E2E 는
  `./npx playwright test --workers=1` 로 따로 실행했다(이 컴퓨터에서는 병렬이면 WebGL 이 늦어 실패한다)
- 늘어난 시험 105건은 한도(38) · 에셋 행(3) · 모습 표지(15) · 시험 도구 진입점(21) · 계약 시험(28)이다
- 무게가 는 자리는 표지 113개(`builtinTwinAssets`)와 한도 보간(`twinI18n` · 편집기) · 썸네일 설정 객체다
- tarball(`cvprun-twin-0.7.0.tgz`, 989 파일)을 저장소 밖의 폴더에 만들었다.
  `integrity` 는 `sha512-/YIqL+ukCUsDKPB3wTtnZeM7rqQE65XrLzhzEj3GF70BLynRne/v9FM2wjydZI3oRyHer3x8Qv7CW7sD0GIsgg==` 다. 게시 뒤 게시본의 값과 견준다(§7)

## 7. 사용자 실행 항목

| 때                  | 항목                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| Phase 8 뒤          | 받아 쓰는 앱이 tarball 로 올리기 플랜을 끝낸다. 거기서 드러난 것을 이 저장소에서 고친다        |
| 앱의 검증이 끝난 뒤 | `git push origin main` · `git tag 0.7.0 && git push origin 0.7.0`(게시 워크플로가 npm 에 낸다) |
| 게시 뒤             | 게시본의 해시(sha512)가 검증에 쓴 tarball 과 같은지 본다                                       |

## 8. 범위 밖 · 이후 과제

- 화면 그림의 형식 목록(`TWIN_SCREEN_IMAGE_TYPES`)을 host 가 좁히는 것. 지금은 라이브러리가 그릴 수 있는 셋이 곧
  서버가 받는 셋이다
- host 포트의 적합성 시험(`@cvprun/twin/testing` 이 "이 host 가 포트의 약속을 지키는가" 를 실행해 주는 것). 가짜 host 의
  시험(`src/host/fake-host.test.tsx`)을 일반화하면 된다
- `three` · `zustand` 를 피어 의존으로 옮기는 것(D13)
- 루트 진입점을 관심사로 더 가르는 것. 모듈을 합치지 않고 내므로 가져온 이름만 실린다
- 행의 열 이름(snake_case 와 camelCase 가 섞여 있다)을 하나로 맞추는 것
