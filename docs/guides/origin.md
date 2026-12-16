# 이식 기준

라이브러리의 코드는 twin.cvp.run(비공개 앱)의 디지털 트윈에서 옮겼다. 기준 커밋 뒤에 앱에서 바뀐 것은 따라가지
않는다.

| 원본                          | 커밋      |
| ----------------------------- | --------- |
| twin.cvp.run                  | `a9f092f` |
| cvp-labeling-timeseries(뼈대) | `b22c100` |
| cvp-labeling-3d(three · CSP)  | `146f482` |

## 경로 대응

| twin.cvp.run                                                                                                  | 이 저장소                                       |
| ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| `src/shared/types/twin.ts` · `users.ts`                                                                       | `src/types/`                                    |
| `src/shared/schemas/twin.ts` · `common.ts`                                                                    | `src/schemas/`                                  |
| `src/shared/twin-noise.ts`                                                                                    | `src/lib/twin-noise.ts`                         |
| `src/react-app/lib/…`                                                                                         | `src/lib/…`                                     |
| `src/react-app/lib/utils.ts`(`cn`)                                                                            | `src/ui/cn.ts`                                  |
| `src/react-app/components/ui/…`                                                                               | `src/ui/…`                                      |
| `src/react-app/components/feedback/…`                                                                         | `src/ui/…`                                      |
| `src/react-app/components/inputs/…`                                                                           | `src/ui/…`                                      |
| `src/react-app/components/storage/DeleteFileDialog.tsx`                                                       | `src/ui/DeleteFileDialog.tsx`                   |
| `src/react-app/components/skeletons/…`                                                                        | `src/ui/…`                                      |
| `src/react-app/constants/twin.ts`                                                                             | `src/constants/twin.ts`                         |
| `src/react-app/components/vision/ThreeCanvas.tsx`                                                             | `src/canvas/ThreeCanvas.tsx`                    |
| `src/react-app/components/twin/TwinCanvas.tsx` · `TwinViewMenu.tsx`                                           | `src/canvas/`                                   |
| `src/react-app/components/twin/TwinStatusOverlay.tsx` · `TwinEnterSiteMenu.tsx` · `TwinImmersiveOverlay.tsx`  | `src/viewer/components/`                        |
| `src/react-app/stores/twin-editor.ts`                                                                         | `src/editor/state/store.ts`                     |
| `src/react-app/hooks/useTwinViewHotkeys.ts` · `useTwinScreenMedia.ts`                                         | `src/canvas/`                                   |
| `src/react-app/hooks/useTwinEditorHotkeys.ts` · `useWallDrawing.ts`                                           | `src/editor/hooks/`                             |
| `src/react-app/hooks/useTwinLiveData.ts` · `useTwinReplay.ts` · `useTwinRecorder.ts` · `useTwinSimulation.ts` | `src/viewer/hooks/`                             |
| `src/react-app/hooks/useResizableSidebar.ts`                                                                  | `src/ui/useResizableSidebar.ts`                 |
| `src/react-app/i18n/locales/*/twin.json`                                                                      | `src/i18n/locales/*.json`                       |
| `pages/(app)/proj/twin/[sceneId]/index.tsx`                                                                   | `src/viewer/TwinViewer.tsx`                     |
| `pages/(app)/proj/twin/[sceneId]/_*.tsx`                                                                      | `src/viewer/components/*.tsx`(앞의 `_` 를 뗐다) |
| `pages/(app)/proj/twin/[sceneId]/edit/index.tsx`                                                              | `src/editor/TwinSceneEditor.tsx`                |
| `pages/(app)/proj/twin/[sceneId]/edit/_*.tsx`                                                                 | `src/editor/components/*.tsx`                   |
| `pages/(app)/proj/twin/_*.tsx`(에셋 · 모델 · 도면)                                                            | `src/editor/components/*.tsx`                   |

가져오기는 모두 `@/…` 로 바꿨다(`@shared/…` · 상대 경로 포함).

## 옮기며 바꾼 것

- **내장 카탈로그**: `lib/twin/parametric/seed.ts` 에 `builtinTwinAsset` 을 더하고 시드 SQL 렌더러
  (`renderParametricSeedSql`)는 지웠다. `0.6.0` 부터 `builtinTwinAssets()` 는 빌더를 실행하지 않고 미리 만든 행
  (`lib/twin/parametric/catalog.ts` · 생성 파일 `catalog-rows.ts`)을 읽는다. 서버가 없는 host 는 이 행을 그대로 쓰고,
  서버가 있는 host 는 자기 표에 베끼지 않고 썸네일 · 자기 에셋만 합쳐 답한다(host-port.md 의 "카탈로그를 내는 법").
  `0.5.0` 까지는 앱이 이 행으로 자기 카탈로그 표의 시드를 만들었다
- **카탈로그의 임시 썸네일**: 앱은 관리자가 구워 올린 썸네일만 걸고 없으면 발자국 도형을 그린다. 여기서는 host 가
  주소를 주지 않은(또는 준 주소를 읽지 못한) 파라메트릭 에셋을 브라우저가 한 번 그려 메모리에 둔다
  (`lib/twin/asset-thumbnail-cache.ts` · `AssetBrowser`). 서버가 없는 host 에는 구운 것이 없기 때문이다. 화면에
  들어온 카드만 한 장씩 굽고 올리지 않으며, host 가 주소를 주면 그 그림을 쓴다. GPU 없이 그리는 브라우저에서는
  굽지 않는다. `createThumbnailSession` 의 `render` 는 GPU 가 다 그릴 때까지 주 스레드를 놓고 기다린 뒤 읽고
  (곧바로 읽으면 그동안 화면이 멈춘다), 컨텍스트를 잃었으면 빈 그림 대신 던진다
- **파라메트릭 에셋의 모습**: 빌더 전부의 지오메트리를 다시 다듬었다(실루엣 · 비율 · 2차 디테일 · 재질 배분).
  파라미터 · 채널 · 기준점 · 화면 사각형은 그대로다. 발자국(`bbox`)은 113종 가운데 76종이 달라졌다(0.05 m 이하
  61종 · 0.05 ~ 0.5 m 14종 · 그보다 큰 것 1종: `skyline-backdrop` 의 13.231 m). 다듬기 전의 행으로 자기 카탈로그를
  채워 둔 host 는 `builtinTwinAssets()` 로 다시 채운다(`0.6.0` 부터는 표에 베끼지 않는다). 재질 키에 `steel` · `chrome` · `housing` ·
  `safety` · `signal` · `wood` · `concrete` · `led` 를 더했고, `MeshBuilder` 에 `bevelBox` · `lathe` · `sphere` ·
  `torus` · `cylinderBetween` · `beam` 을 더했다. 재질은 뷰어와 썸네일이 같은 `parametricMaterial`
  (`lib/twin/parametric/geometry.ts`)로 만든다 — `glass` 는 비쳐 보이고, `lamp` · `led` 는 스스로 빛나며 상태색이
  덮지 않는다
- **시드의 출처 주소**(`source_url`)를 이 저장소의 주소로 바꿨다가, `0.7.0` 에서 열을 뺐다. 출처 주소 · 갱신 시각 ·
  GLB 와 썸네일이 있는가(`has_model` · `thumbnail_version`)는 host 의 저장소가 아는 것이라 `TwinAsset` 에 두지 않는다
- **`seed.test.ts`**: 생성한 SQL 을 앱의 커밋된 마이그레이션과 대조하던 건을 지웠다(SQL 은 앱이 만든다). 내장
  카탈로그의 건(빌더마다 하나 · slug 가 겹치지 않음 · 발자국과 채널의 꼴 · 한 번만 만듦)을 두었다
- **공유 타입 · 스키마는 도메인만**: `types/twin.ts` · `schemas/twin.ts` 에는 라이브러리나 데모가 쓰는 것과 그것을
  이루는 것만 남겼다(문서 · 바인딩 · 채널 값 · 시나리오 · host 포트가 주고받는 행). 느슨한 문서 타입은 엄격한
  `TwinDocument` 에 가려지지 않게 `TwinDocumentJson` 으로 이름을 바꿨고, 채널 값 하나의 스키마를
  `twinChannelValueSchema` 로 냈다. `schemas/common.ts` 에는 `nameSchema` · `uuidSchema` 만 남았다
- **주소**: 라이브러리는 서버 경로를 만들지 않는다. `asset-loader` 의 `loadTwinAsset(url)` · `model-loader` 의
  `loadTwinModel(url)` 은 주소를 받고 주소로 캐시한다. `TwinCanvas` 의 `projectId` 를 주소 함수 둘
  (`assetModelUrl(slug)` · `modelContentUrl({modelId, key})`)로 바꿨다. 주소가 없거나 `null` 이면 그 노드는 자리
  표시로 남는다. 썸네일 세션(`createThumbnailSession`)도 `assetModelUrl` 을 받는다
- **모델 올리기**: `model-import` 에서 올리기(`importTwinModel` · 멀티파트)를 뗐다. 검사(`inspectGlb`)와 올릴 입력을
  만드는 `modelImportOf(file, inspection, name?)` 가 남는다. 올리기는 host 포트가 한다
- **화면 이미지**: `TwinScreenMedia` 에서 `projectId` 를 뺐다(`{imageId, url}`). 같은 이미지를 가르는 키는 이미지
  id 다. 화면 노드에 거는 것은 이미지다(앱의 원본이 된 app.cvp.run 은 동영상을 걸었다)
- **공개 타입이 three · WebXR 의 타입을 끌어오지 않게**: `ImmersiveHud` 를 `xr-panel` 로, `TwinScreenMedia` 를
  `screen-media` 로 옮겼다(원래 모듈은 다시 낸다). `TwinCanvas` 의 `xrSession` 은 구조 타입 `TwinXrSession` 이다.
  소비자는 `@types/three` · `@types/webxr` 없이 `@cvprun/twin` 의 타입을 읽는다
- **문구**: 네임스페이스는 `cvpTwin` 이다(`twinI18n`). 앱의 `twin.json` · 공용 문구에서 라이브러리가 쓰는 키만
  옮겼다. `lib/errors` 의 `apiErrorText`(서버 오류 코드의 문구)는 옮기지 않았다
- **`ui/button`**: `ButtonLink`(`react-router-dom`)를 지웠다
- **주석**: 비공개 앱의 로드맵 경로와 API 경로를 가리키던 주석을 지우거나 일반 설명으로 바꿨다
- **서버 훅 → host 포트**(`docs/guides/host-port.md`): 라이브러리의 훅은 `projectId` 를 받지 않고 포트를 읽는다.
  `useTwinLiveData(sceneId, bindings)`(값은 `useValues`) · `useTwinScreenMedia(bindings)`(주소는
  `screenImages.imageUrl`) · `useTwinRecorder(values)`(조각 올리기 · 닫기는 `recordings.putSegment` · `finalize`) ·
  `useTwinReplay(recording)`(조각 읽기는 `recordings.getSegment`). `TwinStatusOverlay` · `ValuesPanel` 의 시각 표시는
  포트의 `useFormatDateTime` 이다. `useTwinViewerScene` 이 읽고 `TwinViewer` 가 `formatTime` · `toISOString` prop 으로
  넘긴다
- **값을 가른 자리**: `useTwinValues`(서버 호출 · 캐시 · 폴링)는 host 의 것이라 옮기지 않았다. 포트의 `useValues` 는
  화면이 읽는 것(`values` · `offsetMs`)만 받는다. 응답의 꼴(변경분 · 기준점 · 거절 사유)과 응답을 합치는 계산은
  `0.6.0` 에서 host 로 돌려보냈다. 키 · 끊김 계산(`lib/twin/values.ts`)과 `useTwinLiveData` 는 라이브러리에 있다.
  `useWriteTwinValues` 의 쓰기 묶기 · 낙관적 갱신 · 되돌리기는 `0.6.0` 에서 라이브러리로 옮겼다
  (`viewer/hooks/useTwinValueWriter.ts`). 포트에는 요청 하나를 보내는 `writeValues` 만 남았다
- **녹화 조각**: `recording-client.ts` 의 `putSegment`(Worker 경로)는 포트로 넘기고 `loadTimeline` 만 남겼다
  (`getSegment` · 기록 id · 조각 수를 받는다). 없는 조각은 404 대신 `null` 이다
- **뷰어 페이지 → `TwinViewer`**: 주소 훅(`useProjectRoute` · `useResourceRoute`)은 `sceneId` prop 으로,
  `useProjectRole().hasRoleAtLeast('editor')` 는 포트의 `useWritable` 로, 편집기로 가는 `navigate` 는
  `onOpenEditor` 로 바꿨다. 앱의 페이지 머리(`ProjectPageHeader`: 프로젝트 빵부스러기 · 씬 이름 · 단추)는 뷰어가
  그리는 제목 줄(씬 이름 · 화면의 단추)과 host 가 채우는 `headerStart`(빵부스러기 · 뒤로 가기) · `headerEnd`
  (설정 등)로 갈랐다. 뷰어는 받은 영역을 채운다(`h-full`). 자기 페이지 머리를 그대로 쓰는 앱은 `0.6.0` 부터 조립을
  베끼지 않고 화면 훅(`useTwinViewerScreen`)과 본문(`TwinViewerBody`)을 쓴다. 캔버스의 지연 로드 · 시험 대역은 본문의
  `Canvas` 로 넣는다
- **선택 묶음에 따라 단추를 가린다**: 시나리오 묶음이 없으면 What-if, 녹화 묶음이 없으면 기록 · 되감기 단추가 없다
- **기록 수 한도**: 앱은 기록을 시작하지 못한 까닭이 플랜 한도이면(`twinPlanLimitOf`) 한도 문구를 띠에 보였다.
  한도는 host 의 일이라 뷰어는 host 의 `errorText` 를 띠에 보인다
- **캔버스를 지연 로드하지 않는다**: 앱은 `lazy(() => import(TwinCanvas))` 로 페이지를 가볍게 했다. 라이브러리 안의
  지연 로드는 번들러마다 다르게 쪼개지므로 `TwinViewer` 가 캔버스를 바로 가져온다. 가볍게 하려면 host 가
  `TwinViewer` 를 지연 로드한다
- **공용 문구**: 앱의 `useI18n`(공용 네임스페이스)의 `common.*` 키(불러오는 중 · 닫기 · 취소 · 삭제 · 저장 · 다시
  시도 · 불러오기 실패)를 `cvpTwin` 의 `common.*` 로 옮겼다. `LoadErrorPanel` 과 시나리오 창이 `cvpTwin` 을 읽는다
- **없는 씬**: 포트의 `useScene` 은 없는 씬을 `null` 로 준다(앱의 질의와 같다). 읽기 실패(`isError`)와 갈린다
- **`CharCount`**: `ui/field` 의 `FieldDescription`(구분선 부품까지 끌어온다) 대신 같은 꼴의 `<p>` 를 그린다
- **주석의 규칙 문서**: 앱의 `docs/rules/…` 를 가리키던 꼬리표는 이 저장소에 없는 문서라 지웠다
- **편집기 페이지 → `TwinSceneEditor`**: 뷰어와 같이 주소 훅은 `sceneId` 로, 역할 확인은 `useWritable` 로, 제목 줄은
  `SceneHeader`(뷰어와 함께 쓴다) · `headerStart` · `headerEnd` 로 바꿨다. "목록으로" 단추(`navigate`)는 `onExit`
  와 `onOpenViewer` 로 바꾸고, 바뀐 것이 있으면 편집기가 먼저 묻는다(앱의 편집기 페이지는 창을 닫거나 새로 고칠 때의 `beforeunload` 확인만
  걸고, 페이지 안에서 떠날 때는 묻지 않았다). 바뀜 상태는
  `onDirtyChange` 로 알린다. 저장 충돌(`scene_conflict`)은 `saveConflict`, 쓰이는 모델 지우기(`model_in_use`)는
  `models.modelInUse`, 썸네일 올리기는 `thumbnail.save` 다. 썸네일 묶음이 없으면 캔버스를 찍지 않는다. 뷰어와 같이
  `0.6.0` 부터 화면 훅(`useTwinSceneEditorScreen`)과 본문(`TwinSceneEditorBody`)으로 자기 제목 줄을 둔다
- **`projectId` prop 을 지웠다**: 화면 그림 · 모델 가져오기 · 에셋 카탈로그는 포트를 읽는 훅
  (`useScreenImageLibrary` · `useModelImport` · `useTwinAssetCatalog`)이 잇고, 조각은 그 값을 props 로 받는다.
  `AssetBrowser` 는 모델 목록(`models`)이 없으면 올린 모델 탭을, `BindingPanel` 은 화면 그림(`screenImages`)이
  없으면 화면 이미지 종류를 그리지 않는다. 편집기는 묶음이 없는 host 에서 두 값을 넘기지 않는다
- **목록 질의**: 에셋 · 화면 그림 목록은 `TwinListQuery`(`isError` · `refetch` 를 더 실을 수 있다)다. 앱의 질의
  키로 실패 상태를 미리 넣던 스토리는 가짜 host 의 덮어쓰기로 바꿨다
- **`useLeaveGuard`**: 라우터에 매여 옮기지 않았다. 떠나기 확인은 라우터 없는 `useTwinLeaveGuard` 가 하고, 편집기는 위의
  `onExit` · `onDirtyChange` 로 잇는다
- **앱에 매인 문구**: "프로젝트 모델" 은 "올린 모델" 로, 모델 라이브러리의 "프로젝트 스토리지의 Twin/models" 안내는
  "씬에 놓인 모델을 지우면 그 씬에서도 사라진다" 로 바꿨다
- **피어 의존**: 라이브러리가 토스트를 띄우지 않아 `sonner` 를 피어 의존에서 뺐다
- **놓은 파라메트릭 에셋의 이름**: 앱은 카탈로그 행의 `name`(빌더의 문구 키, 예: `conveyorBelt`)을 노드 이름으로
  적었다. 편집기는 지금 언어의 이름(`parametric.<키>`)을 적는다
- **놓은 파일 넘기기**(새로 더함): `TwinSceneEditor` 의 `importFile` 이 GLB · DXF 를 가져오기 대화상자로 넘긴다.
  `useModelImport` · `useFloorplanImport` 는 `file` 로 받은 파일을 열릴 때 곧바로 검사한다. 앱은 대화상자 안의
  파일 고르기만 있었다
- **모델 주소 다시 읽기**: 앱은 모델 질의가 무효화되면 `projectId` 로 만든 주소 함수가 같아도 캔버스가 다시
  읽었다(질의가 다시 그렸다). 포트의 `modelContentUrl` 은 마운트 동안 같은 함수라(모듈 상수이거나 범위마다 만든 host 의 것), 화면이 `useModelContentUrl()`(모델 목록이
  바뀌면 새 함수)로 캔버스에 넘긴다. 자리 표시였던 노드에 주소가 생기면 다시 그린다
- **늘 제어되는 Select**: 바인딩의 고르기 칸(`BindingTargets` 의 `ChoiceField`)과 값 패널의 고르기 입력은 값이 없을 때
  `undefined` 를 넘겨, 고른 뒤 Radix 가 "uncontrolled → controlled" 경고를 냈다(앱에서도 같다). 값이 없으면 `''`
  (자리 표시)를 넘긴다
- **공개 진입점에 더한 것**: `inspectGlb` · `modelImportOf` · `inspectScreenImage` 와 그 타입. host 가 파일을 받기 전에
  검사할 수 있다. 앱에 남는 화면(씬 만들기 · 관리자의 카탈로그 썸네일)이 쓰는 `defaultTwinNodes`(`core`) ·
  `createThumbnailSession`(루트)도 낸다
- **스킨 메시 복제**: 캔버스는 받은 GLB 장면을 노드마다 `scene.clone(true)` 로 복제했다. 뼈대가 있는 모델(스킨
  메시)은 이렇게 복제하면 뼈가 원본에 남아 노드의 위치 · 배율을 받지 않는다(앱에서도 같다). 스킨 메시가 있으면
  `SkeletonUtils.clone` 으로 복제한다(`lib/twin/clone-scene.ts`, 데모 견본의 Fox 로 드러났다)
- **1인칭 나가기**: 1인칭의 시작 덮개(`z-10`)가 오른쪽 위의 나가기 칩을 덮어, 포인터를 잠그기 전에는 나갈 길이
  없었다(앱에서도 같다). 오른쪽 위 조작 묶음을 덮개 위(`z-20`)에 둔다
- **평면도 이미지 주소 풀기**: 앱은 깐 평면도 이미지의 object URL 을 단추로 걷을 때만 풀어, 깐 채로 편집기를
  떠나면 페이지가 닫힐 때까지 그림이 메모리에 남았다. `useFloorplanUnderlay` 는 걷을 때 · 다른 그림으로 바꿀 때 ·
  편집기가 사라질 때 푼다
- **씬이 없는 동안의 틀**: 편집기 · 뷰어의 불러오는 중 · 실패 · 없음은 같은 `ScenePhaseFrame` 이 그린다. 뷰어의 실패
  패널 여백이 편집기와 같은 `p-6` 이 됐다(앱의 뷰어는 `px-4 py-6`)
- **헤드셋 설정 prop**(새로 더함): 앱은 VR 이동 방식 설정을 늘 기기(`localStorage` 의 `cvp.twin.vr`)에 남겼다.
  `TwinViewer` 는 `vrSettings` · `onVrSettingsChange` 로 바깥이 들 수 있고, 주지 않으면 같은 키 · 같은 꼴로 남긴다
- **화면을 층으로 갈랐다**(새로 함): 앱의 두 페이지(편집기 1,180 줄 · 뷰어 914 줄)는 데이터 읽기 · 편집 상태 · 그리기가
  한 파일에 섞여 있었다. 화면 조각(L1, props 를 받아 그린다) · 데이터 훅(L2, host 포트와 편집 세션을 잇는다) · 다 짠
  화면(L3)으로 갈랐고, 진입점을 `core` · `editor` · `viewer` · 루트 넷으로 냈다([공개 API](api.md)). 층 규칙은
  ESLint 와 `src/boundary.test.ts` 가 본다. 두 화면의 props · 문구 · 클래스 · 동작은 그대로다(가르기 전에 동결한 화면
  시험과 E2E 가 본다). 화면 조각은 앱의 JSX 를 그대로 떼어 냈고 처리기를 누름 이벤트 없이 부른다
- **편집 스토어 → 편집 세션**: 앱의 모듈 하나의 스토어(`useTwinEditorStore`, zustand + zundo)는 세션 팩토리
  (`createTwinEditor` · `useTwinEditor`)가 됐다. 노드 · 선택 · 되돌리기 기록 · 드래그 기준이 세션마다 따로라 한
  페이지에 편집기를 여럿 그린다. 화면 상태였던 데이터 연결도 세션에 두되 되돌리기 기록 밖이다(앱과 같다). 앱은 편집기를
  떠날 때 스토어를 비웠고, 세션은 컴포넌트와 함께 사라진다. `TwinSceneEditor` 는 `editor` · `hotkeys` prop 을 받는다
- **저장할 때 남길 바인딩**: 지운 노드의 바인딩을 떨구는 판정은 저장을 시작할 때의 노드(보낸 문서의 노드)로 한다.
  앱은 썸네일을 올린 뒤의 스토어 노드를 읽어, 저장하는 사이에 지운 노드의 바인딩이 서버 문서에는 있는 노드인데도
  떨어질 수 있었다
- **controlled 상태와 저장소**: 사이드바 폭(`sidebarWidth` · `defaultSidebarWidth` · `onSidebarWidthChange` ·
  `onSidebarWidthCommit`)과 헤드셋 설정은 바깥이 들 수 있다. `localStorage` 는 둘을 주지 않을 때의 기본 동작에서만
  쓰고 키(`cvp.twin.sidebarWidth` · `cvp.twin.vr`)와 값 꼴은 앱과 같다. 에셋 브라우저의 탭 · 분류 · 검색과 속성 칸의
  서브탭도 controllable 이다
- **표시 계산 · 편집 판정을 `core` 로**: 뷰어 페이지의 읽기 · 상태 발광 · 움직임 · 값 패널의 줄과 편집기 페이지의
  바인딩 요약 · 저장 전 검사 · 놓기 출처를 순수 함수(`lib/twin/readings.ts` · `editor-bindings.ts` · `placement.ts`)로
  옮겼다. 계산은 그대로다
- **캔버스 핸들**: `TwinCanvas` 의 `onViewReady` · `onCaptureReady` · `onImmersiveReady` 를 React 19 의 `ref` 로 받는
  핸들 하나(`TwinCanvasHandle`: `view` · `capture()` · `immersive`)로 바꿨다. 엔진(effect · three 객체)은 그대로다
- **모델 올리기 중단**: 앱의 대화상자는 포트의 `signal` 을 넘기지 않았다. `useModelImport` 는 올릴 때마다 `signal` 을
  넘기고, 올리는 중에 편집기가 사라지면 중단하고 결과를 버린다. 편집기 안의 동작은 같다
- **툴바의 툴팁**: 변형 · 선택 도구 막대가 각자 `TooltipProvider` 를 든다(앱은 화면 하나가 둘을 감쌌다). 지연 시간은
  같고, 한 막대에서 다른 막대로 옮길 때의 "지연 건너뛰기" 만 막대마다 따로다
- **포트의 행**: 씬 · 각본 · 기록 · 모델 · 화면 이미지의 타입에서 앱의 표가 가진 열(프로젝트 · 슬러그 · 설명 · 규모 ·
  만든 사람 · 시각 등)을 뺐다. 화면이 읽는 열과 입력 스키마 · 내보내기 파일이 싣는 열만 남는다
  ([host 포트](host-port.md)의 "행의 꼴"). 앱은 자기 표의 열을 든 타입을 따로 두고 그 행을 그대로 넘긴다. 작성자
  요약(`types/users.ts`)은 지웠다
- **목록을 읽는 때**: 앱의 뷰어는 모델 목록을 읽지 않았고, 편집기는 노드의 데이터 연결을 펼칠 때 화면 그림 목록을
  읽었다. 여기서는 `useModelContentUrl` 이 모델 목록과 함께 주소 함수를 내므로(주소가 올린 뒤에야 생기는 host 를
  위해서다) 뷰어도 모델 목록을 받고, `TwinSceneEditor` 는 맨 위에서 화면 그림 훅을 부른다. 앱과 같은 때에 읽게 하는
  길을 포트에 두었다. host 가 주소가 목록과 무관하다고 알리면(`models.stableContentUrl`) 목록을 읽지 않고, 화면 그림
  목록은 `TwinSceneEditor` 가 노드를 처음 펼칠 때까지 미룬다(`useScreenImages({enabled})`). host 가 둘을 따르지
  않으면 화면을 열 때 읽는다
- **그림자 맵**: `lib/three-renderer.ts` 의 `configureRenderer` 는 `PCFSoftShadowMap` 대신 `PCFShadowMap` 을 넣는다.
  three 0.183 은 소프트 맵을 받으면 콘솔에 경고를 남기고 `PCFShadowMap` 으로 바꿔 그리므로 그림은 같고 경고만
  없다. 하늘 노드의 해가 그림자를 드리우는 씬에서 남던 경고다

## 옮기지 않은 것

| 앱의 것                                                                                                                       | 까닭 · 대신                                                                                              |
| ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 씬 목록 · 만들기 · 설정 화면(`pages/(app)/proj/twin/index.tsx` · `new/` · `settings/` · 목록 카드 · 표 · 폼)                  | 앱의 화면이다. host 가 자기 화면을 둔다                                                                  |
| `api/twins/*` · 서버에 묶인 훅(`useTwinScene(s)` · `useTwinValues` · `useWriteTwinValues` 등)                                 | [host 포트](host-port.md) 가 대신한다                                                                    |
| `src/worker/` 전부(값 저장소 · API · D1 · R2 · CLI)                                                                           | 서버다                                                                                                   |
| `lib/twin/uploads.ts` · `lib/storage-multipart` · `recording-client.ts` 의 올리기                                             | 올리기는 host 의 일이다(`models.useImportModel` · `recordings.putSegment`)                               |
| `hooks/useTwinThumbnails.ts`(관리자의 카탈로그 썸네일 굽기) · `thumbnailTargets` · `TwinThumbnailRow`                         | 관리자 화면이다. 굽는 세션(`createThumbnailSession`)만 낸다                                              |
| REST 계약 타입 · 스키마(목록의 쪽 · 정렬, 만들기 · 고치기 입력, 올리기 서명) · 서버 한도 · 썸네일 상태 표 · 카탈로그 시드 SQL | 서버의 것이다. 앱이 같은 선으로 갈라 가진다                                                              |
| `useLeaveGuard`(react-router 의 차단기)                                                                                       | 라우터에 매였다. `useTwinLeaveGuard` 와 편집기의 `onExit` · `onOpenViewer` · `onDirtyChange` 가 대신한다 |
| `lib/errors` 의 `apiErrorText` · `apiErrors.*` 문구 · `twinPlanLimitOf`                                                       | 서버 오류 코드 · 플랜 한도는 host 의 것이다(`errorText`)                                                 |
| `ui/alert` · `ui/card` · `ButtonLink`                                                                                         | 옮긴 화면이 쓰지 않는다                                                                                  |
| 앱 시험 중 경로 · 역할 이름을 보는 건 · 설정 화면 · 서버 훅 · 올리기의 시험                                                   | 옮기지 않은 코드의 시험이다                                                                              |
