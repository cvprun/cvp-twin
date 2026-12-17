# 코드 검토 후속 로드맵

> **상태: 구현 완료 (2026-12-17). push · 태그 · 게시 대기.**

`0.7.0` 을 낸 뒤 저장소 전체를 다시 읽는 코드 검토를 했다. 진입점 · 층 · 의존 방향은 규칙대로였다(층 규칙의 예외 목록이 비어 있고, 뷰어와 편집기가 서로 가져오지 않는다). 그 밖에서 결함 15건(L1~L15)과 시험이 빈 곳이 나왔다. 이 플랜이 그것을 모두 고쳐 `0.8.0` 으로 낸다.

가장 무거운 것은 저장이다. 저장 요청이 도는 동안 한 편집이 저장된 것으로 표시되어 사라질 수 있다(L1). 이 결함은 `0.7.0` 과 그 앞의 버전에 모두 있다.

받아 쓰는 앱은 자기 플랜으로 `0.8.0` 에 맞춘다(§7).

## 1. 요구 사항 (사용자 결정, 2026-12-17)

| 물음                      | 결정                                                                                                                                           |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 릴리스를 어떻게 묶는가    | `0.8.0` 한 번에 모두 담는다                                                                                                                    |
| 어디까지 고치는가         | 검토의 지적 15건과 시험이 빈 곳을 모두 다룬다. 크게 뜯는 일(`TwinCanvas` 를 관심사별 훅으로 가르기)만 이후 과제로 둔다(§8)                     |
| 호환이 어긋나는 변경      | 허용한다. `TwinAsset` 에서 읽지 않는 열 둘을 지우고(L10), 씬 도구를 선택 도구 막대에서 뗀다(L11). 변경 기록의 Breaking changes 에 적는다       |
| 확인하지 않은 지적의 처리 | 플랜을 쓰면서 코드를 읽어 모두 확인했다(§2.2 의 "확인" 열). 실행해야 드러나는 것은 그 Phase 에서 재현 시험을 먼저 쓰고 실패를 본 뒤 고친다(§5) |

## 2. 배경 (현황 조사)

### 2.1 기준

- HEAD 는 `b1d1225`(태그 `0.7.0`)다. `./check-all.sh` 가 통과한다. 시험은 215 파일 · 2,974건, Playwright 는 20건이다
- 커버리지는 `@vitest/coverage-v8` 을 `--no-save` 로 잠깐 설치해 쟀다(jsdom 시험만. Playwright 는 들지 않는다). 전체는 줄 90.5% · 분기 82.4% · 함수 88.0% 다

| 폴더 · 파일                                   | 줄    | 덮지 못한 줄 | 비고                                             |
| --------------------------------------------- | ----- | ------------ | ------------------------------------------------ |
| `src/canvas/TwinCanvas.tsx`                   | 18.3% | 612 / 749    | 단위 시험이 1건이다. 나머지는 Playwright 가 돈다 |
| `src/lib/twin/asset-thumbnail.ts`             | 10.7% | 92 / 103     | 렌더 세션. `thumbnailCamera` 는 순수 계산이다    |
| `src/lib/twin/asset-loader.ts`                | 14.9% | 40 / 47      | 캐시 · 겹친 요청 합치기 · 실패                   |
| `src/lib/twin/parametric/geometry.ts`         | 5.3%  | 18 / 19      | `toBufferGeometry` · `parametricMaterial`        |
| `src/viewer/components/ScenarioDialog.tsx`    | 29.0% | 49 / 69      | 시험 · 스토리가 없다                             |
| `src/editor/components/ModelImportDialog.tsx` | 40.7% | 32 / 54      |                                                  |
| `src/canvas/ThreeCanvas.tsx`                  | 40.8% | 45 / 76      | 렌더러를 세우는 컴포넌트                         |
| `src/lib/errors.ts`                           | 0%    | 24 / 24      | `ThreeCanvas` · `useFloorplanImport` 가 쓴다     |
| `src/lib/twin/parametric/`(131 파일)          | 99.5% | 49           |                                                  |
| `src/editor/`(46 파일)                        | 91.7% | 93           |                                                  |
| `src/viewer/`(30 파일)                        | 90.4% | 69           |                                                  |

### 2.2 지적과 확인

| ID  | 심각도 | 지적                                                                                              | 근거                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 확인                                                                                                                                                                                   |
| --- | ------ | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L1  | 높음   | 저장이 도는 동안 한 편집이 저장된 것으로 표시된다. 그사이에 더한 바인딩은 옛 목록으로 덮인다      | `src/editor/hooks/useTwinSceneEditing.ts:137` 이 시작할 때의 스냅숏을 보내고, `:172-174` 가 끝나면 `markSaved()` 를 조건 없이 부른다. `src/editor/state/store.ts:361` 이 `dirty` · `bindingsDirty` 를 내리고 바인딩을 받은 목록으로 바꾼다. 저장 중의 편집을 막는 것은 없다(`saving` 은 제목 줄의 단추만 끈다)                                                                                                                                                                   | 코드로 확인했다. 재현 시험은 Phase 3 에서 먼저 쓴다                                                                                                                                    |
| L2  | 중간   | 저장이 겹칠 수 있고, 기대 버전을 host 의 `useScene` 에서 읽는다                                   | `saving` 은 문서 요청의 `isPending` 뿐이다(`:201`). 썸네일 · 바인딩 단계에서는 단추가 다시 켜진다. `save()` 에 진행 중 가드가 없다. `expectedVersion` 은 `overVersion ?? scene.version` 이다(`:148`). host 가 저장 뒤 `useScene` 의 버전을 올리지 않으면 다음 저장이 자기 저장과 충돌하고, host 가 뒤에서 씬을 다시 읽으면 옛 문서로 남의 저장을 충돌 없이 덮는다                                                                                                                | 코드로 확인했다                                                                                                                                                                        |
| L3  | 중간   | 문서의 글자가 `Object.prototype` 의 키이면 빌더 · 기본 도형으로 받아들인다                        | `src/lib/twin/parametric/index.ts:259` 의 `BY_ID` 가 보통 객체다. `src/lib/twin/document.ts:78` 이 `value in PRIMITIVE_DEFS` 로 본다                                                                                                                                                                                                                                                                                                                                             | 실행으로 확인했다. `getParametricBuilder('toString')` 이 함수를 주고, `builderId: 'toString'` 인 문서가 `parseTwinDocument` · `twinDocumentSchema` 를 지나며 `resolveParams` 가 던진다 |
| L4  | 중간   | 화면 그림의 id 가 UUID 여야 한다는 것이 포트에 없고, 가짜 host 가 그것을 어긴다                   | `src/schemas/twin.ts:121` 이 `imageId: uuidSchema` 다. `src/host/fake-host.ts:132` 의 id 는 `image-1` 꼴이다. 가짜 host 로 올린 그림을 화면에 걸면 바인딩이 미완성으로 남아 저장이 막힌다                                                                                                                                                                                                                                                                                        | 코드로 확인했다                                                                                                                                                                        |
| L5  | 중간   | 모습 표지가 그리는 코드의 변경을 보지 못한다                                                      | `src/lib/twin/parametric/look.testing.ts:35` 의 `materialLook` 이 재질 표를 따로 읽는다(`parametricMaterial` 의 결과가 아니다). three 의 판이 재료에 없다. `src/lib/twin/asset-thumbnail.ts` 에 글자로 적힌 값(`antialias` · 화소 비율 · near/far · 환경의 종류)이 재료 밖이다. 메시의 `screens` · `environment` 는 썸네일이 그리지 않는데 재료에 있다                                                                                                                           | 코드로 확인했다                                                                                                                                                                        |
| L6  | 중간   | 두 host 대역(가짜 host · 데모 host)이 지연 · 거절 · 검사를 흉내 내지 않는다                       | `src/host/fake-host.ts:87-99` 의 `isPending` 이 늘 거짓이고 변경이 곧바로 끝난다. `:196-200` 의 값 쓰기는 늘 `{rejected: []}` 다. `useReplaceBindings`(`:225`)는 바인딩을 검사하지 않는다. `demo/host/mutation.ts:21` 도 같다. 그래서 화면 시험에서 "저장 중" · "거절된 키" · "바인딩 거절" 의 길이 돌지 않는다                                                                                                                                                                  | 코드로 확인했다                                                                                                                                                                        |
| L7  | 중간   | 캔버스의 씬 동기화에 단위 시험이 없다                                                             | `src/canvas/TwinCanvas.tsx` 는 1,766줄이다. 줄 커버리지가 18.3% 다. 씬 그래프를 고치는 함수(`geometrySignature` · `populate` · `setFlow` · `syncScreenPlanes` · `setEmissive` · `applyTint`)가 컴포넌트 파일의 비공개 함수라 시험이 닿지 못한다                                                                                                                                                                                                                                  | 커버리지로 확인했다                                                                                                                                                                    |
| L8  | 중간   | 빌더의 매개변수가 메시에 반영되는지 보는 공통 시험이 없다                                         | `src/lib/twin/parametric/registry.test.ts:131-235` 의 공통 건은 기본값 · 극단(모두 최소, 모두 최대) · 쓰레기 값 · 정점 예산이다. 빌더 113종 가운데 자기 시험이 있는 것은 38개다. 자기 시험이 없는 빌더가 매개변수 하나를 무시하게 고쳐져도 통과한다                                                                                                                                                                                                                              | 시험의 건 이름으로 확인했다                                                                                                                                                            |
| L9  | 중간   | 시험이 없는 화면과 흐름이 있다                                                                    | §2.1 의 표. Playwright 20건에는 벽 그리기 · 평면도 · 각본 고치기와 지우기 · 기록 지우기가 없다                                                                                                                                                                                                                                                                                                                                                                                   | 커버리지와 시험의 건 이름으로 확인했다                                                                                                                                                 |
| L10 | 낮음   | `TwinAsset` 에 화면이 읽지 않는 열이 둘 있다                                                      | `src/types/twin.ts:238,240` 의 `params_schema` · `anim_slots`. 제품 코드에서 읽는 곳이 없다(`git grep`). 속성 칸은 빌더 정의(`getParametricBuilder(...).params`)로 그린다. `docs/guides/host-port.md:136` 의 설명("`params_schema` 로 속성 칸을 그린다")이 코드와 다르다                                                                                                                                                                                                         | 코드로 확인했다                                                                                                                                                                        |
| L11 | 낮음   | 씬 도구(도면 가져오기 · 벽 그리기 · 평면도)가 선택 도구 막대에 있어, 고른 것이 없으면 단추가 없다 | `src/editor/useTwinSceneEditorScreen.ts:304-318` 의 조건이 `canAuthor && selectedIds.length > 0` 이다. 빈 씬에서는 벽을 그리기 시작할 길이 없다                                                                                                                                                                                                                                                                                                                                  | 코드로 확인했다                                                                                                                                                                        |
| L12 | 낮음   | 모델 파일을 연달아 고르면 앞 파일의 검사 결과가 뒤 파일에 붙을 수 있다                            | `src/editor/hooks/useModelImport.ts:86-106` 의 `choose` 에 순서 가드가 없다. 큰 파일의 검사가 늦게 끝나면 `file` 은 뒤의 것이고 `inspection` 은 앞의 것이다                                                                                                                                                                                                                                                                                                                      | 코드로 확인했다                                                                                                                                                                        |
| L13 | 낮음   | 한도의 대체가 조용하고 문구가 반올림이다. host 의 정책이 라이브러리의 상수로 남은 것이 있다       | `src/lib/twin/limits.ts:27-44` 는 쓸 수 없는 값(글자 · 0 · 무한대)을 알리지 않고 기본값으로 바꾼다. `:47-50` 은 반올림이라 5,000,000 B 가 "4.8 MiB" 로 적힌다. L1 조각 둘의 `maxBytes` 에 기본값이 있어(`ModelImportDialog.tsx:93` · `ScreenImageLibrary.tsx:74`) 넘기지 않으면 문구만 기본값이다. `src/constants/twin.ts:12` 의 `TWIN_MODEL_NAME_MAX` 를 진입점이 내지 않는다. 문구 "300만 초과"(`ko.json:243` · `en.json:245`)가 `MODEL_LIMITS.maxTriangles` 와 따로 적혀 있다 | 코드로 확인했다                                                                                                                                                                        |
| L14 | 낮음   | 경계 규칙이 거부 목록이다                                                                         | `src/boundary.test.ts:228` 의 `core` 금지 패키지가 넷이다(`@radix-ui/*` 를 가져와도 통과한다). `:231-247` 의 DOM 전역이 15개이고, 같은 이름의 지역 선언이 하나 있으면 그 파일 전체가 빠진다. 시험이 모두 jsdom 에서 돈다(`vitest.config.ts:18`). L1 규칙은 직접 가져오는 경로만 본다. 시험 도구 목록(`:409`)이 손으로 적은 둘이다                                                                                                                                                | 코드로 확인했다                                                                                                                                                                        |
| L15 | 낮음   | 포장 검사가 `zod` 의 칸과 공개 이름을 지키지 않는다                                               | `scripts/package-info.mjs:20-23` 의 externals 가 `dependencies` 와 `peerDependencies` 의 합이라, `zod` 를 `dependencies` 로 되돌려도 통과한다. `tsconfig.lib.json` 이 `src/host/story.tsx` · `story-scene.ts` 를 빼지 않아 그 선언이 게시본에 실린다(`dist-lib/host/story.d.ts`). 진입점이 내는 이름의 목록을 고정하는 시험이 없다                                                                                                                                               | 코드와 게시본으로 확인했다                                                                                                                                                             |

### 2.3 재사용하는 것과 바꾸는 것

| 그대로 쓴다                                                                            | 바꾼다                                                                   |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 저장의 차례(검사 → 문서 → 썸네일 → 바인딩)와 충돌의 물음(다시 불러오기 · 덮어쓰기)     | 끝난 뒤의 표시(보낸 것이 지금 것일 때만), 진행 중 가드, 기대 버전의 출처 |
| 세션 스토어의 구조. 고칠 때마다 새 배열을 만든다(`store.ts` 의 모든 `set` 이 전개한다) | `markSaved` 의 인자                                                      |
| 모르는 빌더 id 를 자리 표시로 그리는 길(`buildParametric` 이 `null`)                   | 빌더 · 기본 도형을 찾는 방법(`Map` · `Object.hasOwn`)                    |
| 저장 형식의 스키마(`twinScreenImageTargetSchema` 의 UUID)                              | 포트 문서와 가짜 host 의 id                                              |
| 표지의 꼴(16자), 생성 파일(`catalog-rows.ts`)과 그것을 견주는 시험, 다시 쓰는 명령     | 표지의 재료                                                              |
| `createFakeHost(seed, overrides)` 의 인자와 `state` · `setValues`                      | 변경을 붙드는 길(`hold` · `release`), 거절 씨앗, 바인딩 검사, id 의 꼴   |
| `TwinCanvas` 의 props · 핸들 · effect                                                  | 모듈 수준의 씬 그래프 함수가 있는 파일                                   |
| 선택 도구 막대의 단추와 문구                                                           | 막대가 둘로 갈리고 자리를 본문이 잡는다                                  |
| `TwinLimits` 의 세 항목과 기본값                                                       | 쓸 수 없는 값의 처리, 문구의 반올림, L1 조각의 `maxBytes`                |
| 경계 시험의 읽는 방법(`reachable` · `valueSpecifiers`)                                 | `core` 의 패키지 규칙(허용 목록), node 환경에서의 실행, 시험 도구 목록   |

### 2.4 함정

1. **가짜 host 의 변경은 마이크로태스크 하나에 끝난다.** 저장 요청이 도는 틈을 시험이 만들 수 없다. 대역을 먼저 고쳐야(Phase 1) L1 · L2 의 재현 시험을 쓸 수 있다
2. **`testing` 진입점은 시험 틀을 가져오지 않는다**(`boundary.test.ts` 의 "testing entry"). 적합성 건(L6)은 훅을 그려야 하므로 렌더 도구를 인자로 받는다. 가짜 host 가 스키마로 바인딩을 검사하면 그 진입점이 닿는 패키지에 `zod` 가 더해진다(지금은 `react` 하나다). `zod` 는 피어 의존이라 받아 쓰는 쪽에 늘 있다
3. **표지의 재료를 바꾸면 내장 에셋 113개의 표지가 모두 바뀐다.** 받아 쓰는 쪽이 구워 둔 썸네일이 모두 '낡음' 이 되고, 한 번 다시 구워야 한다. 재료를 바꾸는 일(L5)과 생성 파일의 열을 빼는 일(L10)을 이웃한 Phase 에 두어 생성 파일을 다시 쓰는 횟수를 줄인다
4. **끝난 뒤의 표시는 배열의 참조로 판정한다**(D3). 세션이 고칠 때마다 새 배열을 만든다는 것에 기댄다. 그 성질을 시험으로 고정한다
5. **`SelectionToolbar` 는 스스로 `absolute` 로 자리를 잡는다.** 막대가 둘이 되면 같은 자리에 겹친다. 자리는 본문(`TwinSceneEditorBody`)이 잡고 막대는 자리를 모르게 한다
6. **Playwright 는 데모 앱에서 돈다.** 서버가 없어 저장 충돌 · 떠나기 확인 같은 흐름이 없다. 그 흐름은 훅의 시험과 받아 쓰는 앱의 브라우저 시험이 본다. 캔버스를 눌러 고르기 · 기즈모 끌기는 WebGL 의 좌표에 기대어 흔들린다(§8)
7. **`look.testing.ts` 가 three 를 가져오게 된다**(L5). 시험 도구 파일이라 묶음과 타입 빌드에 들지 않는다. `core` 는 생성 파일만 읽으므로 `core` 의 경계 규칙이 깨지지 않는지 그 Phase 에서 본다
8. **WebGL 이 느린 기기에서 Playwright 를 병렬로 돌리면 시간 초과로 실패한다.** 그런 기기에서는 `./e2e --workers=1` 로 돌린다

## 3. 결정 사항

| ID  | 결정                                                                                                                                                                                                                                                                | 이유                                                                                                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | `0.8.0` 한 번으로 낸다. `main` 에서 진행하고 push · 태그는 사용자가 한다                                                                                                                                                                                            | 사용자 결정(§1). 앞 플랜과 같다                                                                                                                                                                                                                             |
| D2  | 결함을 고치는 Phase 는 재현 시험을 먼저 쓰고, 고치기 전에 실패하는 것을 본 뒤 고친다                                                                                                                                                                                | 검토의 지적은 코드를 읽어 얻은 것이다. 실패하는 시험이 있어야 결함이 사실이고 고친 것이 맞다                                                                                                                                                                |
| D3  | L1: `save()` 가 시작할 때 보낸 `nodes` · `bindings` 배열의 참조를 들고, 끝났을 때 세션의 지금 배열이 그것과 같을 때만 그 표시를 내린다. 저장 중의 편집은 막지 않는다                                                                                                | 함정 4. 개정 번호를 따로 세지 않아도 된다. 편집을 막으면 저장이 느린 host 에서 손이 멈춘다. 내용이 같아도 참조가 다르면 표시가 남는데, 안전한 쪽으로 틀린다                                                                                                 |
| D4  | L2: 훅이 저장 전체(검사부터 바인딩까지)의 진행을 자기 상태로 들고, 진행 중의 `save()` 는 아무것도 하지 않는다. 기대 버전은 세션이 읽은 버전이다(싣기 · 저장 · 다시 불러오기 · 덮어쓰기 때 바뀐다). host 의 `scene.version` 을 저장에 쓰지 않는다                    | 기대 버전은 "세션의 문서가 어느 버전에서 나왔는가" 다. host 의 캐시가 뒤에서 바뀌어도 세션의 문서는 그대로다. host 가 저장 뒤 캐시를 고치는지에도 기대지 않는다                                                                                             |
| D5  | L3: 빌더는 `Map` 으로, 기본 도형은 `Object.hasOwn` 으로 찾는다. 프로토타입 키는 모르는 id 로 다룬다(자리 표시). 파서는 그 노드를 버리지 않는다                                                                                                                      | 지금도 모르는 빌더 id 의 노드를 남긴다(라이브러리를 내려도 배치가 사라지지 않는다). 같은 길에 태운다                                                                                                                                                        |
| D6  | L4: 스키마의 UUID 는 그대로 둔다. 포트 문서에 적고 가짜 host 가 UUID 꼴의 id 를 낸다                                                                                                                                                                                | 스키마는 저장 형식이고 받아 쓰는 쪽의 서버가 그것으로 검사한다. 넓히면 저장된 자료의 약속이 바뀐다                                                                                                                                                          |
| D7  | L5: 재질의 재료를 실제 `parametricMaterial` 의 결과로 바꾸고, three 의 판(`REVISION`)을 재료에 넣는다. 그리는 코드에 글자로 적힌 값을 `THUMBNAIL_STYLE` 로 옮기고, 코드를 고칠 때 손으로 올리는 숫자(`revision`)를 둔다. `screens` · `environment` 는 재료에서 뺀다 | 코드의 글자를 지문에 넣을 수는 없다(묶는 방식에 따라 달라진다). 결과와 판으로 닿는 데까지 닿고, 남는 것은 사람이 올리는 숫자로 드러낸다. 문서의 약속도 그만큼으로 좁힌다                                                                                    |
| D8  | L6: 가짜 host 에 변경을 붙드는 길(`hold` · `release`) · 값의 거절 씨앗 · 바인딩 검사를 넣는다. 적합성 건은 `@cvprun/twin/testing` 의 `twinHostContract` 로 내고 가짜 host 와 데모 host 에 돌린다. 데모 host 의 `isPending` 은 그대로 둔다                           | 함정 1 · 2. 적합성 건은 앞 플랜(`ownership-roadmap.md` §8)이 이후 과제로 남긴 것이다. 데모 host 의 변경은 정말 곧바로 끝나므로 거짓 `isPending` 이 사실이다. 데모는 저장소 밖의 것만 가져올 수 있어, 두 대역에 같은 건을 돌리려면 공개 진입점으로 내야 한다 |
| D9  | L7: 컴포넌트를 가르지 않는다. 모듈 수준의 씬 그래프 함수만 `src/lib/twin/scene-objects.ts` 로 옮기고(동작을 바꾸지 않는 이동) 실제 three 로 시험한다                                                                                                                | 그 함수들은 `THREE` 를 인자로 받고 `lib/` 만 가져온다. WebGL 없이 돈다. effect 20개를 훅으로 가르는 일은 위험이 커서 따로 한다(§8)                                                                                                                          |
| D10 | L10: `params_schema` · `anim_slots` 를 `TwinAsset` 과 내장 카탈로그의 행에서 지운다(Breaking)                                                                                                                                                                       | 사용자 결정(§1). 읽는 곳이 없고, GLB 에셋을 더하는 host 가 쓰이지 않는 열을 지어내야 한다. `core` 가 가벼워진다                                                                                                                                             |
| D11 | L11: 씬 도구를 새 조각 `SceneToolbar` 로 내고, 쓸 수 있으면(`canAuthor`) 늘 보인다. 두 막대의 자리는 본문이 잡는다(Breaking)                                                                                                                                        | 사용자 결정(§1). 함정 5                                                                                                                                                                                                                                     |
| D12 | L13: host 가 준 한도가 쓸 수 없는 값이면 `RangeError` 를 던진다(빠진 항목은 기본값). 문구는 내림으로 적는다. L1 조각 둘의 `maxBytes` 는 필수 prop 이다. `TWIN_MODEL_NAME_MAX` 를 `core` 가 낸다                                                                     | 조용한 대체는 "최대 200 MiB" 라고 보이고 서버가 올린 뒤에 거절하게 만든다. 잘못된 값은 host 를 짜는 사람이 곧바로 보아야 한다. 내림이면 문구의 값 이하인 파일은 늘 통과한다                                                                                 |
| D13 | L14: `core` 가 닿는 패키지는 허용 목록(`zod`)으로 본다. `core` 를 node 환경에서 실제로 돌리는 시험을 둔다                                                                                                                                                           | 이름의 목록으로는 새 패키지 · 새 전역을 막지 못한다. 돌려 보는 것이 가장 넓게 잡는다                                                                                                                                                                        |
| D14 | L15: 진입점이 내는 값 이름의 목록을 스냅숏으로 고정한다. 타입 이름은 넣지 않는다                                                                                                                                                                                    | 실행할 때의 이름은 `Object.keys` 로 읽힌다. `export *` 로 새 이름이 새는 것과 이름이 지워지는 것이 diff 에 보인다. 타입 이름은 `docs/guides/api.md` 가 적는다                                                                                               |
| D15 | Playwright 에 넷을 더한다: 빈 씬에서 벽 그리기 · 평면도 깔기와 걷기 · 각본 고치기와 지우기 · 기록 지우기. 캔버스를 눌러 고르기와 기즈모 끌기는 더하지 않는다                                                                                                        | 함정 6                                                                                                                                                                                                                                                      |
| D16 | 커버리지 도구를 의존성에 더하지 않는다. 재는 때만 `--no-save` 로 설치하고 `./npm prune` 으로 걷는다                                                                                                                                                                 | 이 플랜의 앞뒤를 견주는 데만 쓴다                                                                                                                                                                                                                           |

## 4. 설계

### 4.1 host 대역 (L4 · L6)

`src/host/fake-host.ts`:

```ts
export interface FakeTwinHostSeed {
  // …지금 것
  /** 값 쓰기가 거절할 키. 그 키는 메모리에 쓰지 않고 답의 `rejected` 에 싣는다. */
  rejectValueKeys?: readonly string[];
}

export interface FakeTwinHost extends TwinHost {
  // …지금 것
  /** 뒤따르는 변경을 `release()` 까지 붙든다. 붙든 동안 그 변경의 `isPending` 이 참이다. */
  hold(): void;
  /** 붙든 변경을 부른 차례대로 끝낸다. */
  release(): void;
}
```

- 붙드는 대상은 포트의 변경 전부다: `useSaveDocument` · `useReplaceBindings` · `saveThumbnail` · `writeValues` 와 모델 · 화면 그림 · 각본 · 기록의 변경. `hold()` 를 부르지 않으면 지금처럼 곧바로 끝난다
- `isPending` 은 진행 중인 변경의 수를 `useSyncExternalStore` 로 읽는다. `done()` 도우미를 훅으로 바꾼다
- `useReplaceBindings` 는 `twinBindingsReplaceSchema` 로 검사하고, 어긋나면 `FakeHostError('invalid_bindings')` 를 던진다
- id 는 UUID 꼴로 낸다: `00000000-0000-4000-8000-` 뒤에 12자리 일련번호. 바인딩 · 모델 · 화면 그림 · 각본 · 기록이 같은 길을 쓴다. 기본 씬의 id(`scene-1`)는 그대로 둔다(씬 id 는 스키마가 보지 않는다)

`src/host/host-contract.ts`(새 파일. `src/testing.ts` 가 낸다):

```ts
export interface TwinHostContractHarness {
  /** Testing Library 의 `renderHook` 과 같은 꼴이다. host 가 필요로 하는 Provider 로 감싼 것을 준다. */
  renderHook<T>(read: () => T): {result: {current: T}};
  act(run: () => void | Promise<void>): Promise<void>;
}

export interface TwinHostContractOptions {
  /** 건마다 새 host 를 만든다. 씬은 문서 하나를 가진 쓸 수 있는 씬이다. */
  create(): {host: TwinHost; sceneId: string};
  harness: TwinHostContractHarness;
}

export interface TwinHostContractCase {
  name: string;
  /** 어긋나면 무엇이 어긋났는지 적은 `Error` 를 던진다. */
  run(): Promise<void>;
}

export function twinHostContract(
  options: TwinHostContractOptions
): TwinHostContractCase[];
```

건은 포트 문서(`docs/guides/host-port.md`)의 문장과 한 줄씩 맞춘다.

| 건                                                                                                         | 문서의 자리          |
| ---------------------------------------------------------------------------------------------------------- | -------------------- |
| `useScene(sceneId)` 가 씬을 내고 다시 그려도 같은 객체다. 없는 id 는 `null` 이다(읽기 실패가 아니다)       | `useScene`           |
| 읽은 버전으로 저장하면 더 큰 `version` 을 준다                                                             | `useSaveDocument`    |
| 낡은 버전으로 저장하면 던지고, `saveConflict(error)` 가 서버의 지금 버전을 준다. 다른 오류에는 `null` 이다 | `saveConflict`       |
| `useReplaceBindings` 가 id 를 매긴 바인딩을 주고, 그 뒤 `useScene` 의 `bindings` 에 보인다                 | `useReplaceBindings` |
| `writeValues` 로 쓴 값이 `useValues` 에 보이고, 답이 `{rejected}` 의 꼴이다                                | `writeValues`        |
| `useAssets().data` 는 다시 그려도 같은 배열이다                                                            | `useAssets`          |

쓰는 쪽은 `for (const c of twinHostContract(…)) it(c.name, c.run)` 로 돌린다.

### 4.2 저장 (L1 · L2)

`src/editor/state/store.ts`:

```ts
/** 저장이 끝났다. 보낸 것이 지금 것일 때만 그 표시를 내린다(저장 중의 편집은 바뀐 것으로 남는다). */
markSaved(sent: {
  nodes: readonly TwinNode[];
  bindings: readonly TwinBindingInput[];
  /** 서버가 받은 바인딩(씬에 없는 노드의 것을 떨군 목록). 보낸 바인딩이 지금 것일 때만 이것으로 바꾼다. */
  savedBindings?: readonly TwinBindingInput[];
}): void;
```

- `sent.nodes === get().nodes` 이면 `dirty` 를 내린다. 아니면 그대로 둔다
- `sent.bindings === get().bindings` 이면 `bindingsDirty` 를 내리고, `savedBindings` 가 있으면 그것으로 바꾼다. 아니면 둘 다 그대로 둔다(다음 저장이 떨구기를 다시 한다)

`src/editor/hooks/useTwinSceneEditing.ts`:

- `savingRef`(진행 중 가드)와 `saving` 상태를 든다. `save()` 는 진행 중이면 곧바로 돌아온다. 반환의 `saving` 은 검사부터 바인딩까지 참이다
- `baseVersionRef` 에 세션의 문서가 나온 버전을 든다. 씬을 싣는 effect 가 `scene.version` 으로 세우고, 저장이 끝나면 `saved.version` 으로, 다시 불러오면 받은 씬의 버전으로 바꾼다. 요청은 `expectedVersion: overVersion ?? baseVersionRef.current` 를 보낸다
- `onSaved` 의 `nodes` · `bindings` 는 지금처럼 보낸 것이다

`docs/guides/host-port.md` 의 `useSaveDocument` 줄에 적는다: 라이브러리는 저장의 답(`version`)을 다음 저장의 기대 버전으로 쓴다. host 가 `useScene` 의 버전을 따라 올리지 않아도 된다(올리면 제목 줄 · 목록이 새 값을 보인다).

### 4.3 문서의 글자로 찾기 (L3)

- `src/lib/twin/parametric/index.ts`: `BY_ID` 를 `Map<string, ParametricBuilder>` 로 바꾼다. `getParametricBuilder` · `buildParametric` 이 그것을 읽는다
- `src/lib/twin/document.ts`: `isPrimitiveKind` 를 `Object.hasOwn(PRIMITIVE_DEFS, value)` 로 바꾼다
- 저장된 자료의 글자로 객체를 찾는 나머지 자리를 하나씩 본다. 입력이 자기 키로 좁혀진 뒤가 아니면 `Object.hasOwn` 으로 바꾼다

| 자리                                                                                                                                | 찾는 글자                                    |
| ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `src/lib/twin/environment/stage.ts:214`                                                                                             | 하늘의 프리셋                                |
| `src/lib/twin/environment/ground-texture.ts:147,195,205`                                                                            | 지면의 면 · 색조                             |
| `src/lib/twin/binding.ts:215`                                                                                                       | 바인딩 대상의 종류                           |
| `src/lib/twin/immersive-rig.ts:457` · `xr-panel.ts:110,131`                                                                         | 값 · 제공자의 상태                           |
| 빌더의 선택 매개변수(`cobot-kinematic.ts:126` · `floor-slab.ts:79` · `humanoid.ts:375` · `pipe-parts.ts:64` · `screen-panel.ts:30`) | `resolveParams` 가 선택지로 좁힌 값인지 본다 |

### 4.4 모습 표지 (L5)

`src/lib/twin/parametric/look.testing.ts` 의 재료:

```ts
const recipe = {
  mesh: {positions, normals, groups}, // 지금처럼 양자화한다. screens · environment 는 뺀다
  materials, // 키마다 parametricMaterial(THREE, key).toJSON() 에서 uuid · metadata 를 뺀 것
  style: THUMBNAIL_STYLE,
  three: THREE.REVISION,
};
```

- `lookOf(builder)` 는 굽는 쪽과 같은 함수로 메시를 짓는다: `buildParametric(builder.id, defaultParams(builder))`
- `src/lib/twin/thumbnail-style.ts` 에 더한다: `renderer: {antialias: true, pixelRatio: 1}` · `camera.near` · `camera.far` · `environment: 'room'` · `revision: 1`. `asset-thumbnail.ts` 가 글자 대신 이 값을 읽는다. `revision` 에는 "썸네일을 그리는 코드를 고쳐 그림이 달라지면 올린다" 고 적는다
- 생성 파일은 `UPDATE_TWIN_CATALOG=1 ./test run src/lib/twin/parametric/catalog.test.ts` 로 다시 쓴다
- `docs/guides/host-port.md` 의 문장을 좁힌다: 표지는 기본 매개변수의 메시 · 그 메시가 쓰는 재질의 결과 · 썸네일 설정 · three 의 판이 바뀌면 달라진다. 썸네일을 그리는 코드를 고칠 때는 `THUMBNAIL_STYLE.revision` 을 올린다

### 4.5 `TwinAsset` (L10)

- `src/types/twin.ts`: `TwinAsset` 은 아홉 열이다(`slug` · `name` · `category` · `tags` · `author` · `license` · `is_parametric` · `builder_id` · `bbox`). `TwinAssetAnimSlot` 은 `anim_slots` 만 쓰던 타입이라 함께 지운다(받아 쓰는 앱이 이 이름을 가져온다. Breaking)
- `src/lib/twin/parametric/seed.ts` · `catalog.ts` · `catalog-rows.ts`(생성 파일): 두 열을 뺀다
- `docs/guides/host-port.md` 의 표: `bbox` 의 쓰임을 코드대로 고친다(카드의 자리 표시 비율)

### 4.6 도구 막대 (L11)

```ts
// src/editor/components/SceneToolbar.tsx (새 L1 조각)
export interface SceneToolbarProps {
  onImportDxf?: () => void;
  drawing?: boolean;
  onDrawingChange?: (drawing: boolean) => void;
  underlayActive?: boolean;
  onUnderlayToggle?: () => void;
  className?: string;
}
```

- `SelectionToolbarProps` 에는 고른 것에 하는 일만 남는다(`onDuplicate` · `onDropToFloor` · `onAlign` · `onDelete` · `className`)
- 두 막대는 자리를 잡지 않는다(`absolute` 를 뺀다). `TwinSceneEditorBody` 가 캔버스의 왼쪽 아래에 자리 하나를 잡고 그 안에 씬 도구 → 선택 도구의 차례로 놓는다
- `useTwinSceneEditorScreen` 의 `body` 에 `sceneToolbar: SceneToolbarProps | null`(`canAuthor` 이면 있다)이 더해지고, `selectionToolbar` 는 `canAuthor && selectedIds.length > 0` 일 때 있다
- `src/editor.ts` 가 `SceneToolbar` · `SceneToolbarProps` 를 낸다

### 4.7 한도와 모델 가져오기 (L12 · L13)

- `resolveTwinLimits`: 항목이 `undefined` 이면 기본값, 그 밖에 유한한 양수가 아니면 `RangeError`(`TwinHost.limits.<이름> must be a finite positive number`)를 던진다
- `byteLimitText`: `Math.floor(amount * 10) / 10`. 5,000,000 B 는 "4.7 MiB" 다
- `ModelImportDialog` · `ScreenImageLibrary` 의 `maxBytes` 는 필수다. 훅(`useModelImport` · `useScreenImageLibrary`)이 내는 props 묶음에 이미 들어 있는지 보고, 없으면 넣는다
- `src/core.ts` 가 `TWIN_MODEL_NAME_MAX` 를 낸다
- 문구 `model.reject.tooManyTriangles` 는 `{{max}}` 를 받는다(`MODEL_LIMITS.maxTriangles` 를 그 언어의 숫자 표기로)
- `useModelImport` 의 `choose`: 부를 때마다 올리는 번호를 ref 에 들고, 검사가 끝났을 때 자기가 마지막이 아니면 결과 · 오류 · `inspecting` 을 건드리지 않는다

### 4.8 씬 그래프 함수 (L7)

`src/canvas/TwinCanvas.tsx` 의 모듈 수준 함수를 `src/lib/twin/scene-objects.ts` 로 글자 그대로 옮긴다: `glbUrl` · `geometrySignature` · `loadGlb` · `populate` · `setFlow` · `syncScreenPlanes` · `placeholder` · `forEachMaterial` · `setEmissive` · `applyTint` · `disposeChildren` · `cameraFov` · `syncCameraHelper` 와 그 타입(`GlbUrls`). 이 함수들이 가져오는 것은 모두 `@/lib/` 다. `TwinCanvas.tsx` 는 그것을 가져와 쓴다. 본문은 고치지 않는다.

### 4.9 경계 · 포장 (L14 · L15)

- `src/boundary.test.ts`: `core` 에서 닿는 모듈이 값으로 가져오는 패키지는 `['zod']` 뿐이다(허용 목록). DOM 전역의 이름에 `self` · `location` · `FileReader` · `DOMParser` · `ResizeObserver` · `XMLHttpRequest` 를 더한다
- `src/core.node.test.ts`(새 파일, `// @vitest-environment node`): `@/core` 를 가져와 내장 카탈로그 · 문서 파서 · 스키마 · 빌더 113종의 기본 메시 · 시뮬레이션 한 걸음을 돌리고, `window` · `document` 가 없는 것을 함께 본다
- L1 규칙: L1 파일에서 닿는 모듈(값 가져오기)에 host 를 읽는 모듈(`src/host/hooks.ts` · `src/host/context.ts`)과 세션 스토어(`src/editor/state/`)가 없다
- 시험 도구 목록: 손으로 적은 둘에 `src/host/story.tsx` · `src/host/story-scene.ts` 와 타입 빌드가 빼는 꼴(`*.testing.ts` · `testing.tsx`)을 더한다. 제품 진입점에서 닿지 않아야 한다
- `src/dependencies.test.ts`: `zod` 는 `peerDependencies` 에만 있고 `dependencies` 에 없다. `devDependencies` 의 범위가 피어의 범위와 같다
- `tsconfig.lib.json` 의 `exclude` 에 `src/host/story.tsx` · `src/host/story-scene.ts` 를 더한다. `scripts/pack-check.mjs` 의 허용 목록이 `dist-lib/**/story*.d.ts` 를 거절한다
- `scripts/pack-check.mjs` 의 스모크: 설치한 tarball 에서 `node --input-type=module -e "await import('@cvprun/twin/core')"` 가 끝난다
- `src/test/contract/exports.test.ts`(새 파일): 다섯 진입점의 `Object.keys(...)` 를 정렬해 스냅숏으로 둔다

### 4.10 문서와 변경 기록

- `CHANGELOG.md` 의 `0.8.0` 절(영어). Breaking changes: `TwinAsset` 의 두 열과 `TwinAssetAnimSlot` 타입, 도구 막대, L1 조각의 `maxBytes`, `resolveTwinLimits` 의 `RangeError`, 가짜 host 의 id, 표지의 값(다시 굽기). Additions: `SceneToolbar`, `twinHostContract`, `hold` · `release` · `rejectValueKeys`, `TWIN_MODEL_NAME_MAX`. Fixes: L1 · L2 · L3 · L12 · L13 의 반올림
- `docs/guides/api.md` · `host-port.md` · `README.md` · `README.ko.md` · `CLAUDE.md`(경계 절)

## 5. 진행 방식 (모든 Phase 공통)

1. 결함을 고치는 Phase 는 재현 시험을 먼저 쓰고 실패를 본다(D2). 실패하지 않으면 지적이 틀린 것이다. 그 사실을 Phase 아래에 적고 그 항목을 닫는다
2. 구현한다. 엔진의 동작은 지적이 가리킨 것만 바꾼다
3. `./run format` → `./check-all.sh --skip e2e` 통과를 본다. 화면이나 `demo/` 가 바뀐 Phase 는 `./e2e --workers=1` 도 본다
4. 이 파일의 체크리스트를 고친다(`[ ]` → `[x]`). 구현하며 드러난 사실은 그 Phase 아래 "구현 중 드러난 것" 에 적는다
5. `/git-commit` 으로 커밋한다. Phase 하나가 커밋 하나다
6. 공개 저장소다. 비밀 · 사람 이름 · 다른 저장소의 경로를 적지 않는다

## 6. Phase

### Phase 0 — 플랜 등록과 기준

- [x] `CLAUDE.md` 의 "진행 중인 플랜" 에 이 플랜의 줄을 더한다(플랜을 쓰면서 더했다)
- [x] 앞 플랜(`ownership-roadmap.md`)의 상태 줄과 `CLAUDE.md` 의 그 줄이 "push · 태그 · 게시 대기" 로 남아 있다. `0.7.0` 은 게시가 끝났으므로 그렇게 고친다
- [x] `./check-all.sh --skip e2e` 와 `./e2e --workers=1` 이 통과하는지 본다. 시험 수가 §2.1 과 같은지 본다(215 파일 · 2,974건 · Playwright 20건)
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 기준은 §2.1 과 같다(시험 215 파일 · 2,974건, Playwright 20건 통과)
- SSH 로 X 디스플레이를 전달받은 세션(`DISPLAY=localhost:10.0` 꼴)에서는 헤드리스 Chromium 이 그 디스플레이로 GL 을 열려다 WebGL 컨텍스트를 만들지 못한다(`BindToCurrentSequence failed`). `pack` 의 브라우저 스모크와 Playwright 가 실패한다. 그런 세션에서는 `env -u DISPLAY ./check-all.sh --skip e2e` · `env -u DISPLAY ./e2e --workers=1` 로 돌린다

### Phase 1 — host 대역이 지연과 거절을 흉내 낸다 (L4 · L6)

- [x] `src/host/fake-host.ts`: `hold()` · `release()` 와 진행 중인 수를 읽는 `isPending`(§4.1). `hold()` 를 부르지 않으면 동작이 지금과 같다
- [x] `rejectValueKeys` 씨앗: 그 키는 쓰지 않고 `rejected` 에 싣는다
- [x] `useReplaceBindings` 가 `twinBindingsReplaceSchema` 로 검사한다
- [x] id 를 UUID 꼴로 낸다. 저장소의 시험 · 스토리에 글자로 적힌 `image-1` · `binding-1` 등을 고친다(`git grep -nE "'(image|binding|model|scenario|recording)-[0-9]+'"`)
- [x] `demo/host/`: 바인딩 바꾸기가 같은 스키마로 검사한다
- [x] `src/boundary.test.ts` 의 "React 밖의 바깥 패키지" 건: 기대를 `['react', 'zod']` 로 고친다(함정 2)
- [x] 시험 `src/host/fake-host.test.tsx`: 붙든 동안 `isPending` 이 참이고 메모리가 그대로다 · `release()` 뒤 부른 차례대로 반영된다 · 거절 키가 `rejected` 에 오고 메모리에 없다 · 겹친 슬롯의 바인딩을 거절한다 · 올린 그림의 id 가 `twinScreenImageTargetSchema` 를 통과한다
- [x] 검증: `./test run src/host` 통과. 가짜 host 를 쓰는 기존 시험이 고친 id 말고는 그대로 통과한다
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 저장소의 시험이 글자로 적은 `image-1` · `model-1` 은 대부분 시험이 씨앗으로 넣은 행의 id 다(가짜 host 가 매긴 것이 아니다). 가짜 host 가 매긴 id 에 기댄 곳은 둘이었다(`fake-host.test.tsx` 의 바인딩 id · `hooks.test.tsx` 의 모델 주소). 받은 id 를 쓰게 고쳤다
- 바인딩 검사가 시험 하나를 잡았다. `useTwinSceneEditing.test.tsx` 가 서버의 행(`id` 가 있다)을 세션의 바인딩으로 넣어 보냈고, 스키마는 모르는 열을 거절한다. 시험이 세션의 꼴(`id` 없음)을 넣게 고쳤다
- 값 쓰기가 모두 거절되면 값의 객체를 그대로 둔다(포트의 약속: 바뀐 것이 없으면 앞의 객체다)
- 시험은 2,974건에서 2,981건이 됐다(가짜 host 6건 · 데모 host 1건)

### Phase 2 — host 적합성 건 (L6)

- [x] `src/host/host-contract.ts` 와 `src/testing.ts` 의 내보내기(§4.1). 이 파일은 `react` 와 타입만 가져온다
- [x] 건 여섯을 쓴다. 어긋나면 던지는 `Error` 의 글에 건의 이름과 본 값을 싣는다
- [x] `src/host/fake-host.test.tsx` 와 `demo/host/host.test.tsx` 가 건을 돌린다
- [x] 건이 실제로 잡는지 본다: 가짜 host 의 `saveConflict` 가 늘 `null` 을 주게 잠깐 고쳐 그 건이 실패하는 것을 보고 되돌린다
- [x] `src/boundary.test.ts` 의 시험 도구 목록에 `src/host/host-contract.ts` 를 더한다(제품 진입점에서 닿지 않는다)
- [x] `docs/guides/api.md` 의 `testing` 절에 `twinHostContract` 를 적는다
- [x] 검증: `./test run src/host demo/host` 통과
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 건의 이름과 오류 글은 영어로 적었다(받아 쓰는 쪽의 시험 보고서에 그대로 실린다)
- `create()` 의 답에 `missingSceneId`(선택)를 더했다. 씬 id 가 정해진 꼴(UUID 등)인 host 가 없는 씬의 id 를 그 꼴로 준다
- "잠깐 고쳐 실패하는 것을 본다" 는 남는 시험 둘로 바꿨다. 충돌을 읽지 못하는 host 와 읽을 때마다 새 목록을 내는 host 를 건이 잡는다(`fake-host.test.tsx`)
- 건은 편집기가 보내는 꼴(`serializeTwinDocument`)로 문서를 저장한다. 그래서 `host-contract.ts` 는 `lib/twin/document` 를 값으로 가져온다(가짜 host 도 같은 모듈을 가져온다)
- 시험은 2,995건이 됐다(가짜 host 8건 · 데모 host 6건)

### Phase 3 — 저장이 저장 중의 편집을 지키고 겹치지 않는다 (L1 · L2)

- [x] 재현 시험을 먼저 쓴다(`src/editor/hooks/useTwinSceneEditing.test.tsx`, 가짜 host 의 `hold`). 고치기 전에 실패하는 것을 본다
  - 저장이 도는 동안 노드를 옮기면 끝난 뒤에도 `dirty` 가 참이고, 다음 저장이 그 이동을 보낸다
  - 저장이 도는 동안 바인딩을 더하면 끝난 뒤에도 세션에 남고 `bindingsDirty` 가 참이다
  - 저장이 도는 동안(문서 · 썸네일 · 바인딩 단계마다) `save()` 를 다시 불러도 요청이 더 가지 않는다
  - `saving` 은 바인딩 단계가 끝날 때까지 참이다
  - host 의 씬 버전이 저장 없이 올라가도(남의 저장) 세션이 읽은 버전을 보내 충돌이 난다
  - host 가 저장 뒤 `useScene` 의 버전을 올리지 않아도 다음 저장이 받은 버전을 보낸다
  - 다시 불러오기 · 덮어쓰기 뒤의 저장이 그 버전에서 이어진다
- [x] `src/editor/state/store.ts`: `markSaved(sent)`(§4.2). 스토어 시험에 "고칠 때마다 `nodes` · `bindings` 가 새 배열이다" 를 더한다(함정 4)
- [x] `src/editor/hooks/useTwinSceneEditing.ts`: 진행 중 가드 · `saving` 상태 · `baseVersionRef`
- [x] `markSaved` 를 부르는 다른 곳이 있으면 새 인자로 고친다(`git grep -n markSaved`)
- [x] `docs/guides/host-port.md` 의 `useSaveDocument` 줄과 `TwinDocumentSaved` 줄
- [x] 검증: 위 시험이 통과한다. 기존 저장 시험 14건이 고치지 않은 채 통과한다. `./e2e --workers=1` 통과
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 재현 시험 9건이 고치기 전에 모두 실패했다(저장 중의 이동 · 바인딩 셋 · 겹친 저장 · 기대 버전 다섯). 지적 L1 · L2 는 사실이다
- 바인딩을 보내지 않은 저장도 그사이에 더한 바인딩을 저장된 것으로 쳤다(`markSaved()` 가 `bindingsDirty` 를 조건 없이 내렸다). 같은 판정으로 고쳤다
- 문서 뒤의 바인딩 저장이 실패하면, 고치기 전에는 다음 저장이 옛 버전을 보내 자기 저장과 충돌했다(host 가 `useScene` 의 버전을 올리지 않으면). 문서가 저장되면 곧바로 세션의 기준 버전을 올린다
- 검사에서 막힌 저장은 `saving` 을 세우지 않는다(검사를 지난 뒤에 세운다)
- `markSaved` 의 인자가 바뀌어 `TwinEditorSaved` 타입을 `editor` 진입점으로 낸다(Breaking: `markSaved()` 를 인자 없이 부를 수 없다)
- **Phase 1 의 회귀를 이 Phase 의 Playwright 가 잡았다.** 데모 host 가 바인딩 스키마를 쓰게 되어 첫 조각이 `core` 의 스키마를 만들고, zod 가 `main.tsx` 본문의 `z.config({jitless: true})` 보다 먼저 eval 을 떠봐 모든 쪽이 CSP 위반을 냈다. 설정을 앱보다 먼저 가져오는 모듈(`demo/zod-jitless.ts`)로 옮기고 안내서에 받아 쓰는 쪽도 그렇게 하라고 적었다(커밋 `fix(demo)`). 데모를 고친 Phase 1 에서 Playwright 를 돌리지 않아 늦게 드러났다. 이 뒤로는 `demo/` 를 고친 Phase 도 Playwright 를 돌린다
- 시험은 3,008건이 됐다(저장 훅 11건 · 스토어 2건)

### Phase 4 — 문서의 글자가 프로토타입 키여도 안전하다 (L3)

- [x] 재현 시험을 먼저 쓴다. 고치기 전에 실패하는 것을 본다
  - `getParametricBuilder` · `buildParametric` 이 `toString` · `constructor` · `__proto__` · `valueOf` · `hasOwnProperty` 에 `undefined` · `null` 을 준다(`registry.test.ts`)
  - `parseTwinDocument` 가 `primitive: 'constructor'` 인 노드를 기본 도형으로 받지 않는다(`document.test.ts`)
  - `builderId: 'toString'` 인 노드를 가진 문서를 `NodeInspector` · `SceneNodeDetails` 가 던지지 않고 그린다
- [x] `parametric/index.ts` 와 `document.ts` 를 고친다(§4.3)
- [x] §4.3 의 표를 하나씩 본다. 자리마다 "좁혀진 값이다(근거)" 또는 "고쳤다" 를 이 Phase 아래에 적는다. 고친 자리에는 프로토타입 키의 시험을 더한다
- [x] `registry.test.ts` 의 "쓰레기 파라미터" 건에 선택 매개변수의 프로토타입 키를 더한다
- [x] 겹친 노드 id 를 본다: 같은 id 의 노드 둘을 가진 문서로 트리 · 선택 · 캔버스의 그룹이 어떻게 되는지 시험으로 적는다. 노드가 사라지거나 던지면 파서가 뒤에 온 것에 새 id 를 매기게 고친다. 받아 쓰는 앱의 문서 골든에는 겹친 id 의 건이 없다
- [x] 검증: `./test run src/lib/twin src/editor/components` 통과. `src/test/contract/` 의 계약 시험이 고치지 않은 채 통과한다
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 재현 시험이 고치기 전에 모두 실패했다: 빌더 찾기 다섯 키 · 기본 도형의 종류 넷(`toString` · `constructor` · `__proto__` · `hasOwnProperty`) · `NodeInspector` · `SceneNodeDetails`. 지적 L3 은 사실이다
- §4.3 의 표를 하나씩 본 결과:

  | 자리                                                              | 결과                                                                                                                                                                                                                                                                                                 |
  | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `environment/stage.ts:214` 하늘의 프리셋                          | 좁혀진 값이다. `sky-dome.ts:89` 가 `pick(params.preset, SKY_PRESET_OPTIONS, 'clear')` 로 고르고, `deriveEnvironment` 가 `resolveParams` 를 거친 매개변수로 빌더를 부른다                                                                                                                             |
  | `environment/ground-texture.ts:147,195,205` 지면의 면 · 색조      | 좁혀진 값이다. `ground-plane.ts:80,87` 이 `pick` 으로 고른다. `pick` 은 `Array.includes` 라 물려받은 키를 받지 않는다                                                                                                                                                                                |
  | `binding.ts:215` 바인딩 대상의 종류                               | **고쳤다.** host 가 돌려준 바인딩의 `kind` 가 그대로 온다. 모르는 종류(물려받은 키 포함)는 완성이 아니다(`Object.hasOwn`). 시험 4건을 더했다(고치기 전에 실패)                                                                                                                                       |
  | `immersive-rig.ts:457` · `xr-panel.ts:110,131` 값 · 제공자의 상태 | 좁혀진 값이다. 상태는 문서의 글자가 아니라 라이브러리가 계산한 값이다(`binding.ts:170` 의 `evaluate` · `useTwinLiveData.ts:176`)                                                                                                                                                                     |
  | 빌더의 선택 매개변수                                              | 좁혀진 값이다. `cobot-kinematic.ts:125` 는 `isRobotPresetId`(`includes`), `floor-slab.ts` · `humanoid.ts` · `display-panel.ts` · `video-wall.ts` 는 `pick`, `pipe-parts.ts` 의 축은 빌더가 정한 글자(`pipe-manifold.ts:91`)다. 빌더마다 선택 매개변수에 프로토타입 키를 넣는 시험을 더했다(113 빌더) |

- 표 밖에서 넓게 훑은 자리(`dxf/parse.ts` 의 단위 번호 · `vr-settings.ts` 의 정해진 키 · 단축키의 `event.code` · 화면의 상태색)는 자료의 글자가 아니거나 `?? null` 로 받는다. 고치지 않았다
- 겹친 노드 id 는 결함이었다. 같은 id 의 노드 둘을 가진 문서에서 하나를 지우면 둘 다 지워졌다(`removeSelected` 가 id 로 거른다). 캔버스는 id 마다 그룹 하나라 앞 노드가 그려지지 않는다. 파서가 먼저 온 노드의 id 를 지키고 뒤의 것에 새 id 를 매기게 고쳤다. 바인딩은 먼저 온 노드에 붙는다
- 시험은 3,139건이 됐다(빌더 공통 건이 113개 늘었다)

### Phase 5 — 모델 가져오기와 한도 (L12 · L13)

- [x] 재현 시험: 검사가 늦게 끝나는 A 를 고른 뒤 B 를 고르면 `file` 과 `inspection` 이 모두 B 의 것이다(`useModelImport.test.tsx`, 검사 함수를 미루는 대역). 고치기 전에 실패하는 것을 본다
- [x] `useModelImport.ts` 의 순서 가드(§4.7)
- [x] `limits.ts`: `resolveTwinLimits` 의 `RangeError` 와 `byteLimitText` 의 내림. 시험: 글자 · 0 · 무한대 · 음수는 던진다 · `undefined` 는 기본값 · 5,000,000 B 는 "4.7 MiB" · 문구의 값 이하인 크기는 검사를 통과한다
- [x] `ModelImportDialog` · `ScreenImageLibrary` 의 `maxBytes` 를 필수로 바꾸고 스토리 · 시험 · 조립을 고친다
- [x] `src/core.ts` 가 `TWIN_MODEL_NAME_MAX` 를 낸다
- [x] `ko.json` · `en.json` 의 `tooManyTriangles` 가 `{{max}}` 를 받고, 문구를 내는 곳이 `MODEL_LIMITS.maxTriangles` 를 넘긴다
- [x] 검증: `./test run src/lib/twin/limits src/editor` 통과
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 재현 시험이 고치기 전에 모두 실패했다: 늦게 끝난 앞 검사가 뒤 파일의 검사를 덮는 것 · 늦게 실패한 앞 검사가 뒤 파일의 오류로 남는 것 · 검사 중에 닫으면 늦은 검사가 비운 상태를 채우는 것(3건), 쓸 수 없는 한도 6종 · 반올림 문구 6건, 삼각형 문구 4건. 지적 L12 · L13 은 사실이다
- 뒤 파일을 검사하는 동안 앞 파일의 검사가 화면에 남아 있어 "가져오기" 가 앞 검사로 뒤 파일을 올릴 수 있었다. 고를 때 검사를 비운다(시험 1건)
- 닫힐 때 검사 번호를 올리는 일을 렌더에서 하면 lint(`react-hooks/refs`)가 막는다. 레이아웃 effect 에서 올린다(커밋 직후라 늦은 답이 끼어들지 못한다)
- 삼각형 문구는 `{{max}}` 를 받고, 그 값은 새 함수 `countLimitText(count, locale)`(`Intl.NumberFormat` 의 짧은 표기 · 내림)가 만든다. 기본 상한으로 그린 글자는 고치기 전과 같다(ko "300만" · en "3 million")
- `resolveTwinLimits` 가 던지게 되어 host 의 잘못된 한도는 편집기가 그리다가 드러난다(Breaking. 안내서에 적었다)
- `maxBytes` 를 필수로 바꾸니 스토리 셋 · 시험 넷이 따라 고쳐졌다. 훅의 묶음에는 이미 들어 있었다
- `core` 가 `TWIN_MODEL_NAME_MAX` · `countLimitText` 를 더 낸다
- 시험은 3,160건이 됐다

### Phase 6 — 모습 표지가 그리는 것을 따라간다 (L5)

- [x] 시험을 먼저 쓴다(`look.test.ts`). 고치기 전에 실패하는 것을 본다
  - `parametricMaterial` 의 결과가 달라지면(가짜 결과를 넣어) 표지가 달라진다
  - 재료에 three 의 판이 있다
  - `THUMBNAIL_STYLE.revision` 이 다르면 표지가 다르다
  - 메시의 `screens` 만 다른 두 메시의 표지가 같다
  - `lookOf(builder)` 가 `lookOfMesh(buildParametric(builder.id, defaultParams(builder)))` 와 같다
- [x] `look.testing.ts` 의 재료(§4.4). `core` 의 경계 건이 그대로 통과하는지 본다(함정 7)
- [x] `thumbnail-style.ts` 에 값을 더하고 `asset-thumbnail.ts` 가 그것을 읽는다. 그리는 결과는 바뀌지 않는다(값이 같다)
- [x] 생성 파일을 다시 쓴다. diff 에서 113개의 표지가 모두 바뀐 것을 본다
- [x] `docs/guides/host-port.md` 의 "카탈로그 썸네일" 을 고친다
- [x] 검증: `./test run src/lib/twin` 통과. `./e2e --workers=1` 의 15번(카드의 썸네일)이 통과한다
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 재현 시험 4건이 고치기 전에 실패했다: `parametricMaterial` 의 결과가 달라져도(대역으로 재질 하나를 양면으로) 표지가 그대로 · three 의 판이 재료에 없음 · `THUMBNAIL_STYLE.revision` 이 없음 · 화면이나 환경만 달라도 표지가 바뀜. 지적 L5 는 사실이다
- "`lookOf` 가 굽는 쪽과 같은 함수로 지은 메시의 표지다" 는 고치기 전에도 통과했다. 기본 매개변수에서는 `builder.build` 와 `buildParametric` 의 메시가 같다. 그래도 굽는 쪽과 같은 함수를 부르게 바꿨다(매개변수를 고르는 단계가 달라지면 갈라진다)
- 재질의 재료는 `material.toJSON()` 에서 `uuid` · `metadata` 를 뺀 것이다. 재질 표에 없던 `transparent` · `depthWrite` · `userData.lamp` · three 기본값(`envMapIntensity` 등)이 들어간다. three 를 올려 기본값이 바뀌어도 판이 함께 바뀌므로 표지가 바뀐다
- `look.testing.ts` 가 three 를 가져오지만 `core` 는 생성 파일(`catalog-rows.ts`)만 읽으므로 경계 시험이 고치지 않은 채 통과했다(함정 7)
- 생성 파일을 다시 쓰니 113개 표지가 모두 바뀌고 다른 열은 그대로였다. 그리는 결과는 같다(설정의 값을 옮겼을 뿐이다). Playwright 15번(카드 썸네일)이 통과했다
- 받아 쓰는 앱은 `0.8.0` 을 받은 뒤 모든 썸네일이 '낡음' 으로 보인다. 한 번 다시 굽는다(앱 플랜의 사용자 실행 항목)

### Phase 7 — `TwinAsset` 에서 읽지 않는 열을 뺀다 (L10)

- [x] `src/types/twin.ts` 와 `src/types/twin.test.ts`(열의 목록이 아홉이다)
- [x] `seed.ts` · `catalog.ts` · `catalog.test.ts` · `seed.test.ts` 를 고치고 생성 파일을 다시 쓴다
- [x] 시험 · 스토리 · 데모가 적은 두 열을 지운다(`git grep -n "params_schema\|anim_slots"` 가 0줄이다)
- [x] `TwinAssetAnimSlot` 타입을 지운다(지금 쓰는 곳은 `TwinAsset.anim_slots` 하나다)
- [x] `./node scripts/entry-weight.mjs` 로 `core` 의 무게를 앞뒤로 재어 이 Phase 아래에 적는다
- [x] `docs/guides/host-port.md` 의 행 표와 `docs/guides/api.md`
- [x] 검증: `./test run src/types src/lib/twin/parametric` 통과. `./run pack:check` 통과
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 화면 코드는 두 열을 읽지 않았다(지운 뒤 타입 검사가 시험 · 생성 파일 밖에서 오류를 내지 않았다). 지적 L10 은 사실이다
- `core` 의 `builtinTwinAssets` 를 가져오는 묶음이 62,815 B 에서 19,082 B 로 줄었다(생성 파일이 3,664줄 줄었다). 나머지 경우는 그대로다. 한도를 80,000 B 에서 32,000 B 로 낮추고 `publishing.md` 의 "묶음 무게" 표를 고쳤다(빼낸 열이 되돌아오면 `pack:check` 가 잡는다)
- `seed.test.ts` 에 "매개변수 정의 · 애니메이션 채널을 행에 싣지 않는다"(행의 열 아홉을 본다)를 더했다
- `CHANGELOG.md` 의 `0.7.0` 절에 있는 옛 열 목록은 그 판의 기록이라 고치지 않았다. 바뀐 것은 Phase 13 의 `0.8.0` 절에 적는다
- `git grep` 으로 두 이름이 남은 곳은 플랜 문서와 `CHANGELOG.md` 의 옛 절뿐이다

### Phase 8 — 씬 도구를 선택에서 뗀다 (L11)

- [x] `src/editor/components/SceneToolbar.tsx` 와 그 스토리 · 시험(처리기가 없으면 그 단추가 없다 · 눌린 상태 · `!drawing` 으로 부른다)
- [x] `SelectionToolbar.tsx` 에서 씬 도구를 빼고 스토리 · 시험을 고친다
- [x] `TwinSceneEditorBody.tsx` 가 자리를 잡고 두 막대를 놓는다(§4.6). 좁은 화면에서 두 막대가 줄을 바꿔도 캔버스 밖으로 나가지 않는지 스토리로 본다
- [x] `useTwinSceneEditorScreen.ts`: `sceneToolbar` 를 내고 `selectionToolbar` 의 조건은 그대로 둔다. 시험: 고른 것이 없어도 `sceneToolbar` 가 있다 · 읽기 전용이면 둘 다 `null` 이다
- [x] `src/editor.ts` 의 내보내기와 `src/index.test.ts`
- [x] Playwright: "빈 씬에서 벽 그리기를 켜고 두 점을 찍으면 벽이 선다"(D15). 고르지 않은 상태에서 도구가 보이는 것을 함께 본다
- [x] `docs/guides/api.md`
- [x] 검증: `./test run src/editor` 와 `./e2e --workers=1` 통과
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 고치기 전에는 빈 씬에서 도면 가져오기 · 벽 그리기 · 평면도 단추가 보이지 않았다(씬 도구가 `selectedIds.length > 0` 에 묶여 있었다). 고를 것이 없는 빈 씬에서는 끌어 놓기 말고는 첫 노드를 만들 길이 없었다. 지적 L11 은 사실이다
- 두 막대에 `role="toolbar"` 와 이름(`editor.sceneTools` "씬 도구" · `editor.selectionTools` "선택 도구")을 달았다. 시험과 Playwright 가 이 이름으로 막대를 찾는다
- 본문의 자리는 `pointer-events-none` 이고 막대만 `pointer-events-auto` 다. 막대 사이의 빈 곳이 캔버스의 끌기 · 고르기를 막지 않는다
- 좁은 캔버스에서 두 막대가 줄을 바꾸는 모습은 `SceneToolbar` 의 스토리 `WithSelectionInNarrowCanvas` 로 본다
- Playwright 19번은 빈 씬에서 고르지 않고 벽 하나를 그리고 저장해 내보낸 파일의 첫 노드가 `interior-wall` 인지 본다(내보내기는 저장된 문서를 싣는다). 브라우저 시험은 21건이 됐다
- 시험은 3,174건이 됐다(씬 도구 막대 4건 · 본문 4건 · 선택 도구 막대 1건을 바꿨다)

### Phase 9 — 씬 그래프 함수를 꺼내 시험한다 (L7 · L9)

- [x] 함수를 `src/lib/twin/scene-objects.ts` 로 옮긴다(§4.8). 옮긴 본문이 글자 그대로인지 `git diff --color-moved` 로 본다
- [x] 시험 `src/lib/twin/scene-objects.test.ts`(실제 three, GLB 로더는 `vi.mock`)
  - `geometrySignature`: 매개변수 · 애니메이션의 매개변수 · GLB 의 주소가 바뀌면 달라지고, 같으면 같다
  - `populate`: 기본 도형은 메시 하나 · 아는 빌더는 `materialOrder` 의 차례로 재질을 가진 메시 · 모르는 빌더(`nope` · `toString`)는 자리 표시 · 주소가 없는 에셋은 자리 표시 · 주소가 있으면 로더가 준 것의 사본 · 받는 사이에 취소되면 그룹에 더하지 않는다
  - `setEmissive` 는 `userData.lamp` 재질을 건너뛴다 · `applyTint` · `setFlow` · `syncScreenPlanes`(화면 수가 맞고 남는 것을 치운다)
- [x] 시험 `src/lib/twin/asset-loader.test.ts`(`fetch` 와 `GLTFLoader` 대역): 두 번째는 캐시에서 온다 · 겹친 요청은 하나로 합친다 · 실패는 `null` 이고 다음에 다시 받는다 · 48개를 넘으면 가장 오래 안 쓴 것을 버리고 치운다
- [x] 시험 `src/lib/twin/parametric/geometry.test.ts`: `toBufferGeometry` 의 속성 · 그룹, `parametricMaterial` 의 빛나는 재질(`userData.lamp`) · 비치는 재질(`depthWrite`)
- [x] 시험 `src/lib/twin/asset-thumbnail.test.ts`: `thumbnailCamera(bbox)` 가 상자를 화면 안에 담는다(납작한 것 · 긴 것 · 0 크기)
- [x] 시험 `src/lib/errors.test.ts`
- [x] 검증: `./test run src/lib src/canvas` 와 `./e2e --workers=1` 통과. `TwinCanvas.tsx` 의 줄 수와 커버리지를 다시 재어 적는다
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 옮긴 줄 392줄을 새 모듈과 한 줄씩 대조했다. 다른 것은 가져오기 줄과, `export` 를 붙여 prettier 가 줄을 바꾼 `setFlow` 의 머리 하나뿐이다. 두 상수(`FLOW_MARKERS` · `FRUSTUM_COLOR`)도 함께 옮겼다(`FLOW_MARKERS` 는 캔버스가 표시자를 흘릴 때도 읽어 내보낸다). 따로 떨어져 있던 서명의 주석은 `geometrySignature` 바로 위로 붙였다
- `TwinCanvas.tsx` 는 1,766줄에서 1,409줄이 됐다
- 시험 다섯 파일 · 47건을 더했다(`scene-objects` 25 · `asset-loader` 6 · `geometry` 6 · `errors` 5 · `thumbnailCamera` 의 화면 안 5). 모두 처음부터 통과했다. 이 Phase 는 결함이 아니라 시험이 빈 곳(L7 · L9)이라 재현 시험이 없다
- `thumbnailCamera` 는 이미 시험 6건이 있었다. 상자의 여덟 꼭짓점을 실제 카메라로 투영해 화면 안(|NDC| ≤ 1)인지 보는 건을 더했다(정육면체 · 납작한 판 · 긴 컨베이어 · 높은 탑 · 0 크기)
- 커버리지(`@vitest/coverage-v8@5.1.2` 를 `--no-save` 로 설치해 `./npx vitest run --coverage --coverage.provider=v8` 로 쟀다. 잰 뒤 `./npm prune` 으로 걷었다):

  | 파일                                     | 기준(§2.1)        | 지금                                                                       |
  | ---------------------------------------- | ----------------- | -------------------------------------------------------------------------- |
  | `src/canvas/TwinCanvas.tsx`              | 18.3% · 612 / 749 | 22.7% · 461 / 596                                                          |
  | `src/lib/twin/scene-objects.ts`(새 파일) | —                 | 98.7% · 2 / 153                                                            |
  | `src/lib/twin/asset-loader.ts`           | 14.9% · 40 / 47   | 93.6% · 3 / 47                                                             |
  | `src/lib/twin/parametric/geometry.ts`    | 5.3% · 18 / 19    | 100% · 0 / 19                                                              |
  | `src/lib/errors.ts`                      | 0% · 24 / 24      | 100% · 0 / 24                                                              |
  | `src/lib/twin/asset-thumbnail.ts`        | 10.7% · 92 / 103  | 10.6% · 93 / 104(렌더 세션은 WebGL 이 있어야 돈다. Playwright 15번이 돈다) |

- 전체 수치는 잰 범위에 따라 다르다. 기본 범위(시험이 읽은 파일, `demo/` 포함 373 파일)로 줄 93.8% · 분기 83.9% · 함수 88.9% 이고, `--coverage.include='src/**'`(스토리 등 시험이 읽지 않는 파일까지)로 줄 89.5% · 분기 83.7% · 함수 83.2% 다. §2.1 의 전체 수치를 어느 범위로 쟀는지 남기지 않았으므로 전체는 견주지 않고 파일별로 견준다. Phase 14 는 두 범위를 모두 적는다

### Phase 10 — 빌더의 매개변수가 메시에 닿는다 (L8)

- [x] `registry.test.ts` 에 빌더마다 도는 건을 더한다
  - 수치 매개변수마다: 나머지는 기본값으로 두고 그것만 최소 · 최대로 바꾸면 경계 상자나 정점이 달라진다
  - 선택 · 켬끔 매개변수마다: 값을 바꾸면 정점 · 재질 구간 · 화면 · 채널 가운데 하나가 달라진다
  - 섞인 극단 둘(짝수 번째는 최소 · 홀수 번째는 최대, 그리고 그 반대)에서 유한하고 바닥 위에 서며 정점 예산 안이다
- [x] 메시에 닿지 않는 것이 맞는 매개변수는 예외 목록(`PARAMS_WITHOUT_GEOMETRY`)에 까닭과 함께 적는다. 예외 목록의 항목이 실제로 닿지 않는지도 건이 본다(닿게 되면 목록에서 빼라고 실패한다)
- [x] 이 건이 찾은 빌더의 결함은 이 Phase 에서 고치고 아래에 적는다. 고친 빌더의 표지가 바뀌면 생성 파일을 다시 쓴다
- [x] 검증: `./test run src/lib/twin/parametric` 통과. 시험 시간이 앞보다 얼마나 늘었는지 적는다
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- `registry.test.ts` 에 빌더마다 도는 건 넷을 더했다(수치 매개변수 · 선택과 켬끔 매개변수 · 예외 목록 · 섞인 극단). 지문은 정점(0.1 mm 로 반올림) · 재질 구간 · 기준점 · 화면 · 환경이다
- 수치 매개변수의 대표 값은 최소 · 기본 · 최대만으로는 모자랐다. 한 바퀴를 도는 회전(`turntable.angle` 0~360° · `welding-positioner.rotate` · `turning-roller.rotate` · `pallet-wrapper.rotation` · `cobot-kinematic.j4` ±360°)은 양 끝이 같은 자세이고 기본값이 한 끝과 같아, 셋이 모두 같은 메시를 냈다. 삼분점을 더했다. 빌더의 결함이 아니다
- 다른 매개변수가 어떤 값일 때만 닿는 매개변수는 `PARAM_CONTEXT` 에 그 값을 적었다: `interior-wall` 의 개구부 넷(`opening` 이 `door` · `window` 일 때), `display-panel.hangerLength`(`mount` 가 `ceiling` 일 때)
- 예외 목록 `PARAMS_WITHOUT_GEOMETRY` 는 스무 항목이다: 순찰 둘(`patrol` · `patrolDistance`)을 가진 빌더 여덟(뷰어가 노드를 옮긴다), `scene-camera` 의 `fov` · `aspect` · `range`(프러스텀 선은 캔버스가 그린다), `cobot-kinematic.model`(프리셋이 하나뿐이다)
- 빌더 결함 둘을 찾아 고쳤다. 재현 시험을 먼저 써서 실패를 보았다
  - `roof-canopy`: 물매를 준 판의 낮은 끝은 중심보다 tan(물매) × 깊이/2 낮은데, 판 중심을 sin(물매) × 깊이/4 만 올렸다. 깊이 40 m · 물매 30° · 높이 2.2 m 에서 낮은 쪽이 바닥 아래 4.45 m 로 내려가고 앞 기둥의 높이가 음수가 됐다. 기본값(깊이 6 · 물매 8°)에서도 낮은 처마가 0.21 m 낮았다. 올리는 양을 tan(물매) × 깊이/2 로 고쳤다. 기본 모습이 바뀌어 생성 파일에서 이 빌더의 행 하나(`bbox.h` 5.298 → 5.511, 표지)가 바뀌었다
  - `sensor-post`: 헤드 높이의 하한이 기울기를 보지 않았다. 높이 0.3 m 에 헤드 0.3 m 를 −60° 숙이면 렌즈가 바닥 아래 0.13 m 로 내려갔다. 하한에 숙인 헤드의 축 끝(렌즈 앞 · 글랜드 뒤)이 내려가는 만큼을 더했다. 기본값의 모습은 그대로다
- 기본값의 정점 예산(15,000)을 극단에 그대로 대면 빌더 아홉이 넘는다(모두 최대의 `pallet-rack` 47,988 · `pipe-rack` 22,260 · `shipping-container` 24,960 · `switchgear-row` 20,796 등). 부품이 그만큼 많은 것이지 결함이 아니므로, 극단에는 반복 수의 폭주를 잡는 따로의 예산(60,000)을 두고 섞인 극단과 모두 최소 · 모두 최대의 극단 건에 함께 걸었다. 모두 최소 · 모두 최대의 극단 건에는 바닥 단언도 더했다
- 시간: `registry.test.ts` 가 3.2초(1,257건)에서 7.2초(1,709건)로 늘었다. `./test run src/lib/twin/parametric` 는 약 10초(2,093건)다

### Phase 11 — 시험이 없는 화면과 흐름 (L9)

- [x] `src/viewer/components/ScenarioDialog.test.tsx` 와 스토리: 새로 열면 빈 각본이다 · 고칠 대상이면 그 값이 들어 있다 · 다른 대상으로 다시 열면 앞 각본의 이벤트가 남지 않는다 · 종류를 바꾸면 그 종류의 기본 모양이 된다 · 초로 넣은 값이 ms 로 나간다 · 제출이 이름과 각본을 준다 · 제출 중에는 단추가 꺼진다 · 오류 문구가 보인다
- [x] `src/editor/components/ModelImportDialog.test.tsx` 보강: 고르기 전 · 검사 중 · 거절 사유의 문구(크기가 보간된다) · 올리는 중에는 입력이 잠긴다 · 진행률
- [x] Playwright 셋(D15): 평면도를 깔고 걷는다 · 각본을 고치고 지운다 · 기록을 지운다
- [x] 검증: `./test run src/viewer/components src/editor/components` 와 `./e2e --workers=1` 통과
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- `ScenarioDialog.test.tsx` 는 12건이다. 계획한 여덟 가지에 더해 값 키가 없을 때의 안내 · 같은 대상으로 다시 열면 고치다 만 값을 버리는 것 · 이벤트 하나 지우기 · 이름 칸의 Enter 를 본다. 스토리는 다섯(새 각본 · 고치기 · 값 키 없음 · 저장 중 · 실패)이다
- `ModelImportDialog.test.tsx` 는 문구 대역이 호출을 남기게 해 거절 문구가 받은 한도(`byteLimitText(maxBytes)` · `countLimitText(MODEL_LIMITS.maxTriangles)`)를 보간하는지 본다. 검사 중에는 가져오기가 잠기는 것, 올리는 중에는 파일 · 단위 칸도 잠기는 것, 진행 막대의 값을 더했다
- 결함 둘을 찾아 고쳤다. 재현 시험을 먼저 써서 실패를 보았다
  - `src/ui/progress.tsx`: `value` 를 지시 막대의 위치에만 쓰고 Radix 의 Root 에 넘기지 않았다. 막대는 차도 보조 기술에는 진행률이 '알 수 없음'(`aria-valuenow` 없음)으로 읽혔다. Root 에도 넘긴다
  - `useTwinScenarioSet`: 각본 저장(만들기 · 고치기)이 실패하면 거부를 잡지 않았다. 대화상자의 `error` 칸을 채우는 곳도 없어 사용자는 사유를 보지 못했고 처리되지 않은 거부가 남았다. 이제 host 의 `errorText` 로 사유를 `dialog.error` 에 두고 대화상자를 연 채로 둔다. 대화상자를 다시 열거나 다시 저장하면 지운다. `TwinScenarioDialogState` 에 `error` 가 더해졌다(CHANGELOG 에 적는다)
- "평면도를 깔고 걷는다" 의 걷기는 깐 그림을 걷어 내는 것이다(`useFloorplanUnderlay` 의 `clear`). Playwright 20번은 그림을 깔고 · 벽 그리기 막대에서 폭을 바꾸고 · 씬이 바뀌지 않았음(저장하지 않은 변경 없음)을 보고 · 다시 눌러 걷는다
- 지우기 확인(`DeleteFileDialog`)의 역할은 `alertdialog` 가 아니라 `dialog` 다. Playwright 21 · 22번은 그 이름(각본 삭제 · 기록 삭제)으로 찾는다
- Playwright 는 24건이다(51초 남짓 → 1분 6초)

### Phase 12 — 경계 규칙과 포장 검사 (L14 · L15)

- [x] `core` 의 허용 목록과 DOM 전역의 이름(§4.9). 규칙이 잡는지 보는 건을 더한다(`@radix-ui/react-slot` 을 가져온 소스가 걸린다)
- [x] `src/core.node.test.ts`. node 환경에서 통과한다
- [x] L1 의 도달성 규칙. 걸리는 파일이 있으면 고치고, 고칠 수 없으면 까닭과 함께 예외 목록에 넣는다(지금 목록은 비어 있다)
- [x] 시험 도구 목록에 스토리 도구와 `*.testing.ts` 를 더한다
- [x] `src/dependencies.test.ts` 의 `zod` 건. `zod` 를 `dependencies` 로 잠깐 옮겨 실패하는 것을 보고 되돌린다
- [x] `tsconfig.lib.json` 과 `scripts/pack-check.mjs`(선언 거절 · node 스모크)
- [x] `src/test/contract/exports.test.ts` 와 그 스냅숏
- [x] 검증: `./test run src/boundary.test.ts src/dependencies.test.ts src/core.node.test.ts src/test/contract` 와 `./run pack:check` 통과. tarball 에 `story` 선언이 없다
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- core 의 규칙을 허용 목록(`CORE_ALLOWED_PACKAGES = ['zod']`)으로 뒤집었다. 지금 core 에서 닿는 모듈은 이 목록을 지킨다. 규칙이 잡는지는 글자 시험이 본다(`@radix-ui/react-slot` · `react` · 동적 `three/addons/…` 가 걸리고, `zod` · `import type … from 'three'` · `@/…` 는 넘는다)
- DOM 전역 여섯을 더해도 core 에서 걸리는 곳은 없었다. 같은 이름의 지역 선언이 있으면 그 파일에서 그 이름을 통째로 넘기는 한계는 남는다(정규식으로는 유효 범위를 가를 수 없다). 지금 core 에서 그 꼴로 넘어가는 파일은 없다
- `src/core.node.test.ts` 는 계획처럼 `// @vitest-environment node` 로 둘 수 없었다. 라이브러리 시험의 준비 파일(`src/test/setup.ts`)이 `Element` · `window` 를 고치므로 node 환경에서 시작부터 실패한다. vitest 에 준비 파일이 없는 `core-node` 프로젝트(`src/**/*.node.test.ts`)를 더하고 `lib` 프로젝트에서는 뺐다. 빌더 113종의 기본 메시를 포함해 117건이다
- L1 의 도달성 규칙에 걸리는 파일은 없었다. 규칙이 잡는지는 L1 부품(`ReplayBar`)이 `@/host/hooks` 를 다시 내는 도우미를 가져오게 잠깐 고쳐 보았다. 그 부품과 그것을 가져오는 `TwinViewerBody` 가 `src/host/hooks.ts` · `src/host/context.ts` 에 닿는다고 잡았다. 되돌렸다
- 시험 도구 목록은 대역 셋(`TEST_DOUBLE_FILES`, `src/testing.ts` 가 낸다)과 따로 `TEST_TOOL_FILES`(대역 + 스토리의 host · 씬)와 꼴(`*.testing.ts` · `testing.tsx`)로 두었다. 제품 진입점 넷에서 닿는 파일에 이것들이 없다
- `src/dependencies.test.ts` 의 zod 건은 `zod` 를 `dependencies` 에 잠깐 더해 실패하는 것을 보고 되돌렸다
- `scripts/pack-check.mjs` 는 세 저장소가 같은 파일로 쓰므로 이 저장소에만 맞는 줄을 넣지 않았다. 선언 거절은 꼴(`story*.d.ts` · `*.testing.d.ts` · `*.test.d.ts` · `*.stories.d.ts`)로 두고, Node 스모크는 `package.json` 의 `config.nodeSmokeEntries`(이 저장소는 `["./core"]`)가 있을 때만 돈다. 설치한 tarball 에서 `@cvprun/twin/core` 가 이름 85개를 내며 읽혔다. `dist-lib/host/` 에 `story` 선언이 없다. `docs/guides/publishing.md` 의 점검 표에 두 줄을 적었다
- `src/test/contract/exports.test.ts` 의 스냅숏은 처음 쓴 것이다(진입점 다섯 · 이름 347개). 고치는 절차는 이 폴더의 다른 계약 시험과 같다

### Phase 13 — 문서 · 변경 기록 · 버전

- [x] `CHANGELOG.md` 의 `0.8.0` 절(§4.10)
- [x] `docs/guides/api.md` · `host-port.md` · `README.md` · `README.ko.md` 가 Phase 1~12 의 결과와 맞는지 한 번에 읽는다
- [x] `CLAUDE.md` 의 "경계" 절(허용 목록 · node 환경 시험 · 시험 도구 목록)
- [x] 버전을 세 곳에서 올린다(`package.json` · `src/core.ts` 의 `VERSION` · 잠금 파일)
- [x] `./npm pack` 으로 tarball 을 만들어 받아 쓰는 앱의 플랜이 쓰게 둔다(저장소 밖의 폴더)
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- `CHANGELOG.md` 의 `0.8.0` 절은 §4.10 의 목록에 Phase 10 · 11 이 찾은 결함(`roof-canopy` · `sensor-post` · 각본 저장의 오류 · 진행 막대의 값)과 `roof-canopy` 의 `bbox.h` 변화, CSP 의 jitless 순서를 더했다. 적합성 건의 설명은 실제 건 여섯(씬 읽기 · 저장의 버전 · 낡은 저장과 충돌 · 바인딩 바꾸기 · 값 쓰기 · 에셋 목록)에 맞췄다
- 문서를 한 번에 읽어 낡은 곳 넷을 고쳤다: `README.md` · `README.ko.md` 의 jitless 문장(시작할 때 한 번 → 따로 둔 모듈을 가장 먼저 가져온다, Phase 1 뒤의 수정이 README 에 닿지 않았다), `api.md` 의 `ScreenImageLibrary` · `ModelImportDialog` 줄(`maxBytes?` 와 기본값 → 필수), `useTwinScenarioSet` 줄(`dialog.error`)
- `CLAUDE.md` 의 경계 절: core 의 허용 목록 · node 프로젝트와 Node 스모크 · L1 의 도달성 · 시험 도구 목록 · 진입점 이름의 스냅숏
- 버전은 `package.json` · `package-lock.json`(두 줄) · `src/core.ts` 의 `VERSION` 에서 올렸다
- tarball 은 `/home/zer0/Projects/cvp.run/.twin-tarballs/cvprun-twin-0.8.0.tgz` 다(1,588,240 B · 파일 996개 · `story` 선언 없음). 받아 쓰는 앱의 플랜이 `--no-save` 로 설치한다

### Phase 14 — 전체 검증

- [x] `./check-all.sh --skip e2e` 의 모든 단계가 통과한다
- [x] `./e2e --workers=1` 통과(20건 + 새 4건)
- [x] `env -u AI_AGENT -u CLAUDECODE NO_COLOR=1 ./test run` 의 출력에 콘솔 블록(`stdout |` · `stderr |`)과 미처리 예외가 없다
- [x] 커버리지를 다시 재어 §2.1 의 표와 나란히 적는다(D16)
- [x] 지적 15건마다 "재현 시험이 고치기 전에 실패했고 지금 통과한다" 또는 "지적이 틀렸다" 를 표로 적는다
- [x] 상태 줄을 "구현 완료 (날짜). push · 태그 · 게시 대기." 로 바꾸고 `CLAUDE.md` 의 줄을 고친다
- [x] `./run format` → `./check-all.sh --skip e2e` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- `./check-all.sh --skip e2e` 가 모든 단계를 통과한다(224 파일 · 3,821건, 앞은 215 파일 · 2,974건). `./e2e --workers=1` 은 24건이 통과한다(1분 6초, 앞은 20건). `env -u AI_AGENT -u CLAUDECODE NO_COLOR=1 ./test run` 의 출력에 `stdout |` · `stderr |` 블록과 미처리 예외가 없다
- 커버리지(`@vitest/coverage-v8@5.1.2` 를 `--no-save` 로 설치해 쟀고 `./npm prune` 으로 걷었다). 파일 · 폴더는 기본 범위(시험이 읽은 파일)로 견준다:

  | 폴더 · 파일                                   | 기준(§2.1)                         | 지금                               | 비고                                                                                                            |
  | --------------------------------------------- | ---------------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------------- |
  | 전체(기본 범위, `demo/` 포함 373 파일)        | 줄 90.5% · 분기 82.4% · 함수 88.0% | 줄 94.0% · 분기 84.6% · 함수 89.8% | §2.1 의 범위를 남기지 않았다. `--coverage.include='src/**'`(408 파일)로는 줄 89.7% · 분기 84.4% · 함수 84.1% 다 |
  | `src/canvas/TwinCanvas.tsx`                   | 18.3% · 612 / 749                  | 22.7% · 461 / 596                  | 씬 그래프 함수를 꺼냈다(1,766 → 1,409줄)                                                                        |
  | `src/lib/twin/scene-objects.ts`(새 파일)      | —                                  | 98.7% · 2 / 153                    |                                                                                                                 |
  | `src/lib/twin/asset-thumbnail.ts`             | 10.7% · 92 / 103                   | 10.6% · 93 / 104                   | 렌더 세션은 WebGL 이 있어야 돈다(Playwright 15번)                                                               |
  | `src/lib/twin/asset-loader.ts`                | 14.9% · 40 / 47                    | 93.6% · 3 / 47                     |                                                                                                                 |
  | `src/lib/twin/parametric/geometry.ts`         | 5.3% · 18 / 19                     | 100% · 0 / 19                      |                                                                                                                 |
  | `src/viewer/components/ScenarioDialog.tsx`    | 29.0% · 49 / 69                    | 73.9% · 18 / 69                    | 남은 줄은 램프 · 잡음의 칸 바꾸기                                                                               |
  | `src/editor/components/ModelImportDialog.tsx` | 40.7% · 32 / 54                    | 40.7% · 32 / 54                    | 남은 줄은 three 로 그리는 미리보기다. 새 건은 이미 덮인 줄의 다른 갈래(보간 · 잠금)를 본다                      |
  | `src/canvas/ThreeCanvas.tsx`                  | 40.8% · 45 / 76                    | 40.8% · 45 / 76                    | 범위 밖(§8)                                                                                                     |
  | `src/lib/errors.ts`                           | 0% · 24 / 24                       | 100% · 0 / 24                      |                                                                                                                 |
  | `src/lib/twin/parametric/`                    | 99.5% · 49 (131 파일)              | 99.8% · 20 (130 파일)              |                                                                                                                 |
  | `src/editor/`                                 | 91.7% · 93 (46 파일)               | 92.1% · 90 (47 파일)               |                                                                                                                 |
  | `src/viewer/`                                 | 90.4% · 69 (30 파일)               | 95.1% · 36 (30 파일)               |                                                                                                                 |

- 지적 15건의 결과. 지적이 틀린 것은 없었다. 결함은 재현 시험이 고치기 전에 실패한 것을 보았고, 시험이 빈 곳과 구조는 규칙이나 시험이 실제로 잡는지를 일부러 어겨 보았다:

  | 지적 | 갈래       | Phase  | 결과                                                                                                                                                                        |
  | ---- | ---------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | L1   | 결함       | 3      | 재현 시험(저장이 도는 동안의 편집 · 바인딩)이 고치기 전에 실패했고 지금 통과한다                                                                                            |
  | L2   | 결함       | 3      | 재현 시험(겹친 저장 · 기대 버전)이 고치기 전에 실패했고 지금 통과한다                                                                                                       |
  | L3   | 결함       | 4      | 재현 시험(프로토타입 키 · 겹친 id)이 고치기 전에 실패했고 지금 통과한다. 이미 좁혀진 값이었던 곳(무대 · 지면 무늬 · 상태 · 빌더의 선택 매개변수)은 Phase 4 에 적었다        |
  | L4   | 결함       | 1      | 재현 시험(올린 그림의 id 가 화면 바인딩의 스키마를 통과한다)이 고치기 전에 실패했고 지금 통과한다. Phase 14 에서 앞의 `fake-host.ts` 로 잠깐 바꿔 다시 실패를 보고 되돌렸다 |
  | L5   | 결함       | 6      | 재현 시험 넷(재질 · 메시 · 썸네일 설정 · three 판이 바뀌면 표지가 바뀐다)이 고치기 전에 실패했고 지금 통과한다                                                              |
  | L6   | 시험 도구  | 1 · 2  | 가짜 host 가 붙들기 · 거절 · 검사를 하고, 적합성 건이 일부러 어긴 host 둘(충돌을 읽지 못한다 · 읽을 때마다 새 목록)을 잡는다                                                |
  | L7   | 시험 빈 곳 | 9      | 씬 그래프 함수를 꺼내 실제 three 로 25건을 본다(98.7%)                                                                                                                      |
  | L8   | 시험 빈 곳 | 10     | 공통 건 넷이 빌더 결함 둘(`roof-canopy` · `sensor-post`)을 찾았다. 그 재현 시험이 고치기 전에 실패했고 지금 통과한다                                                        |
  | L9   | 시험 빈 곳 | 9 · 11 | 시험 다섯 파일 · 대화상자 시험 · Playwright 넷(19~22)을 더했다. 결함 둘(진행 막대의 값 · 각본 저장의 오류)을 찾았고, 그 재현 시험이 고치기 전에 실패했고 지금 통과한다      |
  | L10  | 구조       | 7      | 두 열과 `TwinAssetAnimSlot` 을 뺐다(`builtinTwinAssets` 62,815 → 19,082 B, 무게 한도 80,000 → 32,000)                                                                       |
  | L11  | 구조       | 8      | 씬 도구 막대를 나눴다. 본문 시험 4건과 Playwright 19번(아무것도 고르지 않은 빈 씬에서 벽 그리기)이 지킨다                                                                   |
  | L12  | 결함       | 5      | 재현 시험(늦게 끝난 앞 검사 · 닫힌 뒤의 검사)이 고치기 전에 실패했고 지금 통과한다                                                                                          |
  | L13  | 결함       | 5      | 재현 시험(쓸 수 없는 한도 · 내림 · 삼각형 문구의 보간)이 고치기 전에 실패했고 지금 통과한다                                                                                 |
  | L14  | 구조       | 12     | core 의 허용 목록 · DOM 전역 · node 프로젝트 · L1 도달성 · 시험 도구 목록. L1 도달성은 일부러 어겨 잡는 것을 보았다                                                         |
  | L15  | 구조       | 12     | zod 를 `dependencies` 로 잠깐 옮겨 시험이 실패하는 것을 보았다. 게시본에 `story` 선언이 없고, 진입점의 이름을 스냅숏으로 지킨다                                             |

## 7. 사용자 실행 항목

| 때                    | 항목                                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 이 플랜의 Phase 14 뒤 | 받아 쓰는 앱이 tarball 로 자기 플랜(`0.8.0` 올리기)을 끝낸다                                                       |
| 앱의 검증 뒤          | `git push origin main` · `git tag 0.8.0 && git push origin 0.8.0`(게시 워크플로가 npm 에 낸다)                     |
| 게시 뒤               | 받아 쓰는 앱에서 버전을 올리고 배포한다. 구워 둔 카탈로그 썸네일이 모두 '낡음' 이 되므로 한 번 다시 굽는다(함정 3) |

## 8. 범위 밖 · 이후 과제

- **`TwinCanvas` 를 관심사별 훅으로 가르기**(씬 동기화 · 선택과 변형 · 카메라 · 몰입). 이 플랜은 모듈 수준의 함수만 꺼낸다(D9)
- **캔버스를 눌러 고르기 · 기즈모 끌기의 Playwright**(함정 6). 좌표에 기대지 않는 방법(시험용 핸들로 화면 좌표를 묻기)을 먼저 정한다
- **`ThreeCanvas.tsx` 의 단위 시험.** 렌더러를 세우는 일이라 jsdom 에서 볼 것이 적다. Playwright 가 돈다
- **포장 스모크를 저장소 밖에서 돌리기.** 지금은 스모크 폴더가 저장소 안이라 피어 의존을 저장소의 `node_modules` 에서 찾는다. 밖에서 돌리려면 피어를 따로 설치해야 한다
- **화면 이미지의 형식 목록을 host 가 좁히기**(앞 플랜의 이후 과제 그대로)
