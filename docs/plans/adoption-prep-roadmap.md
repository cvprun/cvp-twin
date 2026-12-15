# 앱 적용 준비 로드맵

> **상태: 구현 완료(push 대기) (2026-12-15). 사용자 실행(§7) 대기.**

원본 앱(twin.cvp.run)이 `@cvprun/twin` 을 받아 쓰고 자기 사본을 지우기 전에, 라이브러리가 먼저 바꿔 둘 것을 한다.
앱에 남는 화면이 쓰는 것을 공개 진입점에 내고, `core` 에 섞여 있는 앱의 REST 계약과 시드 SQL 을 덜어 내고, 범위
(프로젝트)마다 만든 host 를 계약으로 받는다. 호환되지 않는 변경이 있어 버전은 `0.4.0` 이 된다. 이 플랜은 저장소를
**push 직전**까지 만들고 멈춘다.

앱 쪽 준비(공유 타입을 같은 선으로 가르기 · 지울 폴더에 섞인 앱 코드 꺼내기)는 twin.cvp.run 의 "디지털 트윈
라이브러리 적용 준비 로드맵" 이 맡는다. 두 플랜은 §4.2 의 목록을 같은 선으로 쓴다. 앱이 패키지를 설치하고 사본을
지우는 일(교체)은 `0.4.0` 게시 뒤의 다음 플랜이다.

## 1. 요구 사항 (사용자 결정, 2026-12-15)

| 항목      | 결정                                                                                                                                                                                             |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 목표      | (원문) "@../cvp-twin/ 를 라이브러리로 적용하기 위해 양측 모두 적용해야할 전 작업이 있는가? 구조적으로 더욱 깔끔해지는 방향으로 추천해줘". 추천을 받은 뒤 (원문) "플랜을 작성해줘"                |
| 범위      | **전 작업까지.** 라이브러리 변경을 push 직전까지 만든다. 교체(앱이 패키지를 설치하고 사본을 지우는 일)는 게시 뒤의 다음 플랜이다                                                                 |
| 플랜 구성 | **저장소마다 하나.** 이 파일은 라이브러리의 몫이고, 앱의 몫은 앱 저장소의 플랜이다                                                                                                               |
| core 범위 | **계약 40개 + 시드 SQL.** 라이브러리와 데모가 쓰지 않는 REST 계약 타입 22 · 스키마 18 과 `renderParametricSeedSql` 을 뺀다. 앱이 같은 선으로 갈라 가진다. 호환되지 않는 변경이라 `0.4.0` 이 된다 |

## 2. 배경 (현황 조사)

### 2.1 기준

| 항목    | 값 (2026-12-15)                                                                                              |
| ------- | ------------------------------------------------------------------------------------------------------------ |
| 커밋    | `8c4bbb5`(`chore: Bump version to 0.3.1`). 작업 트리가 깨끗하고 `main` 은 `origin/main` 과 같다              |
| 태그    | `0.2.0` · `0.2.1` · `0.3.1`                                                                                  |
| 진입점  | `@cvprun/twin` · `/core` · `/editor` · `/viewer`(`package.json` 의 `exports`)                                |
| 소비자  | 같은 작업 공간의 앱 가운데 `@cvprun/*` 를 의존으로 둔 곳이 없다. 호환되지 않는 변경의 비용이 지금 가장 낮다  |
| 원본 앱 | 이식 기준 커밋(`a9f092f`) 뒤로 옮긴 코드가 바뀌지 않았다. 타입 · 스키마 파일은 가져오기 경로와 주석만 다르다 |
| 시험    | 199 파일 · 2,798건(`src/` · `demo/`), E2E 19건(Phase 0 에서 쟀다)                                            |

### 2.2 앱에 남는 화면이 쓰는데 공개 진입점에 없는 것

원본 앱은 씬 목록 · 만들기 · 설정 화면과 관리자 화면을 그대로 둔다([이식 기준](../guides/origin.md) 의 "옮기지 않은
것"). 그 화면이 지금 라이브러리로 옮겨 온 모듈에서 가져오는 이름 가운데 둘이 공개 진입점에 없다.

| 이름                                            | 있는 곳                                | 앱에서 쓰는 곳                                                             | 비고                                                                                    |
| ----------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `defaultTwinNodes()`                            | `src/lib/twin/environment/defaults.ts` | 씬 만들기 화면이 첫 문서(하늘 · 지면 노드)를 만든다                        | `document` · `parametric` 만 가져온다(React · three · DOM 없음)                         |
| `createThumbnailSession()` · `ThumbnailSession` | `src/lib/twin/asset-thumbnail.ts`      | 관리자 화면이 카탈로그 썸네일을 구워 서버에 올린다(host 포트의 썸네일 1단) | `three` 를 `import()` 로 받는다. 라이브러리 안에서는 `asset-thumbnail-cache.ts` 가 쓴다 |

그 밖에 앱에 남는 코드가 쓰는 이름(`serializeTwinDocument` · `mergeSnapshot` · `encodeSegment` · `decodeSegment` ·
`TwinSample`)은 이미 `core` 에 있다. 이 둘이 없으면 앱은 `environment` · `asset-thumbnail` 과 그 밑(빌더 · 재질 ·
로더)을 사본으로 계속 들어야 한다.

### 2.3 `core` 가 내는데 라이브러리가 쓰지 않는 것

`src/core.ts` 는 `src/types/twin.ts`(69 이름) · `src/schemas/twin.ts`(34 이름)를 `export *` 로 통째로 낸다. 추출할 때
"형식 대조를 쉽게 하려고 파일을 가르지 않는다" 고 정했기 때문이다. 이름마다 쓰는 파일을 세면 아래와 같다(`src/` 의
시험 · 스토리 · 가짜 host 를 뺀 코드와 `demo/` 에서 단어로 찾았다).

- **40개(타입 22 · 스키마 18)는 쓰는 곳이 0 이다.** 목록은 §4.2 에 있다. 원본 앱에서는 서버(요청 검사 · 한도)와
  목록 · 만들기 화면만 쓴다: 목록의 쪽 · 정렬, 씬 만들기 · 고치기 입력, 올리기(멀티파트) 서명, 쓰기 속도 한도, 보존
  일수, 관리자의 썸네일 상태. 시험이 쓰는 것은 둘이다(`twinValuesWriteSchema` · `twinDocumentSaveSchema`,
  `src/schemas/twin.test.ts`)
- 쓰는 곳이 0 이어도 남기는 이름이 있다. 쓰이는 타입 · 스키마를 이루는 것이다: `TwinScene`(`TwinSceneDetail` 의
  바탕) · `TWIN_NODE_ID_MAX` 등 넷(바인딩 스키마의 한도) · `TwinValueRejectReason`(`TwinValuesWriteResult` 의 칸) ·
  `TwinAssetAnimSlot`(`TwinAsset` 의 칸) 등
- `renderParametricSeedSql`(`src/lib/twin/parametric/seed.ts`)은 `INSERT INTO twin_assets (…) ON CONFLICT …` 를
  만든다. 원본 앱의 D1 표의 이름과 열이다. 쓰는 곳은 `src/core.ts` 의 내보내기와 `seed.test.ts` 둘뿐이다
- `thumbnailTargets` · `TwinThumbnailRow`(`asset-thumbnail.ts`)는 관리자 화면의 상태 표(`TwinAssetThumbnailStatus`)에서
  구울 대상을 고른다. 라이브러리 안에서 쓰는 곳은 시험뿐이다
- `src/schemas/common.ts` 의 `intQuery` · `slugInputSchema` 는 빼는 스키마만 쓰고, `csvQuery` · `hexColorSchema` 는 쓰는
  곳이 없다. 남는 스키마가 쓰는 것은 `nameSchema` · `uuidSchema` 다

그대로 두면 앱의 서버가 쓰기 속도 한도나 요청 스키마를 공개 UI 패키지에서 가져오게 되어, 한도 하나를 바꾸는 데
라이브러리 게시가 필요해진다.

### 2.4 `export *` 가 가린 이름

`src/core.ts` 는 `export *` 뒤에 같은 이름을 다른 모듈에서 명시해 다시 낸다. 명시한 쪽이 이긴다.

| 이름                  | `export *` 쪽                                                       | 명시한 쪽(공개되는 것)                 | 문제                                                                                                                                                    |
| --------------------- | ------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TwinDocument`        | `types/twin.ts` 의 느슨한 꼴(`{version, units?, nodes: unknown[]}`) | `lib/twin/document.ts` 의 엄격한 v2 꼴 | `TwinSceneDetail.document` 의 타입이 느슨한 꼴인데 공개 진입점에서 그 이름을 가져올 수 없다. 문서의 구조만 보는 쪽(서버)은 이 타입을 이름으로 써야 한다 |
| `EMPTY_TWIN_DOCUMENT` | `types/twin.ts`                                                     | `lib/twin/document.ts`                 | 값이 같다. 느슨한 쪽을 가져오는 곳이 라이브러리에 없다(가짜 host 는 `lib/twin/document` 의 것을 쓴다)                                                   |
| `TwinScenarioSpec`    | `schemas/twin.ts` 의 `z.output`                                     | `lib/twin/simulation.ts`               | 스키마 쪽을 가져오는 곳이 라이브러리에도 원본 앱에도 없다                                                                                               |

느슨한 `TwinDocument` 를 `@/types/twin` 에서 가져오는 곳은 `src/schemas/twin.ts` 하나이고, 그것은 빼는 타입
(`TwinSceneCreateInput`)이 쓴다. `src/index.test.ts` 는 `core` · `editor` · `viewer` 사이의 겹침만 본다. `core` 안의
가림은 보는 시험이 없다.

### 2.5 host 의 범위

포트의 보통 함수 여섯은 씬 · 모델 · 이미지 · 기록의 id 만 받는다: `modelContentUrl` · `screenImages.imageUrl` ·
`thumbnail.save` · `recordings.putSegment` · `getSegment` · `finalize`. 주소가 프로젝트마다 갈리는 host(원본 앱)는
프로젝트 id 를 알아야 하는데, 보통 함수는 훅을 부를 수 없다(`use…` 항목은 훅이라 라우터에서 읽을 수 있다).

문서는 host 를 "모듈 상수" 로 두라고만 한다(`docs/guides/host-port.md` 56 · 170행 · `docs/guides/api.md` 480행 ·
`README.md` 49 · 75행 · `README.ko.md` 46 · 72행 · `src/host/HostProvider.tsx` 7행 · `src/host/host.ts` 28행). 코드가
실제로 기대는 것은 그보다 좁다(`src/host/hooks.ts`).

- 훅 순서: 선택 묶음의 있고 없음에 따라 다른 훅을 부른다("host 는 화면이 떠 있는 동안 바뀌지 않으므로")
- 함수 꺼내기: `useHostFunctions` 가 렌더 중에 `host.assetModelUrl` 처럼 메서드를 떼어 낸다. `this` 없이 불린다
- 정체성: host 객체에 걸린 메모는 `useModelContentUrl` 의 `useMemo(…, [host, models])` 하나다. host 가 렌더마다 새
  객체면 주소 함수가 렌더마다 바뀌어 캔버스가 모델 주소를 다시 묻는다

범위마다 한 번 만든 host 를 `useMemo` 로 들고 범위가 바뀔 때 다시 마운트하면 지금 코드 그대로 동작한다. 계약과 시험에
없을 뿐이다.

### 2.6 함정

- **core 경계**: `src/core.ts` 에서 닿는 모듈은 React · three · DOM 전역을 쓰지 않는다(`src/boundary.test.ts`).
  `defaultTwinNodes` 는 묶음(`environment/index.ts`)이 아니라 `environment/defaults.ts` 에서 직접 가져온다. 묶음이
  다시 내는 다른 파일까지 core 검사에 끌어들이지 않는다
- **조각 크기**: 썸네일 세션을 루트 진입점에 정적으로 내도 쓰지 않는 소비자의 번들에는 들지 않는다(`sideEffects` 는
  CSS 뿐이다). `./run pack:check` 의 스모크가 조각 크기 한도(`config.smokeChunkSizeWarningLimit`)를 본다
- **시험 수가 준다**: 뺀 코드의 시험만 준다(스키마 3 · 시드 SQL 2 · `thumbnailTargets` 3). 새로 더하는 시험과 함께 Phase
  마다 수를 적는다
- **데모는 바뀌지 않는다**: `demo/` 는 공개 진입점만 가져오고 빼는 이름을 쓰지 않는다. `demo/` · `e2e-tests/` 에 변경이
  생기면 무언가를 잘못 뺀 것이다
- **행의 출처**: `seed.ts` 의 `AUTHOR` · `SOURCE_URL` 은 카탈로그 행의 값이라 SQL 을 지워도 남는다
- **선언 파일**: 이름을 빼면 `dist-lib/core.d.ts` 에서 사라진다. publint · attw 는 그대로 통과해야 한다
- **공개 저장소**: 원본 앱의 경로 · API 주소 · 개인 이름을 적지 않는다. 앱의 모듈 이름은 [이식 기준](../guides/origin.md)
  이 이미 적는 만큼만 쓴다

## 3. 결정 사항

| #   | 결정                                                                                                                                                                                                                                                     | 이유                                                                                                                                                               |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | `types/twin.ts` · `schemas/twin.ts` 에 남기는 기준: `src/`(시험 · 스토리 · 가짜 host 제외)나 `demo/` 가 쓰는 것과, 그렇게 쓰이는 타입 · 스키마를 이루는 것. 그 밖은 뺀다                                                                                 | 라이브러리가 쓰지 않는 이름은 라이브러리가 지킬 수 없다. 기준이 코드에서 다시 계산된다                                                                             |
| D2  | 빼는 것은 지운다. 다른 진입점(`/contract` 등)으로 옮기지 않는다                                                                                                                                                                                          | REST 계약은 서버를 가진 쪽의 것이다. 원본 앱이 자기 저장소에 같은 선으로 갈라 가진다                                                                               |
| D3  | `renderParametricSeedSql` 을 지우고 행(`builtinTwinAsset` · `builtinTwinAssets`)만 낸다                                                                                                                                                                  | 표의 이름 · 열 · 충돌 처리는 표를 가진 쪽이 정한다. 라이브러리는 무엇을 넣을지만 안다                                                                              |
| D4  | 가린 이름을 없앤다. 느슨한 문서 타입은 `TwinDocumentJson` 으로 이름을 바꾸고, `types/twin.ts` 의 `EMPTY_TWIN_DOCUMENT` 와 `schemas/twin.ts` 의 `TwinScenarioSpec` 은 지운다. `src/core.test.ts` 가 `export *` 의 이름과 명시한 이름이 겹치지 않는지 본다 | 이미 있는 `TwinScenarioSpecJson`(저장된 느슨한 꼴)과 같은 이름 규칙이다. 가림은 조용히 일어나므로 시험으로 막는다                                                  |
| D5  | `twinChannelValueSchema` 를 더해 낸다(지금의 내부 `scalarValue`)                                                                                                                                                                                         | host 의 쓰기 요청 스키마가 채널 값의 규칙(글자 256자)을 다시 적지 않는다                                                                                           |
| D6  | `defaultTwinNodes` 는 `core`, 썸네일 세션(`createThumbnailSession` · `ThumbnailSession`)은 루트 진입점에 낸다. `thumbnailTargets` · `TwinThumbnailRow` 는 내지 않고 지운다. 크기 · 형식 상수(`THUMBNAIL_*`)는 내지 않는다                                | 문서 만들기는 서버 · CLI 도 쓴다. 굽기는 three 가 필요하다. 구울 대상을 고르는 일은 상태 표를 가진 화면의 일이다. 구운 결과의 형식은 `Blob` 의 `type` 이 알려 준다 |
| D7  | host 의 수명 계약: **마운트되어 있는 동안 같은 객체다.** 모듈 상수로 두거나, 범위마다 만들어 `useMemo` 로 들고 범위가 바뀌면 `key` 로 `TwinHostProvider` 아래를 다시 마운트한다. 포트의 시그니처는 바꾸지 않는다. 런타임 검사 · 경고는 넣지 않는다       | 시그니처마다 범위 인자를 더하면 포트 전체가 바뀌고 범위가 없는 host(데모)도 인자를 받는다. 다시 마운트하면 편집 세션 · 진행 중인 녹화가 앞 범위와 함께 사라진다    |
| D8  | 버전은 `0.4.0` 이다. Phase 4 에서 올린다                                                                                                                                                                                                                 | 0.x 에서 호환되지 않는 변경은 minor 를 올린다(`0.3.0` 의 진입점 분리와 같다)                                                                                       |
| D9  | 공개 API 를 바꾸는 Phase 가 문서([공개 API](../guides/api.md) · [host 포트](../guides/host-port.md) · [문서 형식](../guides/document-format.md) · [이식 기준](../guides/origin.md))를 함께 고친다                                                        | `CLAUDE.md` 의 "경계" 규칙이다. 문서만 고치는 Phase 를 따로 두지 않는다                                                                                            |
| D10 | 이 플랜은 `git push` · 태그 · npm 게시를 하지 않는다(§7). 원본 앱의 저장소를 읽거나 고치지 않는다                                                                                                                                                        | 바깥으로 나가는 일은 사용자가 한다. 공개 저장소의 시험이 비공개 저장소에 기대면 안 된다                                                                            |

## 4. 설계

### 4.1 더하는 내보내기

| 이름                                               | 진입점              | 출처                                   | 시그니처                                                                                                                              |
| -------------------------------------------------- | ------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `defaultTwinNodes`                                 | `@cvprun/twin/core` | `src/lib/twin/environment/defaults.ts` | `(): TwinNode[]`. 하늘 · 지면 노드다. `serializeTwinDocument(defaultTwinNodes())` 가 새 씬의 첫 문서다                                |
| `createThumbnailSession` · `type ThumbnailSession` | `@cvprun/twin`      | `src/lib/twin/asset-thumbnail.ts`      | `(assetModelUrl?: (slug: string) => string \| null): Promise<ThumbnailSession>`. `render(asset): Promise<Blob \| null>` · `dispose()` |
| `twinChannelValueSchema`(Phase 2)                  | `@cvprun/twin/core` | `src/schemas/twin.ts`                  | 채널 값 하나의 zod 스키마(`number \| boolean \| string`, 글자는 `TWIN_VALUE_TEXT_MAX` 까지)                                           |

### 4.2 `types/twin.ts` · `schemas/twin.ts` 의 가르는 선

**빼는 타입 · 상수(22)** — `src/types/twin.ts`

| 묶음           | 이름                                                                                                                 |
| -------------- | -------------------------------------------------------------------------------------------------------------------- |
| 바인딩 한도    | `TWIN_BINDINGS_MAX`                                                                                                  |
| 값 쓰기 · 읽기 | `TWIN_VALUES_BODY_MAX_BYTES` · `TWIN_VALUES_WRITE_WINDOW_MS` · `TWIN_VALUES_WRITE_MAX_PER_WINDOW` · `TwinValueEntry` |
| 씬 한도        | `TWIN_DOCUMENT_MAX_BYTES` · `TWIN_THUMBNAIL_MAX_BYTES`                                                               |
| 씬 목록        | `TWIN_SCENE_SORTS` · `TwinSceneSort` · `TWIN_SCENE_PAGE_SIZE_DEFAULT` · `TWIN_SCENE_PAGE_SIZE_MAX` · `TwinScenePage` |
| 시나리오 한도  | `TWIN_SCENARIO_SPEC_MAX` · `TWIN_SCENARIOS_PER_SCENE_MAX`                                                            |
| 기록 한도      | `TWIN_SEGMENT_MAX_BYTES` · `TWIN_SEGMENTS_MAX` · `TWIN_RECORDING_RETENTION_DAYS`                                     |
| 모델           | `TWIN_MODEL_MAX_BYTES` · `TWIN_MODEL_IN_USE`                                                                         |
| 관리자 썸네일  | `TwinThumbnailState` · `TwinAssetThumbnailStatus` · `TwinAssetThumbnailSet`                                          |

**빼는 스키마(13)와 그 타입(5)** — `src/schemas/twin.ts`

| 묶음        | 이름                                                                                                                                                           |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 씬          | `twinSceneCreateSchema` · `twinSceneUpdateSchema` · `twinSceneListQuerySchema` · `twinDocumentSaveSchema`                                                      |
| 값 쓰기     | `twinValuesWriteSchema`                                                                                                                                        |
| 기록        | `twinRecordingCreateSchema`                                                                                                                                    |
| 모델 올리기 | `twinModelBBoxSchema` · `twinModelUploadSchema` · `twinModelUpdateSchema` · `twinMultipartSignSchema` · `twinMultipartAbortSchema` · `twinModelCompleteSchema` |
| 화면 이미지 | `twinScreenImageQuerySchema`                                                                                                                                   |
| 타입        | `TwinSceneListQuery` · `TwinSceneCreateInput` · `TwinSceneUpdateInput` · `TwinDocumentSaveInput` · `TwinModelUploadInput`                                      |

**그 밖에 지우거나 바꾸는 것**

| 대상                                                                                | 처리                                                                              |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `TwinDocument`(`types/twin.ts`)                                                     | `TwinDocumentJson` 으로 이름을 바꾼다(D4). `TwinSceneDetail.document` 의 타입이다 |
| `EMPTY_TWIN_DOCUMENT`(`types/twin.ts`) · `TwinScenarioSpec`(`schemas/twin.ts`)      | 지운다(D4). 공개되는 것은 `lib/twin/document` · `lib/twin/simulation` 의 것이다   |
| `scalarValue`(`schemas/twin.ts` 의 내부 상수)                                       | `twinChannelValueSchema` 로 이름을 바꿔 낸다(D5)                                  |
| `optionalEnum` · `writeValue` · `multipartKeyFields` · `sideQuery`(내부 도우미)     | 빼는 스키마만 쓰므로 함께 지운다                                                  |
| `intQuery` · `slugInputSchema` · `csvQuery` · `hexColorSchema`(`schemas/common.ts`) | 지운다. `nameSchema` · `uuidSchema` 가 남는다                                     |
| `renderParametricSeedSql` · `quote`(`parametric/seed.ts`)                           | 지운다(D3)                                                                        |
| `thumbnailTargets` · `TwinThumbnailRow`(`asset-thumbnail.ts`)                       | 지운다(D6)                                                                        |

**남는 것(확인용)**

- `types/twin.ts` 46: 바인딩 11(`TWIN_BINDING_KINDS` · `TwinBindingKind` · `TWIN_VALUE_INPUTS` · `TwinValueInputKind` ·
  `TwinBindingTarget` · `TwinBindingRules` · `TwinBinding` · `TWIN_NODE_ID_MAX` · `TWIN_SLOT_MAX` · `TWIN_TARGET_MAX` ·
  `TWIN_RULES_MAX`) · 채널 값 11(`TwinChannelValue` · `TwinChannelType` · `TWIN_CHANNEL_KEY_MAX` ·
  `TWIN_CHANNEL_KEY_PATTERN` · `TWIN_VALUE_TEXT_MAX` · `TWIN_STALE_AFTER_MAX_SEC` · `TwinValueReading` ·
  `TwinValuesSnapshot` · `TWIN_VALUE_REJECT_REASONS` · `TwinValueRejectReason` · `TwinValuesWriteResult`) · 씬 6
  (`TWIN_SCENE_NAME_MAX` · `TWIN_SCENE_DESCRIPTION_MAX` · `TwinDocumentJson` · `TwinScene` · `TwinSceneDetail` ·
  `TwinDocumentSaved`) · 시나리오 2(`TwinScenarioSpecJson` · `TwinScenario`) · 기록 1(`TwinRecording`) · 모델 2
  (`TwinModelBBox` · `TwinModel`) · 화면 이미지 6(`TWIN_SCREEN_IMAGE_TYPES` · `TwinScreenImageType` ·
  `TWIN_SCREEN_IMAGE_MAX_BYTES` · `TWIN_SCREEN_IMAGE_MAX_SIDE` · `TwinScreenImageDeleted` · `TwinScreenImage`) · 에셋 7
  (`TWIN_ASSET_CATEGORIES` · `TwinAssetCategory` · `TWIN_ASSET_LICENSES` · `TwinAssetLicense` · `TwinAssetBBox` ·
  `TwinAssetAnimSlot` · `TwinAsset`). `schemas/twin.ts` 의 타입 셋(`TwinBindingInput` · `TwinScreenImageTarget` ·
  `TwinValueTarget`)을 다시 내는 줄도 남는다
- `schemas/twin.ts` 16: `twinDocumentSchema` · `twinChannelKeySchema` · `twinChannelValueSchema`(새로) ·
  `twinValueInputSchema` · `twinValueTargetSchema` · `twinScreenImageTargetSchema` · `TwinValueTarget` ·
  `TwinScreenImageTarget` · `twinBindingInputSchema` · `TwinBindingInput` · `twinBindingsReplaceSchema` ·
  `twinScenarioSpecSchema` · `twinScenarioCreateSchema` · `twinScenarioUpdateSchema` · `TwinScenarioCreateInput` ·
  `TwinScenarioUpdateInput`

host 포트가 주고받는 행 타입(`TwinScene` · `TwinModel` · `TwinRecording` 등)에는 앱의 열(`project_id` · `created_by`)이
들어 있다. 포트의 꼴이라 이번에는 남긴다(§8).

### 4.3 host 의 수명과 범위

계약(D7)을 [host 포트](../guides/host-port.md) 에 아래처럼 적는다.

| 규칙                     | 내용                                                                                                                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 같은 객체                | `TwinHostProvider` 아래가 마운트되어 있는 동안 host 는 같은 객체다. 렌더마다 새로 만들지 않는다(모듈 상수이거나 `useMemo`)                                                        |
| 같은 구성                | 마운트되어 있는 동안 `use…` 항목과 선택 묶음의 있고 없음이 바뀌지 않는다(훅 순서)                                                                                                 |
| `this` 없이 불린다       | 보통 함수(주소 · 오류 해석 · 조각 올리기)는 떼어 내어 불린다. 화살표 함수나 클로저로 둔다. 클래스의 메서드로 두지 않는다                                                          |
| 범위(프로젝트 등)가 있다 | 범위마다 host 를 만들어 클로저가 범위를 들게 한다. 범위가 바뀌면 `key` 로 다시 마운트한다. 편집 세션(되돌리기 기록) · 진행 중인 녹화 · 올리는 중인 모델이 앞 범위와 함께 사라진다 |

```tsx
function ProjectTwinViewer({projectId, sceneId}: {projectId: string; sceneId: string}) {
  // 프로젝트마다 한 번 만든다. 보통 함수(modelContentUrl 등)가 projectId 를 클로저로 든다.
  const host = useMemo(() => createProjectTwinHost(projectId), [projectId]);
  return (
    <TwinHostProvider key={projectId} host={host}>
      <TwinViewer sceneId={sceneId} />
    </TwinHostProvider>
  );
}
```

### 4.4 문서가 바뀌는 곳

| 문서                             | Phase 1                                                            | Phase 2                                                                            | Phase 3                                            |
| -------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | -------------------------------------------------- |
| `docs/guides/api.md`             | 진입점 표 · "공용" 절(썸네일 세션) · `core` 절(`defaultTwinNodes`) | 진입점 표의 `core` 행 · "라이브러리가 내지 않는 것" 문단(REST 계약 · 시드 SQL)     | "host 가 갖출 것" 표의 host 포트 행(480행)         |
| `docs/guides/host-port.md`       | "카탈로그 썸네일" 절(1단을 구워 두는 방법)                         | `useAssets` 행(서버가 있는 host 는 행으로 자기 표를 채운다)                        | 새 절 "host 의 수명과 범위" · 56 · 170행 · 대응 표 |
| `docs/guides/document-format.md` | "씬 문서 v2"(`defaultTwinNodes`)                                   | `TwinDocumentJson` 과 `TwinDocument` 의 구분 · "채널 값"(`twinChannelValueSchema`) | —                                                  |
| `docs/guides/origin.md`          | "공개 진입점에 더한 것"                                            | "내장 카탈로그" · "`seed.test.ts`" 항목 · 새 항목 · "옮기지 않은 것" 표            | "모델 주소 다시 읽기" 항목의 "모듈 상수" 표현      |
| `README.md` · `README.ko.md`     | —                                                                  | —                                                                                  | host 를 설명하는 두 곳                             |

## 5. 진행 방식 (모든 Phase 공통)

각 Phase 마다 아래를 반복한다. 순서를 건너뛰거나 여러 Phase 를 한 커밋에 묶지 않는다.

1. Phase 구현
2. `./run format` → `./check-all.sh` 통과(format · lint · build · pack · storybook · test · e2e). 시험 출력의 콘솔
   블록(`stderr |` · `stdout |`)과 미처리 오류는 0 이어야 한다(`env -u AI_AGENT -u CLAUDECODE NO_COLOR=1 ./test run`)
3. 이 파일의 해당 Phase Checklist 를 갱신한다(`[ ]` → `[x]`). 구현 중 드러난 사실은 그 Phase 아래 "구현 중 드러난 것"
   으로 남긴다
4. `/git-commit` 으로 커밋한다(영어 Conventional Commits, 제목 50자 이내). `git push` 는 하지 않는다(D10)
5. 다음 Phase 로 간다

- `node` · `npm` · `npx` 대신 `./node` · `./npm` · `./npx` 를 쓴다. 의존성은 바뀌지 않으므로 `./npm install` 을 하지
  않는다(Phase 4 의 잠금 파일 버전 줄은 예외다)
- 시험 수는 Phase 0 의 기준선에서 §2.6 에 적은 만큼만 준다. 그 밖에 줄었으면 이유를 적는다
- `demo/` · `e2e-tests/` · `public/` 은 고치지 않는다. 고쳐야 통과하면 멈추고 이유를 적는다(§2.6)
- 한국어 글(문서 · 주석 · 시험 이름)은 문어체(`~한다`)로 쓴다

## 6. Phase

### Phase 0. 기준선과 플랜 등록

- [x] `CLAUDE.md` 의 "진행 중인 플랜" 에 이 로드맵의 줄이 있는지 확인한다(플랜을 쓸 때 더했다)
- [x] `./check-all.sh` 를 한 번 실행해 모든 단계가 통과함을 확인하고, 단계별 시간과 시험 수(파일 · 건)를 아래에 적는다
- [x] 공개 이름의 기준선을 적는다: `./run build:lib` 뒤 `dist-lib/core.d.ts` 가 닿는 내보내기 가운데 §4.2 의 빼는 이름
      40개와 `renderParametricSeedSql` 이 모두 있음을 확인한다(`grep -rnwE '<이름들>' dist-lib --include='*.d.ts' -l`)
- [x] §2.3 의 조사를 다시 실행해 빼는 이름을 쓰는 곳이 여전히 0 인지 본다(`git grep -nwE '<이름들>' -- src demo` 의 결과가
      정의 파일 · `src/core.ts` · 시험 · `asset-thumbnail.ts` 뿐이다). 다르면 §4.2 를 고치고 이유를 적는다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 기준선(`8c4bbb5`): format 5s · lint 7s · build 5s · pack 9s · storybook 4s · test 21s · e2e 14s, 전체 1m05s. 시험
  199 파일 · 2,798건, E2E 19건(플랜을 쓸 때 적은 17건은 낡은 수였다)
- 빌드한 선언(`dist-lib/**/*.d.ts`)에 빼는 이름 40개와 `renderParametricSeedSql` 이 모두 있다(41개). 빼는 이름을 쓰는
  파일은 `src/types/twin.ts` · `src/schemas/twin.ts` · `src/schemas/twin.test.ts` · `src/lib/twin/asset-thumbnail.ts`
  뿐이다
- 셸에 SSH X 전달의 `DISPLAY=localhost:10.0` 이 남아 있고 그 연결이 없으면 Chromium 의 GL 초기화(ANGLE 의
  `xcb_connect`)가 실패해 WebGL 을 쓰는 E2E 14건이 실패한다. 코드 문제가 아니다. `env -u DISPLAY ./check-all.sh` 로
  실행한다

### Phase 1. 빠진 내보내기

앱에 남는 화면이 쓰는 둘을 공개 진입점에 낸다(§4.1). 더하기만 하므로 호환된다.

- [x] `src/core.ts`: "씬 문서 v2" 묶음에 `export {defaultTwinNodes} from '@/lib/twin/environment/defaults';` 를 더한다.
      `@/lib/twin/environment`(묶음)에서 가져오지 않는다(§2.6)
- [x] `src/index.ts`: "host 가 파일을 받을 때 쓰는 검사" 묶음 아래에 "카탈로그 썸네일 굽기" 묶음을 두고
      `export {createThumbnailSession, type ThumbnailSession} from '@/lib/twin/asset-thumbnail';` 를 더한다
- [x] `src/core.test.ts` 에 `describe('내보내기')` 를 둔다: "`defaultTwinNodes` 가 하늘 · 지면 노드를 내고
      `serializeTwinDocument` → `parseTwinDocument` 를 왕복한다"(노드 둘, `source.kind` 가 `parametric`, 왕복 뒤 노드가
      같다)
- [x] `src/index.test.ts` 의 "화면 · 세션 · 캔버스 · host 를 낸다" 에 `root.createThumbnailSession` 이 함수이고
      `core` · `editor` · `viewer` 에는 없음을 더한다
- [x] `src/boundary.test.ts` 의 "reaches no React, three or DOM globals from src/core.ts" 가 새 경로를 포함해 통과한다.
      실패하면 닿은 파일을 아래에 적고, `defaults.ts` 가 가져오는 것을 줄이는 쪽으로 고친다(예외 목록에 넣지 않는다)
- [x] 문서(§4.4 의 Phase 1 열): `api.md` 의 진입점 표와 "공용" 절에 `createThumbnailSession(assetModelUrl?)` 을
      적는다(렌더러 하나를 재사용한다 · 다 쓰면 `dispose()` · GLB 에셋은 `assetModelUrl` 이 준 주소에서 받는다).
      `host-port.md` 의 "카탈로그 썸네일" 에 1단을 구워 두는 방법(세션을 열어 `render(asset)` 의 `Blob` 을 host 가 올린다)을
      적는다. `document-format.md` 의 "씬 문서 v2" 에 새 씬의 첫 문서를 만드는 한 줄을 적는다. `origin.md` 의 "공개
      진입점에 더한 것" 에 두 이름을 더한다
- [x] 검증: `./run pack:check` 의 스모크가 조각 크기 경고 없이 통과한다. `demo/` 의 변경이 없다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`(예: `feat: Export default nodes and thumbnails`)

구현 중 드러난 것:

- `src/boundary.test.ts` 는 고치지 않고 통과했다. `environment/defaults.ts` 가 닿는 모듈(문서 · 빌더 레지스트리)은 이미
  core 경계 안에 있었다
- 시험 2,798 → 2,800건(`core.test.ts` 의 왕복 1 · `index.test.ts` 의 썸네일 세션 1). 조각 크기 경고 0, 콘솔 블록 0
- 썸네일 세션의 설명(`render` 가 `null` 을 내는 때와 던지는 때)은 [공개 API](../guides/api.md) "공용" 의 표로 두었다

### Phase 2. `core` 에서 앱의 계약을 덜어 낸다

§4.2 의 선대로 지운다. 호환되지 않는 변경이다. 한 커밋으로 한다(타입 · 스키마 · 시험이 서로 물려 있다).

**2-1. 타입**(`src/types/twin.ts`)

- [x] §4.2 의 "빼는 타입 · 상수" 22개를 주석과 함께 지운다. 절 제목 "관리자: 카탈로그 썸네일" 도 지운다
- [x] `TwinDocument` 를 `TwinDocumentJson` 으로 바꾼다(`TwinSceneDetail.document` 포함). 주석에 "저장된 문서의 느슨한
      꼴이다. 노드까지 본 엄격한 꼴은 `lib/twin/document.ts` 의 `TwinDocument` 다" 를 적는다. `EMPTY_TWIN_DOCUMENT` 를
      지운다

**2-2. 스키마**(`src/schemas/twin.ts` · `src/schemas/common.ts`)

- [x] §4.2 의 "빼는 스키마" 13개와 타입 5개, 내부 도우미 넷(`optionalEnum` · `writeValue` · `multipartKeyFields` ·
      `sideQuery`)을 지운다. `TwinScenarioSpec` 타입 내보내기를 지운다
- [x] `scalarValue` 를 `twinChannelValueSchema` 로 이름을 바꿔 내보낸다(주석: "채널 값 하나. 글자는
      `TWIN_VALUE_TEXT_MAX` 까지다"). 쓰는 세 곳(`twinValueTargetSchema` 의 `initial` · 시나리오 사건의 `value` ·
      시나리오의 `initial`)을 함께 바꾼다
- [x] 가져오기를 남은 이름에 맞춘다. `@/types/twin` 에서 `TWIN_NODE_ID_MAX` · `TWIN_RULES_MAX` ·
      `TWIN_SCENE_DESCRIPTION_MAX` · `TWIN_SCENE_NAME_MAX` · `TWIN_SLOT_MAX` · `TWIN_TARGET_MAX` · `TWIN_CHANNEL_KEY_MAX` ·
      `TWIN_CHANNEL_KEY_PATTERN` · `TWIN_STALE_AFTER_MAX_SEC` · `TWIN_VALUE_TEXT_MAX` 만, `@/schemas/common` 에서
      `nameSchema` · `uuidSchema` 만 가져온다. `TwinDocument` 타입 가져오기를 지운다
- [x] `twinBindingsReplaceSchema` 의 주석에서 `TWIN_BINDINGS_MAX` 를 가리키는 문장을 "개수 상한은 host 가 따로 본다"
      로 고친다
- [x] `src/schemas/common.ts` 에서 `intQuery` · `slugInputSchema` · `csvQuery` · `hexColorSchema` 를 지운다
- [x] `src/schemas/twin.test.ts`: `describe('twinValuesWriteSchema')`(2건) · `describe('twinDocumentSaveSchema')`(1건)를
      지운다. 뒤의 것이 보던 "객체 · 버전 · nodes 배열만 보고 나머지 키는 그대로 둔다" 는 `describe('twinDocumentSchema')`
      1건으로 옮겨 쓴다. `describe('twinChannelValueSchema')` 1건을 더한다(숫자 · 불 · 256자 글자를 받고 257자 글자 ·
      `null` · 객체 · `NaN` 을 거절한다)

**2-3. 가린 이름 가드**(`src/core.ts` · `src/core.test.ts`)

- [x] `src/core.ts` 머리의 "아래의 명시한 내보내기가 같은 이름을 덮는다 …" 주석을 지운다. 덮는 이름이 없어야 한다
- [x] `src/core.test.ts` 의 `describe('내보내기')` 에 "`export *` 로 내는 모듈의 이름과 명시해 내는 이름이 겹치지
      않는다" 를 더한다. `src/core.ts` 원문에서 `export * from '<모듈>'` 의 대상과, 이름을 명시한 다시 내기
      (`export {…} from` 과 그 `type` 꼴)의 이름을 읽는다(`type` 접두어와 `as` 를 처리한다). 대상
      모듈(`src/types/twin.ts` · `src/schemas/twin.ts`) 원문에서는 `export (interface|type|const|function) <이름>` 과
      `export type {…}` 의 이름을 읽어 교집합이 빈지 본다. 타입은 런타임에 없으므로 모듈을 가져와서 견주지 않는다
- [x] 가드가 실제로 잡는지 한 번 확인한다: `types/twin.ts` 에 `export type TwinNode = unknown;` 을 임시로 더하면
      실패하고, 되돌리면 통과한다(되돌린 상태로 커밋한다)

**2-4. 시드 SQL**(`src/lib/twin/parametric/seed.ts`)

- [x] `renderParametricSeedSql` 과 `quote` 를 지운다. `bboxOf` · `AUTHOR` · `SOURCE_URL` · `BUILTIN_UPDATED_AT` ·
      `builtinTwinAsset` · `builtinTwinAssets` 는 남는다
- [x] 머리 주석을 고친다: "카탈로그의 진실은 레지스트리다. 서버가 없는 host 는 이 행을 그대로 쓰고, 서버가 있는 host 는
      이 행으로 자기 카탈로그 표를 채운다(표의 이름 · 열 · SQL 은 host 의 것이다)"
- [x] `src/core.ts` 의 "파라메트릭 빌더와 내장 카탈로그" 묶음에서 `renderParametricSeedSql` 을 뺀다
- [x] `src/lib/twin/parametric/seed.test.ts`: `describe('파라메트릭 카탈로그 시드')`(2건)를 지운다. 남는 묶음
      `describe('내장 카탈로그')` 에 "발자국은 소수 셋째 자리까지 반올림한 `{w, h, d}` 이고 채널은 `{name, clip}` 이다"
      1건을 더한다(지운 시험이 SQL 을 거쳐 보던 값이다)

**2-5. 썸네일 대상 고르기**(`src/lib/twin/asset-thumbnail.ts`)

- [x] `TwinThumbnailRow` · `thumbnailTargets` 와 `TwinAssetThumbnailStatus` 가져오기를 지운다
- [x] `src/lib/twin/asset-thumbnail.test.ts` 의 `describe('thumbnailTargets')`(3건)와 `row` 도우미를 지운다

**2-6. 문서와 검증**

- [x] 문서(§4.4 의 Phase 2 열): `api.md` 의 진입점 표 `core` 행에서 "공유 타입 · zod 스키마" 를 "도메인 타입 · zod
      스키마(문서 · 바인딩 · 채널 값 · 시나리오 · host 포트가 주고받는 행)" 로 좁히고, "라이브러리가 내지 않는 것"
      문단에 "REST 계약(목록의 쪽 · 정렬, 만들기 · 고치기 입력, 올리기 서명, 서버 한도)과 카탈로그 표의 SQL 은 host 의
      것이다" 를 더한다. `document-format.md` 에 `TwinDocumentJson`(저장된 느슨한 꼴)과 `TwinDocument`(엄격한 v2)의
      구분과 `twinChannelValueSchema` 를 적는다. `host-port.md` 의 `useAssets` 행을 고친다. `origin.md` 의 "내장
      카탈로그" · "`seed.test.ts`" 항목을 고치고, 항목 "공유 타입 · 스키마는 도메인만"(가르는 기준 D1 · 이름을 바꾼
      `TwinDocumentJson` · 더한 `twinChannelValueSchema`)을 더하고, "옮기지 않은 것" 표에 "REST 계약 타입 · 스키마 · 서버
      한도 · 카탈로그 시드 SQL · 썸네일 상태 표" 행을 더한다
- [x] 검증 1: §4.2 의 빼는 이름 40개와 `renderParametricSeedSql` · `thumbnailTargets` · `TwinThumbnailRow` · `intQuery` ·
      `slugInputSchema` · `csvQuery` · `hexColorSchema` 가 `src/` · `demo/` · `docs/guides/` · `README*.md` 에 없다
      (`git grep -nwE '<이름들>' -- src demo docs/guides README.md README.ko.md` 가 0 줄)
- [x] 검증 2: `./run build:lib` 뒤 `dist-lib/**/*.d.ts` 에 위 이름이 없고, `dist-lib/core.d.ts` 로 닿는 선언에
      `TwinDocumentJson` · `twinChannelValueSchema` · `defaultTwinNodes` 가 있다
- [x] 검증 3: `git status --short demo e2e-tests public` 이 비어 있다. E2E 19건이 그대로 통과한다
- [x] 검증 4: 시험 수가 기준선에서 뺀 8건(스키마 3 · 시드 SQL 2 · `thumbnailTargets` 3)만 줄고 더한 것(스키마 2 · 가드 1 ·
      내장 카탈로그 1)만 늘었다. 수를 아래에 적는다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`(예: `refactor!: Trim app contracts from core`)

구현 중 드러난 것:

- 시험 2,800 → 2,790건. 지운 것 14건: `twinValuesWriteSchema` 8(`it.each` 6건 포함. 플랜에는 2건으로 적었다) ·
  `twinDocumentSaveSchema` 1 · 시드 SQL 2 · `thumbnailTargets` 3. 더한 것 4건: `twinDocumentSchema` 1 ·
  `twinChannelValueSchema` 1 · 가린 이름 가드 1 · 내장 카탈로그의 꼴 1
- 검증 1 의 예외: `docs/guides/origin.md` 가 `renderParametricSeedSql` · `thumbnailTargets` · `TwinThumbnailRow` 를 "지웠다
  · 옮기지 않았다" 의 기록으로 적는다. 이식 기준의 기록이라 남긴다
- `TwinDocumentJson` 은 `dist-lib/types/twin.d.ts` 에 있고 `core.d.ts` 의 `export *` 로 닿는다
- 가드는 `src/core.ts` 원문의 `export * from '@/…'` 대상 파일과 명시한 다시 내기를 글자로 읽는다. `TwinNode` 를
  `types/twin.ts` 에 임시로 더하면 `['TwinNode']` 로 실패했다

### Phase 3. 범위가 있는 host

host 의 수명 계약(§4.3)을 문서와 시험으로 둔다. 제품 코드는 주석만 바뀐다.

- [x] `src/host/scoped-host.test.tsx` 를 쓴다. 탐침 컴포넌트는 `useScenePhase(sceneId)` 의 씬 이름과
      `useTwinModelUrls()` 의 `modelContentUrl({modelId: 'm1', key: 'k'})` 결과를 그린다. host 는
      `createFakeHost(seed, overrides)` 로 범위마다 만들고, `overrides.modelContentUrl` 이 범위를 클로저로 든다
      (`` ({modelId}) => `${scope}/models/${modelId}` ``)
  - [x] "`useMemo` 로 든 host 는 부모가 다시 그려도 같은 객체이고 주소 함수가 바뀌지 않는다": 범위를 그대로 두고 부모를
        다시 그린 뒤, 탐침이 받은 `modelContentUrl` 함수가 처음과 같은 참조다
  - [x] "범위가 바뀌어 `key` 로 다시 마운트하면 새 범위의 씬과 주소를 쓴다": 범위 `a` → `b` 로 바꾸면 씬 이름과 주소가
        `b` 의 것이고, 탐침의 마운트 효과가 한 번 더 실행된다(다시 마운트되었다)
  - [x] "보통 함수는 `this` 없이 불린다": `useHostFunctions()` 가 떼어 낸 `modelContentUrl` · `errorText` 를 그대로 불러도
        범위의 값을 낸다
- [x] `src/host/HostProvider.tsx` 의 `host` prop 주석을 "마운트되어 있는 동안 같은 객체여야 한다. 모듈 상수로 두거나
      범위마다 만들어 `useMemo` 로 든다(docs/guides/host-port.md)" 로 고친다. `src/host/host.ts` 28행의 주석도 같은 뜻으로
      고친다
- [x] `docs/guides/host-port.md`: "꼴" 절의 목록에서 "host 객체는 모듈 상수로 둔다 …" 를 §4.3 의 규칙 넷으로 바꾸고,
      새 절 "host 의 수명과 범위" 에 §4.3 의 표와 예를 둔다. "twin.cvp.run 의 훅과의 대응" 표 아래에 "프로젝트 id 는
      범위마다 만든 host 가 클로저로 든다" 한 줄을 더한다. "host 가 갖출 것" 표의 host 포트 행을 고친다
- [x] `docs/guides/api.md` 480행 · `README.md` 49 · 75행 · `README.ko.md` 46 · 72행 · `docs/guides/origin.md` 의 "모델
      주소 다시 읽기" 항목: "모듈 상수" 를 "마운트 동안 같은 객체(모듈 상수이거나 범위마다 만든 것)" 로 맞춘다. 데모의
      host(`demo/host/host.ts`)는 범위가 없어 모듈 상수 그대로다(고치지 않는다)
- [x] 검증: 새 시험 3건이 통과한다. `src/host/hooks.test.tsx` · `fake-host.test.tsx` 가 그대로 통과한다.
      `git diff --stat src` 에 `*.test.tsx` 하나와 주석 두 곳만 있다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`(예: `docs(host): Define host lifetime and scope`)

구현 중 드러난 것:

- 시험 200 파일 · 2,793건(+3). 제품 코드는 주석 두 곳만 바뀌었다
- 탐침은 `useTwinModelUrls()` 의 주소 함수(host 정체성에 걸린 `useMemo`)와 `useHostFunctions()` 가 떼어 낸 보통 함수를
  함께 그려, 범위가 바뀐 뒤 두 길이 모두 새 범위의 주소를 내는지 본다
- README 의 예제 주석과 소개 문단도 "모듈 상수이거나 범위마다 만든 것" 으로 맞췄다(영어 · 한국어)

### Phase 4. 버전 `0.4.0` 과 전체 검증

- [x] 버전을 올린다: `package.json` 의 `version` · `src/core.ts` 의 `VERSION` · `package-lock.json` 의 두 줄(루트 패키지의
      `version`). `0.3.1` 을 올린 커밋(`8c4bbb5`)과 같은 세 파일이다. `src/core.test.ts` 의 "package.json 의 version 과
      같다" 가 통과한다
- [x] `./check-all.sh` 의 모든 단계(format · lint · build · pack · storybook · test · e2e)가 통과한다
- [x] 시험 출력의 콘솔 블록(`stderr |` · `stdout |`)과 미처리 오류가 0 이다. 확인 명령은
      `env -u AI_AGENT -u CLAUDECODE NO_COLOR=1 ./test run` 이다. 경고가 있으면 원인을 고친다(끄거나 가리지 않는다)
- [x] 시험 수를 기준선과 견줘 적는다(뺀 것 8 · 더한 것). E2E 19건이 모두 통과한다
- [x] `BOUNDARY_EXCEPTIONS`(`scripts/boundary-exceptions.mjs`)가 비어 있다
- [x] 공개 저장소 점검: `git grep -n -i -E "/home/|/api/|app\.cvp\.run/docs" -- . ':!docs/plans'` 에 이 플랜이 더한 줄이
      없다
- [x] tarball 확인: `./run pack:check` 가 통과하고, 스모크 프로젝트에서 `@cvprun/twin/core` 의 `defaultTwinNodes` ·
      `twinChannelValueSchema` · `TwinDocumentJson`(타입)과 `@cvprun/twin` 의 `createThumbnailSession` 을 가져오는 한
      파일이 `tsc` 를 통과한다(스모크 프로젝트를 고쳐야 하면 `scripts/pack-check.mjs` 는 세 저장소에서 같은 파일이므로
      고치지 않고, 임시 폴더에서 손으로 한 번 확인해 결과를 적는다)
- [x] 이 파일의 상태 줄을 "구현 완료(push 대기)" 로 바꾸고 §7 을 사용자에게 넘긴다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`(예: `chore: Bump version to 0.4.0`)

구현 중 드러난 것:

- 시험 200 파일 · 2,793건. 기준선(199 파일 · 2,798건)에서 지운 14건 · 더한 9건(Phase 1 의 2 · Phase 2 의 4 · Phase 3
  의 3). E2E 19건, 콘솔 블록 0, `BOUNDARY_EXCEPTIONS` 는 빈 배열이다
- 공개 저장소 점검(`git grep -n -i -E "/home/|/api/|app\.cvp\.run/docs" -- . ':!docs/plans'`)은 0 줄이다
- tarball 확인: `npm pack` 한 `@cvprun/twin@0.4.0` 을 임시 폴더에 풀고 의존을 이 저장소의 `node_modules` 로 이어,
  `@cvprun/twin/core` 의 `defaultTwinNodes` · `serializeTwinDocument` · `twinChannelValueSchema` · `TwinDocumentJson` ·
  `VERSION` 과 루트의 `createThumbnailSession` · `ThumbnailSession` 을 쓰는 파일이 `tsc`(`skipLibCheck: false`)를
  통과했다. `renderParametricSeedSql` · `twinValuesWriteSchema` 를 가져오는 파일은 TS2305 · TS2724 로 실패한다

## 7. 사용자 실행

| #   | 할 일                                                                                                                                   |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- |
| M1  | `git push origin main`. GitHub Actions 의 `ci` 가 통과하는지 본다                                                                       |
| M2  | `git tag 0.4.0 && git push origin 0.4.0`(`v` 를 붙이지 않는다). `publish` 워크플로와 npm 의 `@cvprun/twin@0.4.0` · 출처 증명을 확인한다 |
| M3  | 배포된 데모에서 견본 열기 · 편집 · 내보내기를 한 번 본다(데모의 동작은 바뀌지 않는다)                                                   |
| M4  | 원본 앱의 교체 플랜을 시작한다. 그 플랜은 `0.4.0` 을 정확한 버전으로 설치한다                                                           |

## 8. 범위 밖 · 뒤에 할 일

- 원본 앱이 `@cvprun/twin` 을 받아 쓰고 사본을 지우는 일(그 저장소의 다음 플랜)
- host 포트가 주고받는 행 타입(`TwinScene` · `TwinModel` · `TwinRecording` 등)에서 앱의 열(`project_id` ·
  `created_by`)을 덜어 내는 일. 포트의 꼴이 바뀌므로 소비자가 생긴 뒤에 함께 정한다
- `zod` 를 피어 의존으로 옮길지 여부. host 가 자기 스키마에 `core` 의 스키마를 끼워 쓰므로(`twinDocumentSchema` ·
  `twinChannelValueSchema`) zod 가 두 벌이면 인스턴스가 섞인다. 지금은 범위가 겹쳐 한 벌로 설치된다
- host 가 마운트 중에 바뀐 것을 개발 모드에서 알리는 검사(D7 은 문서와 시험만 둔다)
- 썸네일 굽기를 별도 진입점(`/thumbnail`)으로 떼는 일. 동적 가져오기에서 루트 진입점 전체가 한 조각으로 묶이는
  번들러가 있으면 검토한다
- controlled 분할 로드맵의 남은 세 항목(편집기 줄 수 목표 · 브라우저 확인 · WebXR 기기 확인)
