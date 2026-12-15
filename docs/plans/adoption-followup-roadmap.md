# 앱 적용 후속 로드맵

> **상태: 구현 완료(push 대기, 2026-12-15).** 남은 것은 §7 의 사용자 실행이다.

twin.cvp.run 이 `@cvprun/twin@0.4.0` 을 받아 엔진 사본을 지웠다. 그 일을 하는 동안 받아 쓰는 쪽이 우회했거나 라이브러리에
알릴 일로 남긴 여덟 가지를 이 저장소에서 고치고 `0.5.0` 으로 낸다. 화면의 동작은 바꾸지 않는다. 바뀌는 것은 콘솔의 알림
하나, 목록을 읽는 때, 공개 이름, 행 타입의 폭, 빌드 결과의 꼴, 문서다.

## 1. 요구 사항 (사용자 결정, 2026-12-15)

요청 원문: "라이브러리 측 작업 플렌을 작성해줘"

| 항목      | 결정                                                                                                                                                                                         |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 범위      | 전부. 그림자 알림 · 뷰어의 모델 목록 읽기 · 편집기의 화면 이미지 읽기 · 조립 도우미 셋 내보내기 · 묶음 크기 · 문서 정정에 더해, host 가 주고받는 행 타입에서 앱의 열을 덜어 내는 일까지 한다 |
| 묶음 크기 | 모듈 보존 빌드로 푼다(진입점을 더 나누지 않는다)                                                                                                                                             |
| 변경 기록 | 둔다. `CHANGELOG.md` 를 만들고 `0.2.0` ~ `0.4.0` 을 거슬러 적으며 게시 절차에 넣는다                                                                                                         |
| 버전      | `0.5.0` 하나로 낸다                                                                                                                                                                          |

## 2. 배경 (현황 조사)

### 2.1 기준

| 항목      | 값                                                                                                                             |
| --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 기준 커밋 | `5e0cc54`(`0.4.0`). 태그는 `0.2.0` · `0.2.1` · `0.3.1` · `0.4.0` 이다                                                          |
| 진입점    | `@cvprun/twin` · `/core` · `/editor` · `/viewer`                                                                               |
| 시험      | 200 파일 · 2,793건, E2E 19건(`0.4.0` 의 마지막 기록)                                                                           |
| 빌드 결과 | JS 13개. 가장 큰 조각 하나(833,847 B)에 스키마 · 문서 · 바인딩 · 빌더 113종이 함께 있다                                        |
| 작업 트리 | `package.json` · `package-lock.json` 에 커밋되지 않은 변경이 있다. `dependencies` 에 `@cvprun/twin` 자신이 들어 있다(§7 의 M0) |

### 2.2 받아 쓰는 쪽이 `0.4.0` 에서 우회한 것

| #   | 드러난 것                                                                           | 받아 쓰는 쪽의 우회                                                                    |
| --- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| F1  | 하늘이 있는 씬을 열면 콘솔에 three 의 `PCFSoftShadowMap` 알림이 남는다              | 브라우저 시험이 그 알림 한 줄을 허용한다                                               |
| F2  | 뷰어가 모델 목록을 읽는다(뷰어는 모델을 올리지 않는다)                              | 뷰어 페이지가 `useTwinModelUrls()` 대신 host 의 주소 함수를 직접 넘긴다                |
| F3  | 편집기를 열 때 화면 이미지 목록을 읽는다(목록은 노드의 데이터 연결을 펼쳐야 쓰인다) | 편집기 페이지가 `useBindingScreenImages()` 대신 직접 질의하고 노드를 처음 펼칠 때 켠다 |
| F4  | 조립 화면이 쓰는 도우미 셋이 진입점에 없다                                          | 같은 일을 하는 파일 넷을 앱에 둔다                                                     |
| F5  | 진입점에서 이름 하나만 가져와도 큰 조각이 통째로 따라온다                           | 우회하지 않았다. Worker 와 첫 화면의 크기를 예산으로 지켜본다                          |
| F6  | `docs/guides/origin.md` 의 두 문장이 사실과 다르다                                  | 자기 문서에 바른 사실을 적었다                                                         |
| F7  | host 가 주고받는 행 타입에 라이브러리가 읽지 않는 앱의 열이 있다                    | 우회하지 않았다. 데모와 가짜 host 는 그 열을 지어내 채운다                             |
| F8  | 변경 기록 파일이 없다                                                               | 버전을 올릴 때 커밋 제목과 조립 원본의 차이를 읽는다                                   |

### 2.3 그림자 알림 (F1)

- `src/lib/three-renderer.ts` 의 `configureRenderer()` 가 `renderer.shadowMap.type = THREE.PCFSoftShadowMap` 을 넣는다.
  `src` 에서 이 상수를 쓰는 곳은 이 파일과 `three-renderer.test.ts` 의 스텁(`PCFSoftShadowMap: 2`)뿐이다
- three 0.183 의 `WebGLShadowMap` 은 그림자를 드리우는 조명이 있을 때 이 값을 보면 경고를 남기고 `PCFShadowMap`
  으로 바꿔 그린다. 처음부터 `PCFShadowMap` 을 넣으면 그림은 같고 경고만 사라진다
- 그림자를 드리우는 조명은 하늘 노드(`sky-dome`)의 해다(`src/lib/twin/environment/stage.ts` 의 `sun.castShadow`).
  하늘 노드가 없는 씬에서는 경고가 남지 않는다
- 이 저장소의 E2E 는 콘솔 경고를 실패로 본다(`e2e-tests/fixtures.ts`). 그런데 하늘 노드가 있는 씬을 여는 건이 없어
  (`e2e-tests` · `demo` 에 `sky-dome` 이 0건) 이 경고를 잡지 못했다

### 2.4 목록 읽기 (F2 · F3)

- `src/host/hooks.ts` 의 `useModelContentUrl()` 은 `useModels().data` 를 읽어 목록이 바뀌면 새 주소 함수를 낸다. 주소가
  모델을 올린 뒤에야 생기는 host(파일을 메모리에 두는 데모)에서 자리 표시였던 노드를 채우려는 것이다.
  `src/canvas/useTwinModelUrls.ts` 가 이 훅을 쓰고 `TwinViewer` · `TwinSceneEditor` 가 `useTwinModelUrls()` 를 부른다
- 데모는 뷰어 상태에서도 이 동작이 있어야 한다. 데모는 어느 상태에서든 끌어 놓은 GLB 로 자리 표시를 채우고, 그때
  상태를 바꾸지 않는다(`demo/App.tsx` 의 `sortModels`). 채우는 흐름은 E2E 13 이 본다("자리 표시였던 모델을
  채웠습니다")
- 주소가 `modelId` · `key` 만으로 정해지는 host(REST)에서는 목록을 따를 까닭이 없다. 그런 host 의 뷰어는 쓰지 않을
  목록을 읽는다
- `TwinSceneEditor` 는 `useBindingScreenImages(renderScreenImageLibrary)` 를 맨 위에서 부른다. 이 훅은
  `useScreenImageLibrary()` → `useScreenImages()` 로 이어져 편집기를 열자마자 목록을 읽는다.
  `useScreenImageLibrary.ts` 의 주석이 까닭을 적어 둔다: "포트의 목록은 켜고 끌 수 없다"
- 포트(`src/host/host.ts`)에서 켜고 끄는 읽기는 `useValues(sceneId, {enabled})` 하나다. `models.useModels()` ·
  `screenImages.useScreenImages()` 는 인자가 없다
- `useBindingScreenImages()` 가 돌려주는 `undefined` 는 "host 에 화면 그림 묶음이 없다" 는 뜻이고, 그때 바인딩에 화면
  이미지 종류가 없다. 읽기를 미루는 것과 섞이면 안 된다
- `resolveQueryPhase()` 는 꺼진 질의(받은 것 없음 · 읽는 중 아님 · 실패 아님)를 `loading` 으로 본다
- `ManagedScreenImageLibrary` 는 고르는 칸마다 하나씩 그려지고 자기도 `useScreenImageLibrary()` 를 부른다. 칸은 펼친
  노드의 데이터 연결 안에만 있다

### 2.5 조립 도우미 (F4)

| 도우미                      | 파일                                       | 하는 일                                                                                             |
| --------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `useViewerVrSettings`       | `src/viewer/useViewerVrSettings.ts`        | 헤드셋 이동 방식 설정. 받은 설정이 없으면 `localStorage` 의 `cvp.twin.vr` 에 남긴다                 |
| `useEditorSidebarWidth`     | `src/editor/useEditorSidebarWidth.ts`      | 사이드바 폭(220 ~ 640, 기본 288). 받은 폭이 없으면 `cvp.twin.sidebarWidth` 에 남긴다                |
| `ManagedScreenImageLibrary` | `src/editor/ManagedScreenImageLibrary.tsx` | 바인딩의 '관리' 단추가 여는 화면 그림 창(`useScreenImageLibrary` 와 `ScreenImageLibrary` 를 묶는다) |

셋 다 `TwinViewer` · `TwinSceneEditor` 가 쓰지만 진입점이 내지 않는다. `/viewer` 는 `TWIN_VR_DEFAULTS` ·
`TwinVrSettings` 만, `/editor` 는 `useResizableSidebar` · `useScreenImageLibrary` · `useBindingScreenImages` 만 낸다.
조각으로 직접 조립하는 쪽은 같은 저장소 키와 범위를 베껴 써야 조립 화면과 같은 동작이 된다.

### 2.6 묶음 (F5)

플랜을 쓰며 임시 스크립트로 쟀다. 소비자가 진입점에서 일부만 가져올 때 번들러가 남기는 크기다(줄인 뒤의 바이트,
`dependencies` · `peerDependencies` 는 묶지 않는다). "모듈 보존" 은 `vite.lib.config.ts` 의 출력에
`preserveModules` 를 켠 빌드다.

| 가져오는 것                        | 지금    | 모듈 보존 |
| ---------------------------------- | ------- | --------- |
| `/core` 의 스키마 여섯과 상수      | 345,650 | 3,059     |
| `/core` 의 상수만                  | 345,631 | 42        |
| `/core` 의 문서 · 기록 · 값 함수   | 349,273 | 3,620     |
| `/core` 의 `defaultTwinNodes`      | 347,488 | 344,366   |
| `/core` 의 `builtinTwinAssets`     | 346,617 | 343,483   |
| 루트의 `twinI18n` 만               | 392,017 | 40,412    |
| 루트의 `createThumbnailSession` 만 | 357,518 | 348,386   |
| `/viewer` 의 `TWIN_VR_DEFAULTS` 만 | 351,690 | 67        |
| `/viewer` 의 `TwinViewer`          | 475,124 | 472,023   |
| `/editor` 의 `TwinSceneEditor`     | 536,022 | 535,794   |

- 조각이 떨어지지 않는 까닭은 `src/lib/twin/parametric/index.ts` 의 최상위 호출
  (`Object.fromEntries(PARAMETRIC_BUILDERS.map(…))`)이 스키마와 같은 조각에 묶여서다. 소스에서는 스키마가 빌더를
  가져오지 않는다. 레지스트리를 가져오는 `core` 모듈은 `placement.ts` 와 `environment/defaults.ts` 뿐이다
- 모듈 보존 빌드의 결과는 JS 13개 → 312개다. 진입점 파일(`core.js` 등)의 자리는 그대로이고 `chunks/` 폴더가
  없어진다. 설치된 vite 8 · rolldown 이 `output.preserveModules` 를 지원한다
- `defaultTwinNodes()` 는 `getParametricBuilder()` 로 하늘 · 바닥 빌더 둘을 찾느라 레지스트리 전체(빌더 113종)를
  가져온다. 모듈을 보존해도 344 kB 가 남는다
- `twinI18n` 은 `src/i18n/resources.ts` 에 있고 `twinNs` 를 `useTwinI18n.ts`(react-i18next 를 가져온다)에서
  가져온다. 모듈을 보존해도 번역 자원만 가져오는 쪽에 react-i18next 가 따라온다
- `builtinTwinAssets` · `createThumbnailSession` 은 빌더 전체가 있어야 하는 일이다. 줄지 않는 것이 맞다
- 소스에 웹 워커(`new Worker`)가 없고 JS 가 CSS 를 가져오지 않는다. `package.json` 의 `sideEffects` 는
  `["**/*.css"]` 다

### 2.7 행 타입 (F7)

`src/types/twin.ts` 의 행 타입에서 열을 빼고 `tsc` 를 실행해, 라이브러리 코드(시험 · 스토리 · 가짜 host 제외)가 읽는
열을 가렸다.

| 타입                | 라이브러리가 읽는 열                                                  | 읽지 않는 열                                                                                                                                            |
| ------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TwinScene`         | `id` · `name` · `version`                                             | `project_id` · `slug` · `description` · `doc_bytes` · `node_count` · `binding_count` · `thumbnail_version` · `created_by` · `created_at` · `updated_at` |
| `TwinSceneDetail`   | 위에 더해 `document` · `bindings`                                     | 없다                                                                                                                                                    |
| `TwinDocumentSaved` | `version`                                                             | `updated_at` · `node_count`                                                                                                                             |
| `TwinScenario`      | `id` · `name` · `spec`                                                | `scene_id` · `project_id` · `description` · `created_by` · `created_at` · `updated_at`                                                                  |
| `TwinRecording`     | `id` · `name` · `ended_at` · `segment_count`                          | `scene_id` · `project_id` · `started_at` · `byte_size` · `sample_count` · `created_by` · `created_at` · `updated_at`                                    |
| `TwinModel`         | `id` · `name` · `file_name` · `byte_size` · `triangle_count` · `bbox` | `project_id` · `created_by` · `created_at` · `updated_at`                                                                                               |
| `TwinScreenImage`   | `id` · `name` · `width` · `height`                                    | `project_id` · `content_type` · `byte_size` · `created_by` · `created_at`                                                                               |

- `TwinScenario` 의 `description` 은 화면이 읽지 않지만 `core` 의 입력 스키마(`twinScenarioCreateSchema` ·
  `twinScenarioUpdateSchema`)와 내보내기 파일의 시나리오 항목(`document-format.md`: `{name, description, spec}`)이
  싣는다
- `TwinAsset` 은 성격이 다르다. 라이브러리가 스스로 만드는 카탈로그 행이고(`builtinTwinAssets()`), host 가 이 값으로
  자기 저장소를 채운다
- `UserSummary`(`src/types/users.ts`)는 `created_by` 에만 쓰인다. 진입점이 내지 않는다
- 포트에서 행을 host 로 되돌려 주는 자리는 `assetThumbnailUrl(asset: TwinAsset)` 하나다. 나머지 변경은 id 를 받는다
- 열을 지어내 채우는 곳: `src/host/fake-host.ts`(9군데) · `src/host/story-scene.ts`(2) · `demo/host/actions.ts`(7).
  읽기까지 하는 것은 `scene_id`(가짜 host 가 씬별로 가른다) · `content_type`(가짜 host · 데모) ·
  `binding_count`(데모 시험) · `description`(데모의 내보내기)이다. 열을 빼면 시험 · 스토리 약 25 파일의 견본이
  어긋난다
- 받아 쓰는 쪽의 영향도 쟀다. 설치된 `0.4.0` 의 선언에서 같은 열을 빼고 앱의 `tsc` 를 실행하면 20 파일(시험 4)이
  어긋난다. 대부분 서버의 DB · API 계층이 행 타입을 이 패키지에서 가져다 쓰는 곳이다. 이 실험은 `description`
  까지 빼고 `started_at` 은 남긴 꼴로 쟀다

### 2.8 문서와 변경 기록 (F6 · F8)

- `docs/guides/origin.md` 57줄: "파라미터 · 채널 · 기준점 · 화면 사각형 · 발자국은 그대로다". 받아 쓰는 쪽이 카탈로그를
  `builtinTwinAssets()` 로 다시 채우며 견준 결과 발자국은 113종 가운데 76종이 다르다(0.05 m 이하 61 · 0.05 ~ 0.5 m 14 ·
  그보다 큰 것 1, `skyline-backdrop` 의 13.231 m). 빌더의 모습을 다시 다듬은 커밋은 `f91199f` 다
- 같은 문서 113줄: "바뀐 것이 있으면 편집기가 먼저 묻는다(앱은 라우터의 차단기가 물었다)". 원본의 편집기 페이지는
  창을 닫거나 새로 고칠 때의 `beforeunload` 확인만 걸고 페이지 안의 이동은 묻지 않는다
- 저장소에 `CHANGELOG.md` 가 없다. 버전을 올린 커밋은 `ce2c572`(`0.2.0`, 2026-12-10) · `c371bdc`(`0.2.1`, 12-11) ·
  `8c4bbb5`(`0.3.1`, 12-14) · `5e0cc54`(`0.4.0`, 12-15)이고, 호환이 어긋나는 변경은 `61cd705` · `357529e` 다
- `package.json` 의 `files` 가 `["dist-lib"]` 라서 npm 은 `CHANGELOG.md` 를 tarball 에 넣지 않는다(npm 11 의
  `pack --dry-run` 으로 확인했다). `pack:check` 의 tarball 허용 목록과 어긋나지 않는다

### 2.9 고치지 않는 파일

아래는 여러 `@cvprun/*` 저장소가 같은 내용으로 쓰는 파일이다. 이 플랜은 고치지 않는다. 고쳐야 하는 일이 생기면 멈추고
사용자에게 알린다.

- `check-all.sh` · `.github/workflows/ci.yml`
- `scripts/build-lib.mjs` · `scripts/package-info.mjs` · `scripts/pack-check.mjs`

저장소마다 다른 파일은 고쳐도 된다: `vite.lib.config.ts` · `e2e-tests/fixtures.ts` · `eslint.config.js`. 그리고
`scripts/pack-check.mjs` 는 `scripts/pack-smoke-browser.mjs` 가 있으면 tarball 스모크 뒤에 부른다
(`export default async ({root, smoke}) => …`, 실패는 던져서 알린다). 이 저장소에는 아직 그 파일이 없다. CI 와 게시
워크플로는 `pack:check` 앞에 Playwright 의 Chromium 을 설치한다.

### 2.10 함정

1. **점검 단계를 더할 수 없다.** `check-all.sh` 와 CI 가 공용 파일이라 새 단계를 넣지 못한다. 새 검사는 vitest
   시험(`src/**/*.test.ts`)이나 `scripts/pack-smoke-browser.mjs` 에 둔다
2. **빈 씬은 그림자 경고를 내지 않는다.** 하늘 노드가 있고 그림자가 켜진 씬을 열어야 그 경로를 지난다. 새 E2E 건은
   고치기 전에 실패하는 것을 먼저 본다
3. **뷰어의 목록 읽기를 화면에서 끄면 데모가 어긋난다.** 데모는 뷰어 상태에서 모델의 주소가 뒤늦게 생긴다(§2.4)
4. **꺼짐과 없음을 섞지 않는다.** 화면 이미지 읽기가 꺼져 있어도 `useBindingScreenImages()` 는 값을 돌려줘야 한다.
   `undefined` 로 돌려주면 바인딩에서 화면 이미지 종류가 사라진다
5. **훅을 조건에 따라 부르는 자리.** `src/host/hooks.ts` 는 "host 는 화면이 떠 있는 동안 바뀌지 않는다" 를 근거로
   묶음의 있고 없음에 따라 포트 훅을 갈라 부른다(`feature.useModels()` 꼴). 새 갈림도 같은 꼴과 근거로 쓴다.
   이름만으로 부르는 훅(`useModels()`)을 조건 안에 두면 `react-hooks/rules-of-hooks` 가 막는다
6. **모듈을 보존하면 평가 순서가 소비자의 번들러 몫이 된다.** 순환 가져오기가 있으면 한 조각으로 묶였을 때 드러나지
   않던 초기화 순서 오류가 날 수 있다. 이 저장소의 E2E 는 데모를 소스에서 빌드하므로 `dist-lib` 를 실행하지 않는다.
   tarball 을 브라우저에서 실행하는 검사가 따로 있어야 한다
7. **`dist-lib` 의 파일 꼴에 기대는 소비자.** 조각 파일 이름이나 "진입점 파일이 `export {…}` 한 문장" 같은 가정을
   가진 검사는 어긋난다. Tailwind 의 `@source "…/@cvprun/twin/dist-lib"` 는 폴더 전체를 읽으므로 그대로다
8. **신선한 객체 리터럴만 초과 속성 검사를 받는다.** host 가 넓은 행을 변수로 넘기면 타입이 맞지만, 가짜 host · 데모 ·
   스토리처럼 `const model: TwinModel = {project_id: …}` 로 쓰는 곳은 오류가 난다
9. **변경 기록의 버전 검사는 "있다" 로 쓴다.** "맨 위 절이 지금 버전" 으로 쓰면 변경 기록을 먼저 쓰고 버전을 뒤에
   올리는 사이에 실패한다
10. **`DISPLAY` 가 남은 셸.** SSH X 전달의 `DISPLAY` 가 남아 있으면 WebGL 을 쓰는 E2E 가 실패한다.
    `env -u DISPLAY ./check-all.sh` 로 실행한다(앞 플랜의 기록)
11. **공개 저장소다.** 받아 쓰는 쪽의 파일 경로 · 비공개 저장소의 경로 · 개인 정보를 문서와 변경 기록에 적지 않는다

## 3. 결정 사항

| #   | 결정                                                                                                                                                                                                                    |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | 그림자 맵은 `PCFShadowMap` 으로 넣는다. 그림은 지금과 같다(three 가 이미 그렇게 바꿔 그린다)                                                                                                                            |
| D2  | 모델 목록을 따를지는 화면이 아니라 host 가 알린다. `models.stableContentUrl?: boolean` 을 더한다. 참이면 주소 함수가 목록을 따르지 않고, 목록을 그리지 않는 화면은 `useModels` 를 부르지 않는다. 없으면 `0.4.0` 과 같다 |
| D3  | 화면 이미지 목록은 쓰는 화면이 켠다. `screenImages.useScreenImages(options?: {enabled?: boolean})` 로 선택 인자를 더한다. 인자를 무시하는 host 도 타입이 맞고 그때는 `0.4.0` 과 같이 읽는다                             |
| D4  | `TwinSceneEditor` 는 펼친 노드가 처음 생길 때 화면 이미지 읽기를 켜고, 한 번 켜면 끄지 않는다                                                                                                                           |
| D5  | 다른 목록(`useAssets` · `useScenarios` · `useRecordings`)에는 인자를 더하지 않는다. 쓰지 않을 때 읽는 곳이 없다                                                                                                         |
| D6  | 도우미 셋은 이름 그대로 낸다. `useViewerVrSettings` 는 `/viewer`, `useEditorSidebarWidth` · `ManagedScreenImageLibrary` 는 `/editor` 다. 저장소 키와 범위는 바꾸지 않는다                                               |
| D7  | 포트의 행은 라이브러리의 화면이 읽는 열과, `core` 의 입력 스키마 · 내보내기 파일 형식이 싣는 열만 갖는다. host 는 더 넓은 행을 그대로 넘긴다. 행 타입을 제네릭으로 만들지 않는다                                        |
| D8  | `TwinAsset` 은 줄이지 않는다(§2.7)                                                                                                                                                                                      |
| D9  | 모듈 보존은 `vite.lib.config.ts` 한 곳에서 켠다. 공용 스크립트는 고치지 않는다                                                                                                                                          |
| D10 | 묶음의 무게는 두 겹으로 지킨다. 소스의 가져오기 닫힘(vitest, 항상)과 tarball 을 설치한 소비자 빌드의 한도(`pack:check` 의 저장소별 훅)다                                                                                |
| D11 | 변경 기록은 영어로 쓴다. `README.md` 처럼 저장소 밖의 사람이 읽는 루트 파일이고 커밋 제목도 영어다. 버전마다 받아 쓰는 쪽이 할 일을 "Upgrade notes" 절로 따로 적는다. `CLAUDE.md` 의 "글" 에 이 규칙을 더한다           |
| D12 | `0.5.0` 한 번으로 낸다. 행 타입과 빌드 결과의 꼴이 바뀌므로 `0.x` 의 호환이 어긋나는 올림이다. push · 태그 · 게시는 사용자가 한다                                                                                       |

## 4. 설계

### 4.1 그림자 (F1)

`src/lib/three-renderer.ts`:

```ts
export function configureRenderer(
  THREE: Pick<
    typeof import('three'),
    'PCFShadowMap' | 'ACESFilmicToneMapping' | 'SRGBColorSpace'
  >,
  renderer: ConfigurableRenderer,
  options: RendererOptions
): void;
// 그림자를 켜면 renderer.shadowMap.type = THREE.PCFShadowMap
```

E2E 는 하늘 · 바닥 · 설비 하나가 든 견본(`e2e-tests/files/sky.twin.json`, `make.mjs` 가 만든다)을 끌어 놓아 연다.
`fixtures.ts` 가 콘솔 경고를 실패로 보므로 따로 단언하지 않아도 된다. 경고를 거르는 줄은 더하지 않는다.

### 4.2 목록 읽기 (F2 · F3)

포트(`src/host/host.ts`):

```ts
/** 목록 읽기의 선택 인자. */
export interface TwinListOptions {
  /** 거짓이면 읽지 않는다(`data` 는 `undefined`, `isLoading` 은 거짓). 기본은 참이다. */
  enabled?: boolean;
}

export interface TwinModelsFeature {
  useModels(): HostQuery<readonly TwinModel[]>;
  /**
   * 올린 모델의 주소(`modelContentUrl`)가 목록과 상관없이 `modelId` · `key` 만으로 정해지면 참으로 둔다.
   * 참이면 주소 함수는 목록을 따라 바뀌지 않고, 목록을 그리지 않는 화면(뷰어)은 `useModels` 를 부르지 않는다.
   */
  stableContentUrl?: boolean;
  // 나머지는 그대로
}

export interface TwinScreenImagesFeature {
  useScreenImages(options?: TwinListOptions): TwinListQuery<TwinScreenImage>;
  // 나머지는 그대로
}
```

L2 훅:

| 훅                                                | 바뀌는 것                                                                                                                             |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `useModelContentUrl()`(`src/host/hooks.ts`)       | `models.stableContentUrl` 이 참이면 `models.useModels` 를 부르지 않고 host 가 같은 동안 같은 함수를 돌려준다. 아니면 지금과 같다      |
| `useTwinModelUrls()`                              | 시그니처는 그대로다. 위 훅을 따른다                                                                                                   |
| `useScreenImages(options?)`(`src/host/hooks.ts`)  | 받은 인자를 포트에 그대로 넘긴다                                                                                                      |
| `useScreenImageLibrary(options?)`                 | `{enabled?: boolean}` 을 받아 목록 읽기에 넘긴다. 묶음이 없으면 지금처럼 `undefined` 다                                               |
| `useBindingScreenImages(renderLibrary, options?)` | 같은 인자를 받는다. 묶음이 있고 꺼져 있으면 `{images: undefined, phase: 'loading', renderLibrary}` 를 돌려준다(`undefined` 가 아니다) |

L3:

- `TwinViewer` 는 고치지 않는다. `useTwinModelUrls()` 가 host 의 표시를 따른다
- `TwinSceneEditor` 는 `useSceneTree()` 의 `unfoldedIds` 가 처음 비지 않을 때부터 `enabled: true` 를 넘긴다(D4).
  다시 접어도 받은 목록을 버리지 않는다
- `ManagedScreenImageLibrary` 는 인자 없이 부른다(기본 참). 펼친 노드 안에서만 그려지므로 읽는 때가 위와 같다

가짜 host(`src/host/fake-host.ts`)와 데모 host(`demo/host/host.ts`)는 `useScreenImages` 의 `enabled` 를 따른다. 가짜
host 는 `createFakeHost()` 의 씨앗(`FakeTwinHostSeed`)으로 `stableContentUrl` 을 켤 수 있게 한다. 데모 host 는 그 표시를
두지 않는다(주소가 올린 뒤에 생긴다).

### 4.3 내보내기 (F4)

| 진입점    | 더하는 이름                                                                              |
| --------- | ---------------------------------------------------------------------------------------- |
| `/viewer` | `useViewerVrSettings` · `type ViewerVrSettings` · `type ViewerVrSettingsOptions`         |
| `/editor` | `useEditorSidebarWidth` · `type EditorSidebarWidthOptions` · `ManagedScreenImageLibrary` |

루트는 `export *` 로 함께 낸다. `loadTwinVrSettings` · `saveTwinVrSettings` · `usePersistentState` 는 내지 않는다.
훅이 그 일을 한다.

### 4.4 행 타입 (F7)

`src/types/twin.ts` 의 새 꼴(주석은 줄였다):

```ts
export interface TwinScene {
  id: string;
  name: string;
  /** 문서 저장의 버전. 저장 요청의 `expectedVersion` 으로 되돌려 보낸다. */
  version: number;
}
export interface TwinSceneDetail extends TwinScene {
  document: TwinDocumentJson;
  bindings: TwinBinding[];
}
export interface TwinDocumentSaved {
  version: number;
}
export interface TwinScenario {
  id: string;
  name: string;
  description: string;
  spec: TwinScenarioSpecJson;
}
export interface TwinRecording {
  id: string;
  name: string;
  ended_at: string | null;
  segment_count: number;
}
export interface TwinModel {
  id: string;
  name: string;
  file_name: string;
  byte_size: number;
  triangle_count: number;
  bbox: TwinModelBBox;
}
export interface TwinScreenImage {
  id: string;
  name: string;
  width: number;
  height: number;
}
```

- `src/types/users.ts` 를 지운다
- 타입마다 "host 는 더 넓은 행을 넘겨도 된다. 라이브러리는 여기 적힌 열만 읽는다" 를 주석으로 적는다
- 가짜 host 는 받은 행을 그대로 두고(시험이 씨앗으로 준 객체와 포트가 내주는 객체가 같아야 한다) 각본 · 기록이
  어느 씬의 것인지만 따로 든다(id → 씬의 지도). 씨앗에 `scene_id` 를 적은 행은 그 씬의 것이고, 적지 않은 행은 씨앗의
  씬의 것이다. 데모는 씬이 하나라 가를 것이 없어 포트의 행 타입을 그대로 쓴다. (처음 설계는 둘 다 넓힌 저장 타입을
  두는 것이었다. 가짜 host 가 행을 복사해 열을 붙이면 객체가 달라져 `useTwinScenarioSet` 의 시험이 어긋났고, 데모는
  뺀 열을 채우기만 하고 읽지 않았다)
- 열의 집합은 컴파일 시점 단언으로 고정한다(`src/types/twin.test.ts`). 열을 더하려면 이 시험과 `host-port.md` 를
  함께 고치게 된다

```ts
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const scene: Equal<keyof TwinScene, 'id' | 'name' | 'version'> = true;
```

### 4.5 모듈 보존 빌드와 가드 (F5)

`vite.lib.config.ts`:

```ts
rolldownOptions: {
  external: id => isExternal(id, externals),
  output: {preserveModules: true, preserveModulesRoot: 'src', entryFileNames: '[name].js'},
},
```

- 결과: `dist-lib/core.js` · `editor.js` · `viewer.js` · `index.js` 는 같은 자리에 있고, 나머지는 `src` 의 경로대로
  놓인다. `chunks/` 가 없어진다. `exports` 는 그대로라 안쪽 파일은 여전히 가져올 수 없다
- `src/i18n/ns.ts` 를 만들어 `twinNs` 를 옮긴다. `resources.ts` 는 이 파일에서 가져오고, `useTwinI18n.ts` 는 다시
  내보내 안쪽의 가져오기를 그대로 둔다
- `src/lib/twin/environment/defaults.ts` 는 레지스트리 대신 하늘 · 바닥 빌더 둘을 직접 가져온다

가드:

| 겹      | 자리                                                              | 보는 것                                                                                                                                                                                                                                                              |
| ------- | ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 소스    | `src/boundary.test.ts`(`reachable()` 을 다시 쓴다)                | `schemas/twin.ts` 의 닫힘에 `lib/twin/parametric/` 이 없다 · `i18n/resources.ts` 의 닫힘이 `i18n/` 안이고 바깥 패키지가 없다 · `environment/defaults.ts` 의 닫힘에 `parametric/index.ts` 가 없다 · `src` 의 값 가져오기에 순환이 없다                                |
| 측정    | `scripts/entry-weight.mjs`(새 파일)                               | 패키지 폴더를 받아 §2.6 의 열 가지를 vite 의 `build()`(`write: false`, 줄임)로 묶어 크기를 돌려준다. 바깥 패키지는 `scripts/package-info.mjs` 의 `isExternal` 로 가린다. 명령으로 실행하면 `dist-lib` 를 재서 표로 적는다                                            |
| tarball | `scripts/pack-smoke-browser.mjs`(새 파일, `pack:check` 가 부른다) | 설치된 tarball 로 위 측정을 실행해 한도를 넘으면 실패한다. 이어서 네 진입점을 가져와 `defaultTwinNodes()` 로 `TwinCanvas` 를 그리는 페이지를 빌드해 헤드리스 Chromium 에서 연다. 콘솔 오류 · 경고 · 페이지 오류 · CSP 위반(`public/_headers` 의 CSP)이 0 이어야 한다 |

한도(잰 값에 여유를 둔 위쪽 경계다. `defaultTwinNodes` 는 구현한 뒤 잰 값의 1.5배로 정해 적는다):

| 가져오는 것                        | 한도     |
| ---------------------------------- | -------- |
| `/core` 의 스키마 여섯과 상수      | 16,000 B |
| `/core` 의 문서 · 기록 · 값 함수   | 16,000 B |
| 루트의 `twinI18n` 만               | 64,000 B |
| `/viewer` 의 `TWIN_VR_DEFAULTS` 만 | 4,000 B  |
| `/core` 의 `defaultTwinNodes`      | 21,000 B |

### 4.6 문서와 변경 기록 (F6 · F8)

- `origin.md` 의 두 문장을 §2.8 의 사실로 고친다. 발자국의 수는 이 저장소에서 다시 센다(`f91199f` 의 앞 커밋을 임시
  작업 트리로 꺼내 그때의 카탈로그 행과 지금의 `builtinTwinAssets()` 를 견준다). 그때의 코드로 셀 수 없으면 받아 쓰는
  쪽이 센 수를 출처와 함께 적는다
- `origin.md` 의 "옮기며 바꾼 것" 에 이 플랜이 바꾼 것(그림자 맵 · 목록 읽기 · 행 타입)을 더한다
- `CHANGELOG.md`(저장소 루트)의 꼴:

```md
# Changelog

## 0.5.0 (YYYY-MM-DD)

### Breaking changes

### Added

### Fixed

### Upgrade notes
```

- 내용이 없는 절은 쓰지 않는다. 항목은 커밋 제목을 옮겨 적지 않고 받아 쓰는 쪽에서 보이는 변화로 적는다
- `0.4.0` · `0.3.1` · `0.2.1` · `0.2.0` 은 태그 사이의 커밋(`git log <앞 태그>..<태그>`)에서 거슬러 적는다. 날짜는
  버전을 올린 커밋의 날짜다. 게시되지 않은 버전은 적지 않는다(`./npm view @cvprun/twin versions` 로 확인한다)
- `docs/guides/publishing.md` 의 "게시" 에 "변경 기록의 맨 위에 그 버전의 절을 쓴다" 를 첫 단계로 넣고, `README.md` ·
  `README.ko.md` 에 변경 기록의 링크를 더한다
- `src/core.test.ts` 에 "`CHANGELOG.md` 에 `package.json` 의 `version` 절이 있다" 를 더한다

### 4.7 받아 쓰는 쪽이 할 일 (`0.5.0` 으로 올릴 때)

변경 기록의 `0.5.0` 절("Upgrade notes")에 영어로 옮겨 싣는다.

1. **행 타입**: 포트의 행에서 앱의 열이 빠졌다. 그 열을 읽는 코드는 자기 타입에서 넓힌다
   (`interface SceneRow extends TwinScene {project_id: string; …}`). host 는 넓은 행을 그대로 넘겨도 된다
2. **모델 주소**: 주소가 `modelId` · `key` 만으로 정해지면 host 의 `models` 에 `stableContentUrl: true` 를 둔다. 직접
   조립한 뷰어가 host 의 주소 함수를 직접 넘기고 있었다면 `useTwinModelUrls()` 로 되돌린다
3. **화면 이미지 목록**: host 의 `useScreenImages(options)` 가 `options.enabled` 를 따르게 한다. 직접 조립한 편집기는
   `useBindingScreenImages(renderLibrary, {enabled})` 를 쓴다
4. **조립 도우미**: `useViewerVrSettings` · `useEditorSidebarWidth` · `ManagedScreenImageLibrary` 를 진입점에서
   가져오고 베껴 둔 것을 지운다
5. **그림자 알림**: 콘솔의 `PCFSoftShadowMap` 알림을 허용하던 시험의 예외를 지운다
6. **빌드 결과의 꼴**: `dist-lib/chunks/` 가 없어지고 모듈마다 파일이 생긴다. `dist-lib` 안의 파일 이름이나 진입점
   파일의 꼴에 기대는 검사를 고친다. Tailwind 의 `@source` 는 그대로다

## 5. 진행 방식

- Phase 하나를 구현하고 `./run format` → `env -u DISPLAY ./check-all.sh` → 체크리스트 갱신("구현 중 드러난 것" 을
  적는다) → `/git-commit` 을 반복한다. push 는 하지 않는다
- 포트를 바꾸는 Phase 는 `docs/guides/host-port.md` · `src/host/fake-host.ts` · `demo/host/` 를, 공개 이름을 바꾸는
  Phase 는 `docs/guides/api.md` 를 같은 커밋에서 고친다(`CLAUDE.md`)
- 시험 출력에 콘솔 블록(`stderr |` · `stdout |`)이 생기면 원인을 고친다. 끄거나 가리지 않는다
- §2.9 의 공용 파일을 고쳐야 하는 일이 생기면 멈추고 사용자에게 알린다
- 설계와 다르게 구현해야 하면 §4 를 먼저 고치고 까닭을 그 Phase 의 "구현 중 드러난 것" 에 적는다

## 6. Phase

### Phase 0. 기준선과 플랜 등록

- [x] 작업 트리를 본다(`git status --short`). `package.json` · `package-lock.json` 의 자기 의존(§2.1)이 남아 있으면
      되돌리지 않고 멈춰 사용자에게 묻는다(§7 의 M0). 다른 사람의 변경일 수 있다
- [x] `CLAUDE.md` 의 "진행 중인 플랜" 에 이 로드맵의 줄이 있는지 확인한다(플랜을 쓸 때 더했다)
- [x] `env -u DISPLAY ./check-all.sh` 를 실행해 모든 단계가 통과함을 확인하고, 단계별 시간과 시험 수(파일 · 건 · E2E)를
      아래에 적는다
- [x] `scripts/entry-weight.mjs` 를 더한다(§4.5 의 "측정"). 계약: `measureEntryWeights(packageDir)` 가
      `{name, bytes}[]` 를 돌려주고, 명령으로 실행하면 `./run build:lib` 의 결과(`dist-lib`)를 재서 표를 출력한다.
      vite 와 `scripts/package-info.mjs` 만 쓴다(새 의존성을 더하지 않는다). 임시 진입 파일은 `node_modules/.tmp/`
      아래에 두고 끝나면 지운다
- [x] 기준을 적는다: 위 스크립트의 열 줄, `dist-lib` 의 파일 수와 바이트, `./npm pack --dry-run` 의 파일 수 · 묶은
      크기 · 푼 크기
- [x] §2 의 조사를 다시 본다. `git grep -n PCFSoftShadowMap -- src` 가 두 파일뿐이고, `src/viewer.ts` ·
      `src/editor.ts` 에 도우미 셋의 이름이 없고, `git grep -n "sky-dome" -- e2e-tests demo` 가 0 줄이다. 다르면 §2 와
      §4 를 고치고 까닭을 적는다
- [x] `./npm view @cvprun/twin versions` 로 게시된 버전을 적는다(변경 기록에 적을 버전)
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`
      (예: `docs(plans): Add the adoption follow-up roadmap`)

구현 중 드러난 것:

- 작업 트리는 깨끗했다(자기 의존은 사용자가 되돌렸다). 잠금 파일에 없는 설치본(`node_modules/@cvprun/twin`)이 남아
  있어 `./npm prune` 으로 걷어냈다
- 기준선(`9f3023f`): format 6s · lint 9s · build 9s · pack 11s · storybook 7s · test 37s · e2e 21s, 전체 1m40s. 시험
  200 파일 · 2,793건, E2E 19건
- `scripts/entry-weight.mjs` 는 결과에 `externals`(묶은 코드가 가져오는 바깥 패키지의 경로)를 더해 돌려준다. 계약의
  `{name, bytes}` 보다 넓다. 번역 자원만 가져올 때 react-i18next 가 따라오는지를 이 값으로 본다. `--verbose` 를 주면
  경로를 모두 적는다. 경우와 한도는 같은 파일의 `ENTRY_WEIGHT_CASES` 에 둔다
- 기준 무게(vite 의 줄임, 바이트). 플랜을 쓸 때 임시 스크립트(rolldown 의 줄임)로 잰 §2.6 과 몇십 ~ 몇천 바이트
  다르다

  | 가져오는 것                        | 기준    | 바깥 패키지 |
  | ---------------------------------- | ------- | ----------- |
  | `/core` 의 스키마 여섯과 상수      | 345,632 | 1(zod)      |
  | `/core` 의 상수만                  | 345,613 | 1           |
  | `/core` 의 문서 · 기록 · 값 함수   | 349,255 | 1           |
  | `/core` 의 `defaultTwinNodes`      | 347,470 | 1           |
  | `/core` 의 `builtinTwinAssets`     | 346,599 | 1           |
  | 루트의 `twinI18n` 만               | 391,743 | 15          |
  | 루트의 `createThumbnailSession` 만 | 359,293 | 15          |
  | `/viewer` 의 `TWIN_VR_DEFAULTS` 만 | 351,416 | 15          |
  | `/viewer` 의 `TwinViewer`          | 471,244 | 16          |
  | `/editor` 의 `TwinSceneEditor`     | 527,743 | 23          |

- `dist-lib` 는 347 파일 · 4,974,867 B(JS 13개 · 1,408,417 B)다. `./npm pack --dry-run` 은 351 파일, 묶은 크기 1.4 MB,
  푼 크기 5.0 MB 다
- §2 의 조사는 그대로다. `PCFSoftShadowMap` 은 `src/lib/three-renderer.ts` 와 그 시험에만 있고, 도우미 셋의 이름은
  두 진입점 파일에 없고, `e2e-tests` · `demo` 에 `sky-dome` 이 없다
- 점검을 다시 실행했을 때 `src/editor/TwinSceneEditor.multi.test.tsx` 의 한 건이 5초 한도를 넘겨 실패했다. 이
  컴퓨터에서 다른 작업(부하 평균 14)이 함께 실행 중이었고, 그 건은 혼자 실행하면 1초, 기준선에서는 2.1초가 걸린다.
  `./check-all.sh --from test` 로 다시 실행해 통과했다(200 파일 · 2,793건, E2E 19건). 시험은 고치지 않았다
- 게시된 버전은 `0.0.0-stage` · `0.1.0` · `0.2.0` · `0.2.1` · `0.3.1` · `0.4.0` 이다. `0.1.0` 은 태그 없이 게시되었다.
  변경 기록에 어디부터 적을지는 Phase 6 에서 커밋 기록을 보고 정한다

### Phase 1. 그림자 알림

- [x] 견본을 더한다. `e2e-tests/files/make.mjs` 에 `sky.twin.json`(하늘 노드 · 바닥 노드 · 설비 하나, 하늘의
      `shadows` 는 기본값인 참)을 만드는 절을 더하고 머리 주석의 목록을 고친다.
      `./node e2e-tests/files/make.mjs` 로 만든 파일을 커밋한다. 이미 있는 파일은 바이트가 달라지지 않아야 한다
      (`git status` 로 본다). 견본은 `e2e-tests/files.ts` 의 `fixture()` · `dropFiles()` 로 연다
- [x] `e2e-tests/twin.spec.ts` 에 건을 더한다: 견본을 끌어 놓아 열고 캔버스가 그려질 때까지 기다린다
      (`canvasColors` 가 20 을 넘는다). 고치기 전에 `./build && ./e2e -g "<건 이름>"` 으로 이 건이 콘솔
      경고 때문에 실패하는 것을 먼저 본다. 실패하지 않으면 시험이 그림자 경로를 지나지 않는 것이다(해가 그림자를
      드리우는지, 그림자를 받는 물체가 있는지를 맞춘다)
- [x] `src/lib/three-renderer.ts` 를 §4.1 대로 고친다. 머리 주석에 "three 0.183 은 소프트 맵을 받으면 경고를 남기고
      같은 맵으로 바꿔 그린다" 를 한 줄로 적는다
- [x] `src/lib/three-renderer.test.ts` 의 스텁을 `PCFShadowMap: 1` 로, 건 이름과 기댓값(`type` 이 1)을 고친다
- [x] 그림이 같음을 확인한다. `node_modules/three/src/renderers/webgl/WebGLShadowMap.js` 에서 소프트 맵을 받았을 때
      바꿔 넣는 값이 `PCFShadowMap` 임을 읽고 그 줄 번호를 아래에 적는다. three 를 올려 그 대체가 사라졌으면 멈추고
      사용자에게 알린다
- [x] `e2e-tests/fixtures.ts` 에 거르는 줄을 더하지 않았음을 확인한다(`git diff --stat` 에 이 파일이 없다)
- [x] `docs/guides/origin.md` 의 "옮기며 바꾼 것" 에 그림자 맵을 한 줄로 더한다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`
      (예: `fix(canvas): Use the PCF shadow map`)

구현 중 드러난 것:

- 새 건은 `18 draws a scene with a sky and a shadow-casting sun` 이다. 고치기 전에 실행하니 `fixtures.ts` 의 끝 검사가
  `console warning: THREE.WebGLShadowMap: PCFSoftShadowMap has been deprecated. Using PCFShadowMap instead.` 한 줄로
  실패했다. 고친 뒤 통과한다
- three 0.183.2 의 `node_modules/three/src/renderers/webgl/WebGLShadowMap.js` 99 ~ 102줄이 소프트 맵을 받으면 경고를
  남기고 `this.type = PCFShadowMap` 을 넣는다(상수는 `PCFShadowMap = 1` · `PCFSoftShadowMap = 2`). 그리는 맵은 고치기
  앞뒤가 같다
- `make.mjs` 가 쓴 JSON 은 `JSON.stringify` 의 꼴이라 커밋된 견본과 줄바꿈이 다르다. 커밋된 견본은 Prettier 를 거친
  것이다. 만든 뒤 `./run format` 을 실행하면 `line.twin.json` 은 바이트가 그대로다
- 까닭을 적은 주석은 머리 주석이 아니라 값을 넣는 줄 위에 두었다(원본의 주석이 거기에 있다)
- `e2e-tests/fixtures.ts` 는 고치지 않았다
- Phase 0 에서 본 시간 초과가 전체 점검에서 다시 났다(부하 평균 18, 그 건 5.3초). 이 컴퓨터의 다른 작업이 끝나지
  않는 동안 되풀이될 일이라 `src/editor/TwinSceneEditor.multi.test.tsx` 의 `describe` 에 한도 20초를 주고 까닭을
  주석으로 적었다. 단언은 건드리지 않았다

### Phase 2. 목록 읽기를 미룬다

- [x] 포트: `src/host/host.ts` 에 `TwinListOptions` · `models.stableContentUrl` · `useScreenImages(options?)` 를
      §4.2 대로 더한다. `TwinListOptions` 를 루트 진입점에서 타입으로 낸다(포트의 다른 타입이 나가는 자리와 같다)
- [x] `src/host/hooks.ts`: `useModelContentUrl()` 이 표시가 참이면 `models.useModels` 를 부르지 않는다. 갈림은
      `feature.useModels()` 꼴로 쓰고 근거 주석("host 는 화면이 떠 있는 동안 바뀌지 않는다")을 그 자리에 둔다(함정 5).
      `useScreenImages(options?)` 는 인자를 그대로 넘기고, 묶음이 없을 때의 빈 질의는 그대로다
- [x] `src/editor/hooks/useScreenImageLibrary.ts` · `useBindingScreenImages.ts` 가 `{enabled?: boolean}` 을 받는다.
      꺼져 있고 묶음이 있을 때 값을 돌려준다(함정 4). `useScreenImageLibrary.ts` 의 "포트의 목록은 켜고 끌 수 없다"
      주석을 고친다. 지역 변수 `enabled`(묶음의 있고 없음)와 이름이 겹치지 않게 한다
- [x] `src/editor/TwinSceneEditor.tsx`: D4 의 켜짐을 넣는다. 한 번 켜지면 꺼지지 않는다. 다른 조립은 건드리지 않는다
- [x] 가짜 host · 데모 host 를 §4.2 대로 고친다. 씨앗의 새 칸 이름은 이미 있는 칸의 표기를 따른다
- [x] 시험을 더한다(견본과 렌더 도우미는 이미 있는 것을 쓴다)
  - `useModelContentUrl`: 표시가 없으면 목록이 바뀔 때 새 함수이고, 참이면 `models.useModels` 가 불리지 않고 함수가
    같다
  - `TwinViewer`: 표시가 참인 host 에서 `models.useModels` 가 한 번도 불리지 않는다. 표시가 없으면 불린다
  - `useScreenImageLibrary` · `useBindingScreenImages`: `enabled: false` 면 포트가 `{enabled: false}` 로 불리고
    `{images: undefined, phase: 'loading'}` 이 나온다. 묶음이 없으면 인자와 상관없이 `undefined` 다
  - `TwinSceneEditor`: 열었을 때 포트가 `{enabled: false}` 로만 불린다. 노드를 펼치면 `{enabled: true}` 로 불리고,
    다시 접어도 참이다
  - 가짜 host · 데모 host: `enabled: false` 면 `data` 가 `undefined` 다
  - 데모(`demo/App.test.tsx`): 뷰어 상태에서 GLB 를 놓으면 자리 표시였던 모델의 주소가 캔버스에 닿는다. 이 건이
    이미 있으면 더하지 않는다. D2 의 까닭을 지키는 시험이다
- [x] E2E 가 그대로 통과한다. 특히 화면 그림을 거는 건과 13(GLB 를 끌어 놓아 자리 표시를 채운다)을 본다. 13 이
      실패하면 데모 host 에 표시를 켠 것이다(끈다)
- [x] `docs/guides/host-port.md`: "선택 묶음" 표의 `models?` · `screenImages?` 행, "포트 항목을 부르는 L2 훅" 표의
      두 행, "twin.cvp.run 의 훅과의 대응" 을 고치고, 표시와 인자를 무시했을 때의 동작(`0.4.0` 과 같다)을 적는다
- [x] `docs/guides/api.md`: "편집기 훅" 표의 두 훅과 "직접 조립" 의 보기를 고친다. `docs/guides/origin.md` 의
      "옮기며 바꾼 것" 에 한 줄을 더한다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`
      (예: `feat(host): Defer model and image list reads`)

구현 중 드러난 것:

- 가짜 host 의 씨앗 칸은 `stableContentUrl?: boolean` 이다. 주지 않으면 `models` 에 그 칸이 없다(알리지 않은 host 와
  같다)
- `useScreenImageLibrary` 의 인자 타입을 `ScreenImageLibraryOptions` 로 이름 붙여 `/editor` 에서 낸다
  (`useBindingScreenImages` 도 같은 타입을 받는다). 포트의 `TwinListOptions` 와 꼴은 같지만 층이 다르다(L2 훅의
  인자와 포트의 인자)
- 읽기를 꺼 둔 동안 인자를 무시하는 host 가 목록을 주어도 `phase` 는 `loading` 이다. 판정을 `!reading || isLoading`
  으로 두었다. `images` 는 host 가 준 그대로 넘긴다
- 데모의 시험은 `demo/App.test.tsx` 가 아니라 `demo/host/host.test.tsx` 에 두었다. 앱 시험은 작업 화면을 대역으로
  바꿔 캔버스에 닿는 주소를 볼 수 없다. host 시험이 `useTwinModelUrls()` 를 데모 host 로 감싸, 모델을 더하면 주소
  함수가 새것이 되고 자리 표시였던 id 의 주소가 나오는지 본다
- 편집기 시험이 켜짐을 지키는지 확인했다: 켜짐을 "지금 펼친 노드가 있다" 로 바꾸면 그 건이 실패한다
- `host-port.md` 의 "twin.cvp.run 의 훅과의 대응" 에 받아 쓰는 쪽이 표시를 참으로 두는 까닭과 `enabled` 를 질의로
  넘기는 것을 적었다
- 시험 2,810건(17건 더함), E2E 20건이 통과한다. E2E 13 과 화면 그림을 거는 건은 그대로다

### Phase 3. 조립 도우미를 낸다

- [x] `src/viewer.ts` · `src/editor.ts` 에 §4.3 의 이름을 더한다. 파일의 절 주석("L3: 다 짠 화면" 등)에 맞는 자리에
      둔다
- [x] `src/index.test.ts` 에 "조립 도우미를 낸다"(`viewer.useViewerVrSettings` · `editor.useEditorSidebarWidth` ·
      `editor.ManagedScreenImageLibrary` 가 함수다)를 더한다. "이름이 겹치지 않는다" 가 그대로 통과한다
- [x] 두 훅에 시험이 없으면 더한다. 받은 값이 없으면 저장소 키(`cvp.twin.vr` · `cvp.twin.sidebarWidth`)에 남기고,
      받은 값이 있으면 저장소를 읽거나 쓰지 않는다. 사이드바는 범위 밖의 옛 값을 버린다
- [x] `src/boundary.test.ts` 의 층 규칙이 그대로 통과한다(세 파일은 조립 층에 있다). `BOUNDARY_EXCEPTIONS` 는 빈
      배열이다
- [x] `docs/guides/api.md`: "뷰어 훅" · "편집기 훅" · "편집기 조각" 표에 세 이름과 저장소 키를 적고, "직접 조립" 의
      보기가 같은 일을 손으로 하고 있으면 도우미로 바꾼다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`
      (예: `feat: Export the assembly helpers`)

구현 중 드러난 것:

- 두 훅과 `ManagedScreenImageLibrary` 에는 시험이 이미 있고 체크리스트의 경우를 모두 본다(받지 않으면 남긴다 ·
  받으면 읽지도 쓰지도 않는다 · 범위 밖의 옛 값을 버린다). 더하지 않았다
- 진입점 시험은 세 이름이 함수인지와 함께 낮은 함수 셋(`loadTwinVrSettings` · `saveTwinVrSettings` ·
  `usePersistentState`)이 루트에 없는지도 본다
- `api.md` 의 "라이브러리가 내지 않는 것" 이 이 셋을 들고 있었다. 낮은 함수 셋으로 바꿨다
- `ManagedScreenImageLibrary` 는 컴포넌트다. 슬롯(`renderLibrary`)에 그대로 넘기면 함수로 불려 훅이 부르는 쪽의
  렌더에서 실행되므로, 보기는 그리는 함수로 감싸 넘기는 꼴로 적었다(`TwinSceneEditor` 와 같다)
- 시험 2,811건, E2E 20건이 통과한다

### Phase 4. 행 타입에서 앱의 열을 던다

- [x] §2.7 의 실험을 다시 실행한다. 임시 폴더에 `src` · `demo` 를 복사해 §4.4 의 꼴로 줄이고
      `tsc -p tsconfig.app.json --noEmit` 을 실행한다. 시험 · 스토리 · 가짜 host · 데모 밖의 오류가 0 이어야 한다.
      아니면 그 열을 남기고 §4.4 와 §2.7 의 표를 고친다
- [x] `src/types/twin.ts` 를 §4.4 대로 고치고 `src/types/users.ts` 를 지운다. `TwinAsset` 과 입력 타입 · 스키마
      (`src/schemas/twin.ts`)는 건드리지 않는다
- [x] `src/types/twin.test.ts` 를 더한다: 일곱 타입의 열 집합을 컴파일 시점에 단언한다(`./build` 의 `tsc -b` 가
      본다). 실행 시점의 건은 하나만 둔다
- [x] `src/host/fake-host.ts` · `src/host/story-scene.ts` 가 자기 저장 타입을 쓴다. 가짜 host 의 공개 옵션과 동작은
      그대로다(`src/host/fake-host.test.tsx` 가 통과한다)
- [x] `demo/host/store.ts` · `actions.ts` · `demo/intake/export.ts` 가 데모의 행 타입을 쓴다. 내보내기 파일의 꼴은
      그대로다(`document-format.md` 를 고칠 일이 없다. `demo/intake` 의 시험과 E2E 13 이 통과한다)
- [x] 시험 · 스토리의 견본에서 뺀 열을 지운다(약 25 파일). 견본을 만드는 도우미가 있으면 그것만 고친다
- [x] 진입점의 공개 이름이 줄지 않았는지 본다. `./run build:lib` 뒤 `dist-lib/**/*.d.ts` 에 `UserSummary` 가 없고
      일곱 타입이 있다
- [x] `docs/guides/host-port.md` 에 "행의 꼴" 절을 더한다: 타입마다 열의 표, "host 는 더 넓은 행을 넘겨도 된다",
      열을 더할 때 고칠 곳. `docs/guides/api.md` 의 관련 설명과 `docs/guides/origin.md` 의 "옮기며 바꾼 것" 을
      고친다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`
      (예: `refactor!: Trim app columns from port rows`, 본문에 `BREAKING CHANGE:` 를 적는다)

구현 중 드러난 것:

- 실험은 임시 폴더가 아니라 작업 트리에서 했다(되돌릴 수 있다). §4.4 의 꼴로 줄이고 `tsc -b` 를 실행하니 오류가 22
  파일에서 났고 모두 시험 · 스토리 · 가짜 host · 스토리 견본 · 데모였다. 라이브러리 코드의 오류는 0 이다. §2.7 의
  표는 그대로다
- 견본의 열은 컴파일러가 가리킨 객체 리터럴에서만 지웠다(TS2353 이 가리킨 줄과 같은 리터럴의, 그 타입에서 뺀 열).
  `TwinAsset` 의 견본(`thumbnail_version` · `updated_at`)은 건드리지 않았다. 20 파일 · 131줄이다
- 가짜 host 와 데모의 저장 타입은 §4.4 를 고친 대로다. 가짜 host 의 씨앗은
  `readonly (TwinScenario & {scene_id?: string})[]` 를 받는다
- 가짜 host · 데모가 지어내던 열을 본 단언 다섯을 고쳤다: 저장 결과는 `{version}` 이고, 바인딩 수 · 표본 수 · 그림의
  형식은 보지 않는다. 포트의 동작(버전 올리기 · 충돌 · id 매기기 · 조각 순서)을 보는 단언은 그대로다
- `src/types/twin.test.ts` 의 단언이 서는지 확인했다: `TwinScreenImage` 에 선택 열 하나를 더하면 그 파일만 컴파일
  오류가 난다. 실행 시점의 건은 둘이다(일곱 타입을 고정했는지 · host 가 더 넓은 행을 넘겨도 타입이 맞는지)
- `dist-lib/**/*.d.ts` 에 `UserSummary` 가 없고 일곱 타입이 있다. 진입점의 이름은 줄지 않았다(`UserSummary` 는
  진입점이 내지 않았다)
- 데모의 `PROJECT_ID` 상수는 쓰는 곳이 없어져 지웠다. 내보내기 파일의 꼴은 그대로다(`document-format.md` 를 고치지
  않았다)
- 시험 2,814건(파일 201), E2E 20건이 통과한다

### Phase 5. 모듈 보존 빌드

- [x] `src/i18n/ns.ts` 를 만들고 §4.5 대로 `twinNs` 를 옮긴다. 진입점이 내는 이름과 값은 그대로다
      (`src/index.test.ts`)
- [x] `src/lib/twin/environment/defaults.ts` 가 빌더 둘을 직접 가져온다. `defaultTwinNodes()` 의 결과는 그대로다
      (이미 있는 시험이 통과한다. 없으면 결과를 고정하는 시험을 고치기 전에 먼저 더한다)
- [x] `src/boundary.test.ts` 에 §4.5 의 "소스" 네 가지를 더한다. 순환이 이미 있으면 푼다. 풀 수 없으면 멈추고
      사용자에게 알린다(예외 목록으로 넘기지 않는다)
- [x] `vite.lib.config.ts` 를 §4.5 대로 고치고 `chunkFileNames` 를 지운다. 머리 주석에 "모듈을 보존한다. 소비자가
      쓰는 모듈만 남긴다" 를 적는다
- [x] `./run build:lib` 의 결과를 본다: 진입점 넷이 같은 자리에 있고, `chunks/` · `_virtual/` · `node_modules/` 폴더가
      없고, 선언 파일이 JS 옆에 놓인다. 파일 수와 바이트를 적는다
- [x] `./node scripts/entry-weight.mjs` 로 다시 재서 Phase 0 의 기준과 나란히 적는다. `defaultTwinNodes` 의 한도를
      잰 값의 1.5배(백의 자리에서 올림)로 정해 §4.5 의 표에 적는다
- [x] `scripts/pack-smoke-browser.mjs` 를 더한다(§4.5 의 "tarball"). 계약: 기본 내보내기가 `{root, smoke}` 를 받는
      비동기 함수이고 실패는 던진다. 포트는 `packageInfo(root).previewPort` 만 쓴다. 페이지는 `smoke` 아래의 새
      폴더에 쓰고 vite 의 `build()` · `preview()` 와 `@playwright/test` 의 Chromium 으로 연다. 페이지는 결과를
      `window` 의 한 값에 남기고 스크립트가 그 값을 기다린다. 캔버스의 조립은 `docs/guides/api.md` 의 "캔버스만
      쓰기" 를 따른다
- [x] `./run pack:check` 가 통과한다(publint · attw · tarball 목록 · 가져오는 패키지 · 스모크 빌드 · 새 훅).
      `package.json` 의 `config.smokeChunkSizeWarningLimit` 은 바꾸지 않는다. 넘으면 까닭을 찾는다
- [x] 훅이 실제로 지키는지 본다. 한도 하나를 임시로 1 B 로 낮춰 `pack:check` 가 실패하는 것을 보고 되돌린다
- [x] `./npm pack --dry-run` 의 파일 수 · 묶은 크기 · 푼 크기를 기준과 나란히 적는다
- [x] 문서: `docs/guides/publishing.md` 의 "빌드" 1번(조각 → 모듈 보존)과 "점검" 표(새 훅), `docs/guides/api.md` 의
      "진입점"(일부만 가져올 때의 무게와 `sideEffects`), `README.md` 의 해당 줄을 고친다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`
      (예: `build: Preserve modules in the library build`)

구현 중 드러난 것:

- `defaultTwinNodes()` 의 결과를 고정하는 시험(`src/lib/twin/environment/defaults.test.ts`)을 고치기 전에 더해 통과를
  본 뒤 고쳤다. 두 빌더가 레지스트리의 것과 같은 객체인지도 본다
- `defaultParams` 가 레지스트리 모듈에 있어 `src/lib/twin/parametric/default-params.ts` 로 뗐다. 레지스트리가 다시
  내므로 가져오는 자리는 그대로다
- 소스 가드를 먼저 쓰고 실패를 봤다: 문구 묶음이 `useTwinI18n.ts` 를 거쳐 `react-i18next` 에 닿았고, 첫 노드의 닫힘에
  레지스트리가 있었다. 스키마는 처음부터 빌더에 닿지 않았다. 정적 가져오기의 순환은 없다. 첫 노드의 닫힘에 남는
  빌더 폴더의 파일은 하늘 · 지면과 빌더들이 함께 쓰는 `shared.ts` 셋이다
- `dist-lib`: 951 파일 · 5,084,169 B(JS 314개 · 1,484,158 B). 앞은 347 파일 · 4,974,867 B(JS 13개 · 1,408,417 B)다.
  진입점 넷은 같은 자리에 있고 `chunks/` · `_virtual/` · `node_modules/` 가 없다. 선언 파일은 JS 옆에 놓인다(문구
  JSON 의 모듈 `i18n/locales/*.json.js` 둘은 선언이 없다. 앞에서도 선언은 `tsc` 가 따로 만들었다)
- `npm pack --dry-run`: 955 파일 · 묶은 크기 1.5 MB · 푼 크기 5.1 MB. 앞은 351 파일 · 1.4 MB · 5.0 MB 다
- 다시 잰 무게(B, 앞 → 뒤): 스키마 여섯과 상수 345,632 → 3,041 · 상수만 345,613 → 56 · 문서 · 기록 · 값 349,255 →
  3,634 · `defaultTwinNodes` 347,470 → 13,368 · `builtinTwinAssets` 346,599 → 343,528 · `twinI18n` 391,743 →
  40,404(바깥 패키지 15 → 0) · `createThumbnailSession` 359,293 → 350,468 · `TWIN_VR_DEFAULTS` 351,416 → 81 ·
  `TwinViewer` 471,244 → 468,135 · `TwinSceneEditor` 527,743 → 527,824
- `defaultTwinNodes` 의 한도는 13,368 × 1.5 = 20,052 를 올려 21,000 B 로 정했다
- 훅의 페이지를 쓰며 드러난 것 둘. 첫째, 데모와 같은 CSP 에서는 zod 가 eval 을 떠보는 것이 위반으로 남는다. 받아
  쓰는 쪽이 하는 대로 페이지가 처음에 `z.config({jitless: true})` 를 부른다(`publishing.md` 의 "소비자가 갖출 것").
  둘째, 루트를 이름 공간째로 정적으로 가져오면(`import * as`) 번들러가 "카탈로그 썸네일 모듈을 늦게 읽는 것이
  소용없다" 고 알린다. 루트가 그 모듈을 정적으로 다시 내기 때문이고 `0.4.0` 의 빌드에서도 같다. 이름을 골라 가져오면
  나지 않는다(루트의 `TwinCanvas` · `TwinHostProvider` 와 `/editor` 의 `TwinSceneEditor` 로 확인했다). 페이지는 앞의
  스모크처럼 진입점을 늦게 읽는다
- 훅이 지키는지 확인했다: `twinI18n` 의 한도를 1 B 로 낮추면 `pack:check` 가 "묶음 무게: … 한도 1 B 를 넘는다" 로
  실패한다. 되돌렸다
- `config.smokeChunkSizeWarningLimit` 은 바꾸지 않았고 스모크 빌드에 경고가 없다
- `publishing.md` 에 "묶음 무게" 절을 더했다(두 겹의 가드 · 잰 값과 한도의 표 · 한도를 올릴 때). 같은 문서의 은어
  둘("돌린다" · "돈")을 고쳤다
- 시험 2,824건(파일 202), E2E 20건이 통과한다. 전체 점검은 1m55s 다(tarball 단계 12s → 14s)

### Phase 6. 문서 정정과 변경 기록

- [x] `docs/guides/origin.md` 의 두 문장을 §4.6 대로 고친다. 발자국의 수를 다시 세고, 센 방법과 수를 아래에 적는다
- [x] `CHANGELOG.md` 를 영어로 쓴다(D11). `0.5.0` 절은 Phase 1 ~ 5 의 커밋에서, 앞 버전은 태그 사이의 커밋에서
      적는다. `0.5.0` 의 "Upgrade notes" 는 §4.7 의 여섯이다. `0.4.0` · `0.3.1` 의 호환이 어긋나는 변경(`357529e` ·
      `61cd705`)에도 같은 절을 둔다. 날짜 자리는 `0.5.0` 만 비워 둔다
- [x] `src/core.test.ts` 에 변경 기록의 버전 검사를 더한다(§4.6, 함정 9)
- [x] `docs/guides/publishing.md` 의 "게시" 를 고친다: 변경 기록 쓰기를 첫 단계로, 버전을 올릴 세 곳
      (`package.json` · `src/core.ts` 의 `VERSION` · `package-lock.json`)을 한 단계로 적는다
- [x] `README.md` · `README.ko.md` 에 변경 기록의 링크를 더한다. `CLAUDE.md` 의 "글" 에 "`CHANGELOG.md` 는 영어로
      쓰고, 버전을 올리면 그 버전의 절을 쓴다" 를 더한다
- [x] tarball 에 `CHANGELOG.md` 가 들어가지 않고 `pack:check` 의 목록 검사가 통과한다
- [x] 공개 저장소 점검: `git grep -n -i -E "/home/|/api/|app\.cvp\.run/docs" -- . ':!docs/plans'` 에 이 플랜이 더한
      줄이 없다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`
      (예: `docs: Add the changelog and correct origin notes`)

구현 중 드러난 것:

- 발자국을 이 저장소에서 다시 셌다. `f91199f` 의 앞 커밋(`efec95c`)을 임시 작업 트리로 꺼내 그때의
  `builtinTwinAssets()` 가 낸 `bbox` 를 적고, 지금의 것과 slug 로 맞춰 `w` · `h` · `d` 의 가장 큰 차이를 쟀다. 두 쪽
  모두 113종이고 76종이 다르다(0.05 m 이하 61 · 0.05 ~ 0.5 m 14 · 그보다 큰 것 1: `skyline-backdrop` 13.231 m). 받아
  쓰는 쪽이 센 수와 같다. 임시 작업 트리는 지웠다
- 발자국이 달라진 것은 원본의 카탈로그에 견준 것이다. 다듬은 커밋은 첫 게시(`0.1.0`)보다 앞이라 게시된 버전
  사이에는 달라진 것이 없다. 변경 기록에는 `0.5.0` 의 문서 정정으로만 적었다
- 원본 편집기 페이지의 떠나기 확인은 `beforeunload` 뿐이다(페이지 안의 이동은 `navigate` 를 곧바로 부른다). 받아 쓰는
  쪽의 이력에서 확인했다
- 변경 기록은 `0.1.0` 부터 적었다. npm 에 기록된 커밋(`gitHead`)으로 버전마다의 범위를 정했다: `0.1.0` 은 `d48c6fd`,
  `0.2.0` 은 `ce2c572`, `0.2.1` 은 `c371bdc`, `0.3.1` 은 `8c4bbb5`, `0.4.0` 은 `5e0cc54` 다. `0.2.0` · `0.2.1` 은 CI 만
  바뀌어 패키지의 내용이 `0.1.0` 과 같다(푼 크기가 43 B 다르다. 버전 글자다). `0.0.0-stage` 는 자리를 잡으려 낸
  것이라 적지 않았다. `0.3.0` 은 게시되지 않았다
- 묶음 무게는 "Fixed" 에 적었다(일부만 가져와도 전부가 남던 것을 고친 것이다). 빌드 결과의 꼴은 "Upgrade notes" 의
  여섯째다
- 내지 않은 버전의 머리는 날짜 자리에 `unreleased` 를 둔다. `src/core.test.ts` 는 `package.json` 의 버전 절이 날짜와
  함께 있는지, 새 버전이 위에 있는지, 날짜가 없는 절이 맨 위 하나뿐인지 본다. Phase 7 에서 버전을 올리고 날짜를
  적지 않으면 실패한다
- `CHANGELOG.md` 는 tarball 에 들어가지 않는다(`npm pack --dry-run` 의 파일 수가 955 로 같다). 공개 저장소 점검의
  `git grep` 은 한 줄도 내지 않는다
- 시험 2,826건, E2E 20건이 통과한다

### Phase 7. 버전 `0.5.0` 과 전체 검증

- [x] 버전을 올린다: `package.json` 의 `version` · `src/core.ts` 의 `VERSION` · `package-lock.json` 의 두 줄.
      `CHANGELOG.md` 의 `0.5.0` 절에 날짜를 적는다. `src/core.test.ts` 의 두 건이 통과한다
- [x] `env -u DISPLAY ./check-all.sh` 의 모든 단계가 통과한다
- [x] 시험 출력의 콘솔 블록과 미처리 오류가 0 이다(`env -u AI_AGENT -u CLAUDECODE NO_COLOR=1 ./test run`)
- [x] 시험 수를 Phase 0 의 기준과 견줘 적는다(더한 것 · 지운 것). E2E 는 기준보다 한 건 많다
- [x] §2.2 의 여덟 가지를 하나씩 닫는다. 표로 적는다: 무엇으로 확인했는지(시험 이름 · 명령)와 결과
- [x] `./node scripts/entry-weight.mjs` 의 마지막 값을 §2.6 의 표와 나란히 적는다
- [x] `BOUNDARY_EXCEPTIONS`(`scripts/boundary-exceptions.mjs`)가 비어 있다
- [x] §2.9 의 공용 파일이 바뀌지 않았다. 아래 명령의 출력이 비어 있다

  ```sh
  git diff --stat 5e0cc54 -- check-all.sh .github scripts/build-lib.mjs scripts/package-info.mjs scripts/pack-check.mjs
  ```

- [x] tarball 확인: `./npm pack` 한 `0.5.0` 을 임시 폴더에 풀어, `/core` 의 `defaultTwinNodes` · `twinDocumentSchema`,
      `/viewer` 의 `useViewerVrSettings`, `/editor` 의 `useEditorSidebarWidth` · `ManagedScreenImageLibrary`, 루트의
      `TwinListOptions`(타입)를 쓰는 한 파일이 `tsc`(`skipLibCheck: false`)를 통과한다. `TwinScene` 의 `project_id`
      를 읽는 파일은 실패한다
- [x] 이 파일의 상태 줄을 "구현 완료(push 대기)" 로 바꾸고 §7 을 사용자에게 넘긴다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`
      (예: `chore: Bump version to 0.5.0`)

구현 중 드러난 것:

- 버전을 네 곳에서 올렸다: `package.json` · `src/core.ts` 의 `VERSION` · `package-lock.json` 의 두 줄 · 변경 기록의
  날짜(`unreleased` → `2026-12-15`). `src/core.test.ts` 5건이 통과한다
- 전체 점검의 첫 실행은 E2E 15번(카탈로그 썸네일)이 빈 씬을 여는 5초 기다림에서 실패했다. 같은 컴퓨터에서 다른
  저장소의 점검이 함께 실행되어 부하 평균이 33 ~ 36 이었다. 그 건만 세 번 되풀이하면 모두 통과하고(건마다 17 ~ 19초),
  부하가 내려간 뒤 다시 실행한 전체 점검은 모든 단계가 통과한다. 시험은 고치지 않았다
- 시험 출력: `stderr |` · `stdout |` 블록 0, 미처리 오류 0
- 시험 수: 파일 200 · 2,793건 → 파일 202 · 2,826건(+33). Phase 2 가 17건, Phase 3 이 1건, Phase 4 가 3건(새 파일
  `src/types/twin.test.ts` 와 가짜 host 1건), Phase 5 가 10건(새 파일 `src/lib/twin/environment/defaults.test.ts` 4건 ·
  `src/boundary.test.ts` 6건), Phase 6 이 2건을 더했다. 지운 건은 없다(Phase 1 이 그림자 맵의 한 건을 이름과 기대값만
  바꿨다). E2E 는 19건 → 20건이다(18번)
- 여덟 가지를 닫는다

  | #   | 확인한 것                                                                                                                                                                                        | 결과                                                             |
  | --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
  | F1  | E2E `18 draws a scene with a sky and a shadow-casting sun`(콘솔의 경고가 0 이어야 통과한다) · `src/lib/three-renderer.test.ts`                                                                   | 통과. 고치기 전의 코드에서는 E2E 18번이 그 알림으로 실패했다     |
  | F2  | `src/viewer/TwinViewer.test.tsx` 의 "주소가 목록과 무관하다고 알린 host 에서는 모델 목록을 한 번도 읽지 않는다" · `src/host/hooks.test.tsx` 의 "…목록을 읽지 않고, 목록이 바뀌어도 같은 함수다"  | 통과. 알리지 않은 host 는 앞과 같이 읽는다                       |
  | F3  | `src/editor/TwinSceneEditor.test.tsx` 의 "열었을 때는 읽지 않고, 노드를 처음 펼칠 때 읽기 시작해 다시 접어도 끄지 않는다" · `useBindingScreenImages.test.tsx` · `useScreenImageLibrary.test.tsx` | 통과. 켜는 조건을 "지금 펼친 노드가 있다" 로 바꾸면 실패한다     |
  | F4  | `src/index.test.ts` 의 "조립 도우미를 낸다" · tarball 을 쓰는 파일의 `tsc`                                                                                                                       | 통과                                                             |
  | F5  | `src/boundary.test.ts` 의 "bundle weight" 6건 · `pack:check` 의 묶음 무게와 브라우저 단계 · `./node scripts/entry-weight.mjs`                                                                    | 통과. 한도를 1 B 로 낮추면 `pack:check` 가 실패한다              |
  | F6  | `docs/guides/origin.md` 의 두 문장. 발자국은 이 저장소에서 다시 셌다(Phase 6)                                                                                                                    | 고쳤다                                                           |
  | F7  | `src/types/twin.test.ts` 2건 · tarball 에서 `TwinScene` 의 `project_id` 를 읽는 파일의 `tsc` · `dist-lib` 의 선언                                                                                | 통과. 그 파일은 TS2339 로 실패하고, 선언에 `UserSummary` 가 없다 |
  | F8  | `CHANGELOG.md`(`0.1.0` 부터) · `src/core.test.ts` 의 "CHANGELOG.md" 2건                                                                                                                          | 통과. 버전을 올리고 그 절에 날짜를 적지 않으면 실패한다          |

- 묶음 무게의 마지막 값(B). 앞의 두 열은 §2.6 에서 플랜을 쓰며 잰 것이다

  | 가져오는 것                        | §2.6 의 "지금" | §2.6 의 "모듈 보존" | 마지막  |
  | ---------------------------------- | -------------- | ------------------- | ------- |
  | `/core` 의 스키마 여섯과 상수      | 345,650        | 3,059               | 3,041   |
  | `/core` 의 상수만                  | 345,631        | 42                  | 56      |
  | `/core` 의 문서 · 기록 · 값 함수   | 349,273        | 3,620               | 3,634   |
  | `/core` 의 `defaultTwinNodes`      | 347,488        | 344,366             | 13,368  |
  | `/core` 의 `builtinTwinAssets`     | 346,617        | 343,483             | 343,528 |
  | 루트의 `twinI18n` 만               | 392,017        | 40,412              | 40,404  |
  | 루트의 `createThumbnailSession` 만 | 357,518        | 348,386             | 350,468 |
  | `/viewer` 의 `TWIN_VR_DEFAULTS` 만 | 351,690        | 67                  | 81      |
  | `/viewer` 의 `TwinViewer`          | 475,124        | 472,023             | 468,135 |
  | `/editor` 의 `TwinSceneEditor`     | 536,022        | 535,794             | 527,824 |

  `defaultTwinNodes` 는 모듈 보존만으로는 줄지 않던 것을 빌더 둘을 곧바로 가져오게 해 줄였다. 문구만 가져온 묶음이
  함께 가져오는 바깥 패키지는 0개다

- `BOUNDARY_EXCEPTIONS` 는 빈 배열이다. 공용 파일의 `git diff --stat 5e0cc54 -- …` 는 비어 있다
- tarball: `./npm pack` 이 `cvprun-twin-0.5.0.tgz` 를 낸다(955 파일 · 묶은 크기 1.5 MB · 푼 크기 5.1 MB, `chunks/` 없음).
  임시 폴더에 풀어 확인했다. 네 진입점의 이름을 쓰는 파일은 `tsc`(`skipLibCheck: false`)를 통과하고, `TwinScene` 의
  `project_id` 를 읽는 파일은 `TS2339: Property 'project_id' does not exist on type 'TwinScene'` 로 실패한다. Node 로
  `/core` 를 읽으면 `VERSION` 이 `0.5.0` 이고 `defaultTwinNodes()` 가 하늘 · 지면 노드 둘을 낸다
- 시험 2,826건, E2E 20건이 통과한다

## 7. 사용자 실행

| #   | 할 일                                                                                                                                                                 |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M0  | Phase 0 앞에, 작업 트리의 `package.json` · `package-lock.json` 변경(자기 의존)을 버릴지 정한다. 버린다면 `git restore package.json package-lock.json` 이다            |
| M1  | `git push origin main`. GitHub Actions 의 `ci` 가 통과하는지 본다                                                                                                     |
| M2  | `git tag 0.5.0 && git push origin 0.5.0`(`v` 를 붙이지 않는다). `publish` 워크플로와 npm 의 `@cvprun/twin@0.5.0` · 출처 증명을 확인한다                               |
| M3  | 배포된 데모에서 하늘이 있는 씬을 열어 콘솔에 그림자 알림이 없는지, 견본 열기 · 편집 · 화면 그림 걸기 · 내보내기가 되는지 본다                                         |
| M4  | twin.cvp.run 을 `0.5.0` 으로 올린다. 할 일은 `CHANGELOG.md` 의 `0.5.0` 절(§4.7)이다. 빌드한 앱을 브라우저에서 실행하는 그쪽의 시험이 모듈 보존 빌드의 마지막 확인이다 |

## 8. 범위 밖 · 뒤에 할 일

- 받아 쓰는 쪽의 일(§4.7). 그 저장소의 플랜으로 한다
- 다른 목록(`useAssets` · `useScenarios` · `useRecordings`)에 `enabled` 를 더하는 일(D5)
- 포트의 행 타입을 host 가 정하게 하는 제네릭 포트(D7). 직접 조립한 화면이 L2 훅이 돌려준 행에서 앱의 열을 읽어야
  하는 일이 늘면 검토한다
- 썸네일 굽기를 별도 진입점(`/thumbnail`)으로 떼는 일. 모듈을 보존해도 `createThumbnailSession` 은 빌더 전체가
  필요하다(§2.6)
- `zod` 를 피어 의존으로 옮길지 여부(앞 플랜에서 넘어온 것)
- host 가 마운트 중에 바뀐 것을 개발 모드에서 알리는 검사(앞 플랜에서 넘어온 것)
- controlled 분할 로드맵의 남은 세 항목(편집기 줄 수 목표 · 브라우저 확인 · WebXR 기기 확인)
