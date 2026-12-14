# Controlled 컴포넌트 분할 로드맵

> **상태: 구현 완료 (2026-12-14). Phase 11 의 남은 세 항목(편집기 줄 수 목표 · 사람이 보는 브라우저 확인 · WebXR 기기 확인)은 사용자 판단 · 실행을 기다린다.**

`@cvprun/twin` 의 화면(`TwinSceneEditor` · `TwinViewer`)을 controlled 컴포넌트와 데이터 훅으로 가른다. 그리기는
props 를 받아 그리고 콜백으로 알리는 조각(L1)이, 데이터는 host 포트와 편집 세션을 묶는 훅(L2)이 맡는다. 지금의
두 화면은 L1 과 L2 를 조립한 결과(L3)로 남겨 같은 동작을 낸다. 소비자는 L3 를 그대로 쓰거나 L2 · L1 으로 자기 화면을
짠다.

## 1. 요구 사항 (사용자 결정, 2026-12-11)

| 항목         | 결정                                                                                                                                                                                                                 |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 목표         | (원문) "최대한 Controlled Components 으로 cvp-twin 으로 분한하고, 인터페이스나 훅을 사용하여 분할하여 렌더링과 데이터를 나누고 싶다"                                                                                 |
| 호환         | (원문) "현재 다른 사용자가 사용하는 API 등은 없다. 신경쓰지 말고 진행해도 상관 없다." 공개 API 를 깨도 된다                                                                                                          |
| 회귀         | (원문) "진행하면서 현재 정상적으로 작동하는 기능은 정상 작동을 보장해야 한다. (회귀 테스트 포함)"                                                                                                                    |
| 구조         | (원문) "라이브러리 답게 컴포넌트로 분할된 구조가 적절해야 한다."                                                                                                                                                     |
| 편집 상태    | **세션 객체.** `useTwinEditor()` 가 스토어 인스턴스를 만들고 조각은 그 세션을 받는다(react-hook-form · TanStack Table 과 같은 모양). 문서 단위의 바깥 통로를 둔다. `nodes` · `onNodesChange` 완전 제어는 하지 않는다 |
| 진입점       | **서브패스 분리.** `@cvprun/twin/core`(그대로) · `@cvprun/twin/editor` · `@cvprun/twin/viewer` · `@cvprun/twin`(캔버스 · host · 모든 것을 다시 냄)                                                                   |
| `TwinCanvas` | **내부 분할은 이번 범위 밖.** API 만 정리한다(`onViewReady` · `onCaptureReady` · `onImmersiveReady` 를 ref 핸들 하나로). three 엔진과 React 어댑터를 가르는 일은 후속 플랜이다                                       |

## 2. 배경 (현황 조사)

### 2.1 기준선

| 항목                 | 값 (2026-12-14, `c371bdc`)                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| vitest(`./test run`) | 139 파일 · 2,472 시험 통과                                                                                               |
| E2E(`e2e-tests/`)    | `smoke.spec.ts` 2 · `twin.spec.ts` 15(1 ~ 15번)                                                                          |
| 화면 시험            | `src/TwinSceneEditor.test.tsx`(383줄, 20 시험) · `src/TwinViewer.test.tsx`(558줄, 32 시험)                               |
| 공개 진입점          | `@cvprun/twin` · `@cvprun/twin/core`(`package.json` 의 `exports`, `scripts/package-info.mjs` 가 `src/<이름>.ts` 로 푼다) |
| 데모가 쓰는 화면 API | `demo/Workspace.tsx` 가 `TwinHostProvider` · `TwinSceneEditor` · `TwinViewer` · `twinI18n` 만 쓴다                       |

### 2.2 층으로 본 지금의 파일

`useState` · effect · host 훅 · 스토어 사용을 센 결과다.

| 분류                         | 파일                                                                                                                                                                                                                                                         | 판단                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| 이미 controlled              | `components/editor/SceneTree` · `NodeInspector` · `NodeDetails` · `FloorplanPreview` · `components/viewer/ReplayBar` · `components/TwinViewMenu` · `TwinEnterSiteMenu` · `TwinImmersiveOverlay` · `SceneHeader` · `ThreeCanvas`                              | 자리만 옮긴다                                       |
| 날짜 형식만 host             | `components/viewer/ValuesPanel` · `components/TwinStatusOverlay`(`useFormatDateTime`)                                                                                                                                                                        | `formatTime` prop 으로 바꾼다                       |
| 임시 UI 상태만               | `ModelLibrary`(이름 바꾸기 · 삭제 확인) · `ScenarioDialog`(입력 초안) · `BindingPanel` 의 `showRules`                                                                                                                                                        | 그대로 둔다(D6)                                     |
| host 에 묶인 조각            | `AssetBrowser`(`useAssets` · `useHostFeatures` · `assetThumbnailUrl`) · `BindingPanel` · `BindingTargets`(`useHostFeatures` · `useScreenImages`) · `ScreenImageLibrary`(목록 · 올리기 · 지우기 · `imageUrl`) · `ModelImportDialog`(`useImportModel`, 상태 8) | 그리기와 훅으로 가른다                              |
| 데이터 흐름이 안에 있는 조각 | `FloorplanImportDialog`(상태 11, DXF 해석 · 변환)                                                                                                                                                                                                            | 흐름을 훅으로 뺀다                                  |
| 화면(조립과 데이터가 섞임)   | `TwinSceneEditor`(1,180줄 · `useState` 21 · 스토어 참조 30 · host 훅 10) · `TwinViewer`(914줄 · `useState` 17 · host 훅 13)                                                                                                                                  | L2 훅과 L1 조각으로 가른다                          |
| 이미 훅인 데이터             | `hooks/useTwinLiveData`(`useValues`) · `useTwinReplay` · `useTwinRecorder` · `useTwinScreenMedia`(`useHostFunctions`) · `useTwinSimulation`(순수) · `useWallDrawing`(순수)                                                                                   | 자리만 옮긴다                                       |
| 몰래 저장하는 상태           | `hooks/useResizableSidebar`(`localStorage` `cvp.twin.sidebarWidth`) · `lib/twin/vr-settings.ts`(`localStorage`)                                                                                                                                              | controllable 로 바꾸고 저장은 L3 의 기본값으로 둔다 |
| 모듈 싱글턴                  | `store/twin-editor.ts` 의 `useTwinEditorStore`(zustand + zundo). 액션 안에서 `useTwinEditorStore.temporal` 을 직접 부르고, 드래그 기준(`dragBaseline`)이 모듈 변수다                                                                                         | 팩토리로 바꾼다                                     |

### 2.3 화면이 들고 있는 데이터 일

**`TwinSceneEditor`**

| 묶음               | 지금 위치(줄)                                                                                      | 옮길 곳                                       |
| ------------------ | -------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| 씬 싣기와 맞추기   | `loadedSceneId` · `sceneRef` · `useLayoutEffect` 로 `loadNodes`(약 300 ~ 330)                      | `useTwinSceneEditing`                         |
| 바인딩             | `bindings` · `bindingsDirty` · `loadBindings` · `bindingSummary`(약 280 ~ 380)                     | 세션 스토어 + `core` 의 순수 함수             |
| 바뀜과 떠나기      | `anyDirty` · `onDirtyChange` · `leave` · `beforeunload`(약 380 ~ 415)                              | `useTwinLeaveGuard`                           |
| 저장               | `handleSave` · `reloadAfterConflict` · 썸네일 캡처(약 590 ~ 670)                                   | `useTwinSceneEditing`                         |
| 모델               | `placeModel` · `removeModel` · `blockedDelete`                                                     | `useTwinModelLibrary`                         |
| 놓기               | `placeAsset`(파라메트릭 기본값 · 언어별 이름)                                                      | `core` 순수 함수 + `usePlacement`             |
| 벽 · 평면도 이미지 | `drawing` · `drawHeight` · `drawThickness` · `drawCursor` · `underlay` · `underlayRatioRef`        | `useWallDrawingTool` · `useFloorplanUnderlay` |
| 카메라 · 보기      | `requestedCameraId` · `viewApiRef` · `alignCameraToView` · `canAlignCamera` · `useTwinViewHotkeys` | `useEditorCamera`                             |
| 목록 펼침          | `unfoldedIds` · `followedId` · `detailsTab`                                                        | `useSceneTree`                                |
| 가져오기           | `importOpen` · `floorplanOpen` · `modelSeed` · `floorplanSeed` · `takenFile`                       | `useEditorImports`                            |

**`TwinViewer`**

| 묶음                      | 지금 위치                                                                                                                         | 옮길 곳                                      |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| 씬 · 노드 · 바인딩 · 단계 | `useScene` · `resolveQueryPhase`                                                                                                  | `useTwinViewerScene`                         |
| 값과 쓰기                 | `useTwinLiveData` · `useWriteValues` · `valueEntries` · `resetValues` · `writeProblem`                                            | `useTwinValueControls`                       |
| 시나리오                  | 목록 · 고른 것 · 대화상자 · 만들기 · 고치기 · 지우기 · `useTwinSimulation`                                                        | `useTwinScenarioSet`                         |
| 녹화                      | 목록 · 고른 것 · `useTwinReplay` · `useTwinRecorder` · 기록 시작 · 지우기                                                         | `useTwinRecordingSet`                        |
| 표시 계산                 | `readings` · `statusEmissive` · `animation`(`paramOverrides` · `flowSpeed` · `travelOffset`)                                      | `core` 순수 함수(`lib/twin/readings.ts`)     |
| 현장 몰입                 | `immersive` · `xrSession` · `pointerLocked` · `lockedOnce` · `spawnRequest` · `follow` · `vrSettings` · `enterSite` · `leaveSite` | `useTwinSite`                                |
| 알림 · 삭제 확인          | `notice` · `deleting` · `deleteError` · `confirmDelete`                                                                           | `useTwinRecordingSet` · `useTwinScenarioSet` |

### 2.4 시험이 내부에 닿는 곳

- `src/TwinSceneEditor.test.tsx` 가 모듈 스토어(`useTwinEditorStore.getState()`)를 직접 읽고 고친다(32 · 36 · 84 · 90 · 196 · 207 · 208 · 229 · 231 · 235행). 스토어가 인스턴스가 되면 이 시험이 그대로는 성립하지 않는다. 그래서 리팩터링 **전에** 관측을 공개 경계(캔버스 대역의 props 와 DOM)로 옮긴다(Phase 1).
- 두 화면 시험은 `vi.mock('@/components/TwinCanvas', …)` 로 캔버스 대역을 두고, 대역이 받은 props 를 `canvas.props` 에 남긴다. 캔버스는 이미 controlled 라서 `nodes` · `selectedIds` · `transformMode` · `snap` · `drawMode` · `underlay` · `activeCameraId` · `statusEmissive` · `animation` 을 이 대역으로 관측할 수 있다.
- `src/hooks/useTwinEditorHotkeys.test.ts` · `src/store/twin-editor.test.ts`(269줄)는 모듈 스토어를 쓴다. 팩토리로 바꿀 때 함께 고친다.
- 스토리 6개가 `withHost` 를 쓴다(`AssetBrowser` · `BindingPanel` · `ScreenImageLibrary` · `ModelImportDialog` · `ValuesPanel` · `TwinStatusOverlay`). 조각이 controlled 가 되면 host 없이 그린다.

### 2.5 함께 드러난 것

- `src/core.ts` 의 `VERSION` 이 `'0.1.0'` 인데 `package.json` 은 `0.2.1` 이다. Phase 10 에서 맞추고 같음을 시험한다.
- 평면도 이미지의 object URL 은 단추로 걷을 때만 `revokeObjectURL` 한다. 편집기를 떠날 때는 풀지 않는다. 동작을 바꾸는 것이므로 Phase 7 에서 고치고 "옮기며 바꾼 것" 에 적는다.

## 3. 결정 사항

| #   | 결정                                                                                                                                                                                               | 이유                                                                                               |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| D1  | 층은 셋이다. L1 화면 조각(controlled) · L2 데이터 훅(그리지 않음) · L3 조립 화면. host 포트(`TwinHost`)는 L2 만 부른다                                                                             | 그리기와 데이터를 가르는 경계를 import 규칙으로 검사할 수 있다                                     |
| D2  | 편집 상태는 세션 객체(`TwinEditor`)다. `useTwinEditor()` 가 만들고 L2 훅 · L3 가 인자로 받는다                                                                                                     | 사용자 결정. 드래그 begin/set/commit 이 되돌리기 한 칸이고, 프레임마다 부모가 다시 그려지지 않는다 |
| D3  | 세션은 인자로 넘긴다. React 컨텍스트를 두지 않는다                                                                                                                                                 | 한 페이지에 편집기 여럿을 그릴 수 있고, 어느 세션을 쓰는지 코드에 보인다                           |
| D4  | 바인딩은 세션 스토어에 두되 되돌리기 기록 밖이다(zundo `partialize` 는 지금처럼 `nodes` 만)                                                                                                        | 배치를 되돌려도 데이터 연결이 남는다는 지금의 규칙(`TwinSceneEditor` 의 주석)을 지킨다             |
| D5  | L1 의 상태 prop 은 `x` · `defaultX` · `onXChange` 셋이다. `useControllableState`(`src/ui/useControllableState.ts`)가 controlled 와 uncontrolled 를 함께 받는다. 사건은 `onVerb` 다                 | Radix(이미 의존성)와 같은 규약이라 소비자가 익숙하다                                               |
| D6  | 저장하기 전까지만 있는 UI 상태(대화상자 안의 폼 초안, 이름 바꾸기 초안, 메뉴 펼침, 규칙 편집 펼침)는 L1 안에 둔다                                                                                  | 바깥으로 올리면 소비자가 그 상태를 관리해야 하고 얻는 것이 없다                                    |
| D7  | 기능이 없음은 L1 에서 "데이터나 콜백이 `undefined`" 다. L1 은 `useHostFeatures` 를 부르지 않는다. 묶음의 있고 없음을 prop 으로 바꾸는 일은 L2 가 한다                                              | 화면이 이미 쓰는 규칙(`onExit` 이 없으면 나가기 단추가 없다)과 같다                                |
| D8  | L1 은 `useTranslation(twinNs)` 를 써도 된다. 날짜 형식은 prop(`formatTime`)이다                                                                                                                    | 문구는 그리기의 일부다. 날짜 형식은 host 의 설정(시간대 · 언어)이라 데이터 쪽이다                  |
| D9  | `localStorage` 는 L3 의 기본 동작에서만 쓴다. 키(`cvp.twin.sidebarWidth`, VR 설정 키)는 바꾸지 않는다                                                                                              | 기존 사용자의 저장값이 그대로 적용되어야 한다(회귀)                                                |
| D10 | 진입점은 `core` · `editor` · `viewer` · 루트 넷이다. 루트는 셋을 모두 다시 내고 캔버스 · host 를 더한다                                                                                            | 사용자 결정                                                                                        |
| D11 | 폴더 이동(Phase 2)은 동작 변경과 다른 커밋이다                                                                                                                                                     | 이동 diff 와 동작 diff 가 섞이면 회귀가 났을 때 원인을 좁힐 수 없다                                |
| D12 | Phase 1 이 끝나면 두 화면 시험과 E2E 의 **단언을 동결**한다. 이후 바꿀 수 있는 것은 import 경로와 대역의 `vi.mock` 경로뿐이다. 단언을 바꿔야 하면 그 Phase 의 "구현 중 드러난 것" 에 이유를 적는다 | 리팩터링 전후의 동작이 같음을 같은 단언으로 보인다                                                 |
| D13 | 경계 규칙은 Phase 3 에서 먼저 켜고, 아직 어기는 파일을 예외 목록(`BOUNDARY_EXCEPTIONS`)에 이름으로 둔다. Phase 마다 목록을 줄이고 Phase 11 에서 빈 목록을 확인한다                                 | 규칙이 늦게 켜지면 그사이 새 위반이 섞인다                                                         |
| D14 | L3(`TwinSceneEditor` · `TwinViewer`)의 지금 props 는 바꾸지 않는다. 선택 prop 을 더하는 것만 한다                                                                                                  | 데모 앱과 E2E 가 L3 로 회귀를 검사한다                                                             |
| D15 | i18n 키 · 문구는 바꾸지 않는다                                                                                                                                                                     | 화면 시험과 E2E 가 문구로 요소를 찾는다                                                            |
| D16 | 단축키 훅은 세션과 `enabled` 를 받는다. L3 는 켜 두고, 한 페이지에 편집기를 여럿 그리는 소비자는 하나만 켠다                                                                                       | 단축키는 `window` 에 걸리므로 둘이 켜지면 한 키가 두 편집기에 적용된다                             |
| D17 | 버전은 `0.3.0` 이다. 태그 · npm 게시 · push 는 사용자가 한다                                                                                                                                       | 공개 API 가 깨진다. 바깥으로 나가는 일은 사용자가 한다                                             |

## 4. 설계

### 4.1 폴더

```text
src/
├── index.ts                 @cvprun/twin: core · canvas · host · editor · viewer 를 다시 낸다
├── core.ts                  @cvprun/twin/core (그대로)
├── editor.ts                @cvprun/twin/editor
├── viewer.ts                @cvprun/twin/viewer
├── canvas/                  편집기 · 뷰어 공용 3D
│   ├── TwinCanvas.tsx · ThreeCanvas.tsx · TwinViewMenu.tsx
│   └── useTwinViewHotkeys.ts · useTwinScreenMedia.ts
├── scene/                   편집기 · 뷰어 공용 틀
│   ├── SceneHeader.tsx · ScenePhaseFrame.tsx(불러오는 중 · 실패 · 없음)
│   └── useScenePhase.ts(host: useScene + resolveQueryPhase)
├── editor/
│   ├── state/               세션 스토어(순수, React · host 없음)
│   ├── hooks/               L2: 세션 훅 · host 연결 훅 · 도구 훅
│   ├── components/          L1: 화면 조각
│   └── TwinSceneEditor.tsx  L3
├── viewer/
│   ├── hooks/               L2
│   ├── components/          L1
│   └── TwinViewer.tsx       L3
├── host/                    포트 · Provider · hooks · fake-host (그대로)
├── lib/                     순수 로직 (+ lib/twin/readings.ts · lib/twin/placement.ts · lib/twin/editor-bindings.ts)
├── ui/                      기본 조각 (+ useControllableState.ts · useResizableSidebar.ts · usePersistentState.ts)
└── i18n/ · schemas/ · types/ · constants/ · styles/ (그대로)
```

`src/components/` · `src/hooks/` · `src/store/` 는 비운다. 진입점 파일 `src/editor.ts` 와 폴더 `src/editor/` 는 이름이 겹친다. `@/editor` 는 진입점, `@/editor/…` 는 폴더 안의 모듈이다. 라이브러리 안의 모듈은 진입점(`@/core` · `@/editor` · `@/viewer` · `@/index`)을 가져오지 않는다(진입점끼리만 가져온다). 이 규칙은 lint 로 검사한다(Phase 3).

### 4.2 층 규칙

| 층           | 경로                                                                                             | 가져와도 되는 것                                                                                                                 | 안 되는 것                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| L1 화면 조각 | `src/editor/components/**` · `src/viewer/components/**` · `src/scene/*.tsx` · `src/canvas/*.tsx` | `@/ui/**` · `@/lib/**` · `@/i18n/**` · `@/types/**` · `@/schemas/**` · `@/constants/**` · 같은 층의 조각 · `@/canvas/TwinCanvas` | `@/host/**` · `@/*/state/**` · `@/*/hooks/**` · `localStorage` · `sessionStorage` |
| L2 데이터 훅 | `src/editor/hooks/**` · `src/viewer/hooks/**` · `src/scene/use*.ts` · `src/canvas/use*.ts`       | 위 전부 · `@/host/hooks` · `@/editor/state/**`                                                                                   | JSX 를 돌려주는 것 · L1 조각                                                      |
| 세션 스토어  | `src/editor/state/**`                                                                            | `@/lib/**` · `zustand` · `zundo`                                                                                                 | React · `@/host/**`                                                               |
| L3 조립 화면 | `src/editor/TwinSceneEditor.tsx` · `src/viewer/TwinViewer.tsx`                                   | L1 · L2 · `@/ui/usePersistentState`                                                                                              | `@/host/**` 를 직접 부르는 것(L2 를 거친다)                                       |

검사: ESLint `no-restricted-imports`(층별 `files` 블록) · `src/boundary.test.ts`(L1 소스에 `localStorage` · `sessionStorage` · `@/host` 문자열이 없음, 동적 `import()` 포함).

### 4.3 편집 세션

```ts
// src/editor/state/store.ts — React · host 없음
export interface TwinEditorSnapshot {
  nodes: TwinNode[];
  selectedIds: string[]; // 마지막 항목이 짐벌 기준
  transformMode: TransformMode;
  snap: boolean;
  dirty: boolean; // 노드
  bindings: TwinBindingInput[]; // 되돌리기 기록 밖(D4)
  bindingsDirty: boolean;
}
export interface TwinEditorActions {
  // 지금 스토어의 것 그대로
  addNode;
  addNodes;
  removeSelected;
  duplicateSelected;
  selectNode;
  selectAll;
  setTransformMode;
  toggleSnap;
  renameNode;
  setNodeColor;
  setNodeParams;
  setNodeVisible;
  setNodeLocked;
  beginTransform;
  setNodeTransform;
  commitTransform;
  alignSelected;
  dropSelectedToFloor;
  // 바뀌는 것
  loadScene(input: {nodes: TwinNode[]; bindings: TwinBindingInput[]}): void; // loadNodes + loadBindings, 기록을 비운다
  setBindings(next: TwinBindingInput[]): void; // bindingsDirty = true
  markSaved(input?: {bindings?: TwinBindingInput[]}): void; // dirty · bindingsDirty 를 걷는다
}
export type TwinEditorStore = StoreApi<TwinEditorSnapshot & TwinEditorActions> & {
  temporal: StoreApi<TemporalState<{nodes: TwinNode[]}>>;
};
export function createTwinEditorStore(init?: {
  nodes?: readonly TwinNode[];
  bindings?: readonly TwinBindingInput[];
}): TwinEditorStore;
export const TWIN_SNAP_STEPS; // Phase 3 에서 src/constants/snap.ts 로 옮겼다(캔버스 L1 이 함께 읽는다)

// src/editor/hooks/useTwinEditor.ts
export interface TwinEditor {
  readonly store: TwinEditorStore;
  /** 렌더마다 같은 객체. SceneTree 의 memo 행이 다시 그려지지 않게 한다. */
  readonly actions: TwinEditorActions;
  readonly history: {undo(): void; redo(): void};
}
export function createTwinEditor(init?): TwinEditor; // 훅 밖(시험 · 여러 화면이 나눠 쓸 때)
export function useTwinEditor(init?): TwinEditor; // 마운트마다 하나. init 은 처음 한 번만 읽는다
export function useTwinEditorState<T>(
  editor: TwinEditor,
  select: (state: TwinEditorSnapshot) => T,
  equal?: (a: T, b: T) => boolean
): T; // zustand useStore + useShallow 기본
```

문서 단위의 바깥 통로(사용자 결정의 "문서 단위 출구")는 `useTwinEditorState(editor, s => s.nodes)` 로 읽고 `editor.actions.loadScene(...)` 으로 넣는다. 저장 경계에서만 알리는 콜백은 L3 의 선택 prop `onSaved?(result)` 로 둔다.

### 4.4 L2 훅

**편집기(`src/editor/hooks/`)**

| 훅                                                                                                 | 돌려주는 것                                                                                                                                                                                          | 지금 코드                                               |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `useTwinSceneEditing(editor, sceneId, {canvasRef?, onSaved?})`                                     | `{phase, scene, canAuthor, retry, save({overVersion?}), saving, saveError, showError(message), conflict, reloadAfterConflict}`. 저장할 때 `canvasRef.current?.capture()` 로 썸네일을 찍는다(Phase 9) | 씬 싣기 · `handleSave` · `reloadAfterConflict` · 캡처   |
| `useTwinLeaveGuard({dirty, onDirtyChange})`                                                        | `{leave(go), pending: boolean, confirm(), cancel()}` · `beforeunload`                                                                                                                                | `anyDirty` · `leaving` · `beforeunload` effect          |
| `useTwinEditorDirty(editor)`                                                                       | `dirty \|\| bindingsDirty`                                                                                                                                                                           | `anyDirty`                                              |
| `useTwinAssetCatalog()`                                                                            | `{assets, phase, stale, onRetry, thumbnailUrl}`(`AssetBrowser` 에 펼쳐 넘길 값. Phase 6 에서 이름을 prop 에 맞췄다)                                                                                  | `AssetBrowser` 안의 `useAssets` 등                      |
| `useTwinModelLibrary(editor, {onError?})`                                                          | `{models, enabled, place(model, scale?), rename(model, name), remove(model, force), blockedDelete, dismissBlocked}`. 지우기 실패 문구는 `onError` 로 알린다                                          | `placeModel` · `removeModel` · `blockedDelete`          |
| `useModelImport({open, file, onImported})`                                                         | `{inspection, inspecting, name, onNameChange, scale, onScaleChange, percent, error, onFileChange, onSubmit}`(Phase 6 에서 바꿨다)                                                                    | `ModelImportDialog` 안의 상태 8                         |
| `useScreenImageLibrary()`                                                                          | 묶음이 없으면 `undefined`. `{images, phase, onRetry, imageUrl, onUpload, uploading, message, pendingDelete, onDeleteRequest, …}`                                                                     | `ScreenImageLibrary` 안                                 |
| `useFloorplanImport({open, file, onImport})`                                                       | `{document, roles, onRoleChange, unitScale, onUnitScaleChange, options, onOptionChange, reading, error, plan, onFileChange, onSubmit}`                                                               | `FloorplanImportDialog` 안의 상태 11                    |
| `usePlacement(editor)`                                                                             | `{placeAsset(asset), placedEnvironment}`                                                                                                                                                             | `placeAsset` · `placedEnvironment`                      |
| `useWallDrawingTool(editor)`                                                                       | `{drawing, start(), stop(), onDrawingChange(drawing), escape(): boolean, height, onHeightChange, thickness, onThicknessChange, cursor, preview, pick(point, modifiers)}`                             | `useWallDrawing` + 그리기 상태                          |
| `useFloorplanUnderlay()`                                                                           | `{underlay, pickFile(file), setWidth(width), clear()}` · 걷거나 바꾸거나 언마운트할 때 URL 을 푼다. 숨은 `<input>` 의 ref 는 L3 가 든다                                                              | `underlay` · `underlayRatioRef` · 숨은 `<input>` 처리기 |
| `useEditorCamera(editor, {canvasRef, canAuthor, hotkeys?})`                                        | `{activeCameraId, setActiveCameraId, preset, fit(selection), alignCameraToView, canAlignCamera}` · 보기 단축키. 시점은 `canvasRef.current?.view` 로 옮긴다(Phase 9)                                  | 카메라 · 보기 묶음                                      |
| `useSceneTree(editor)`                                                                             | `{unfoldedIds, toggleUnfold, bindingSummary, toggleVisible, toggleLocked, removeNode, detailsTab, setDetailsTab}`(행 처리기는 고정 함수)                                                             | 펼침 · 서브탭 · 행 처리기                               |
| `useEditorImports({importFile, canAuthor, modelsEnabled, onModelImported?, onFloorplanImported?})` | `{model, floorplan}`. 각각 `useModelImport` · `useFloorplanImport` 의 값에 `open` · `onOpenChange` 를 더한 대화상자 props                                                                            | 가져오기 씨앗 파일 · 두 가져오기 훅                     |
| `useTwinEditorHotkeys(editor, enabled, handlers)`                                                  | 없음(`window` 에 건다)                                                                                                                                                                               | `hooks/useTwinEditorHotkeys.ts`                         |
| `useBindingScreenImages(renderLibrary)`                                                            | 묶음이 없으면 `undefined`. `BindingPanel` 의 `screenImages`(`{images, phase, renderLibrary}`)                                                                                                        | `useScreenImageLibrary` 의 목록 · 단계                  |
| `useTwinModelUrls()`(`src/canvas/`)                                                                | `{assetModelUrl, modelContentUrl}`(캔버스에 펼쳐 넘긴다)                                                                                                                                             | `useHostFunctions` · `useModelContentUrl`               |

**뷰어(`src/viewer/hooks/`)**

| 훅                                                                                                          | 돌려주는 것                                                                                                                                                                                                                                                     | 지금 코드                                    |
| ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `useTwinViewerScene(sceneId)`                                                                               | `{phase, scene, retry, reload, nodes, bindings, canAuthor, formatTime, toISOString}`(`useScenePhase` 에 노드 · 바인딩 · 쓰기 권한 · host 의 시각 형식을 더한다)                                                                                                 | 씬 · 노드 · 바인딩                           |
| `useTwinValueControls(sceneId, {nodes, bindings})`                                                          | `{live, panel}`. `panel` 은 `ValuesPanel` 에 펼칠 `{entries, channels, staleKeys, onChange(channel, value), onReset(), pending, error}`                                                                                                                         | 값 패널 묶음                                 |
| `useTwinScenarioSet(sceneId, {bindings, canAuthor})`                                                        | `{enabled, scenarios, selectedId, select, simulation, blocked, enter(), edit(), dialog, bar, deletion}`. `dialog` 는 `ScenarioDialog` 의 props(`valueKeys` 포함), `bar` 는 고른 각본이 있을 때 `ReplayBar` 의 props, `deletion` 은 `EntryDeleteDialog` 의 props | 시나리오 묶음                                |
| `useTwinRecordingSet(sceneId, {values, canAuthor})`                                                         | `{enabled, recordings, selectedId, select, enter(), replay, recorder, toggle(), notice, bar, deletion}`. `notice` 는 `ViewerNoticeBar` 의 props(`{message, onDismiss?}`)                                                                                        | 녹화 묶음 · 알림 띠                          |
| `useTwinTimeline({live, recordings, scenarios})`                                                            | `{source: 'live' \| 'replay' \| 'simulation', snapshot, staleKeys(실시간만), updatedAt(실시간만), hud, bar}`                                                                                                                                                    | `provider` · `timeline`                      |
| `useTwinReadings(nodes, bindings, {values, staleKeys?})`                                                    | `{readings, statusEmissive, animation}`(`core` 의 순수 함수를 값이 바뀔 때만 부른다)                                                                                                                                                                            | `readings` · `statusEmissive` · `animation`  |
| `useTwinViewerCamera(nodes, canvasRef)`                                                                     | `{activeCameraId, setActiveCameraId, preset, fit, hotkeys}`. 단축키는 L3 가 몰입 중이 아닐 때 건다. 시점은 `canvasRef.current?.view` 로 옮긴다(Phase 9)                                                                                                         | `requestedCameraId` · `viewApiRef`           |
| `useTwinSite({nodes, bindings, canvasRef, onEnter?, vrSettings?, defaultVrSettings?, onVrSettingsChange?})` | `{immersive, enter(mode), leave(), menu, overlay, canvas}`. `menu` · `overlay` · `canvas` 는 `TwinEnterSiteMenu` · `TwinImmersiveOverlay` · `TwinCanvas` 의 몰입 props. 나가기 · 다시 잡기는 `canvasRef.current?.immersive` 에 맡긴다(Phase 9)                  | 현장 몰입 묶음                               |
| `useEntryDeletion(remove, onDeleted)`                                                                       | `{deletion, request(entry)}`(두 묶음이 함께 쓰는 지우기 확인 흐름)                                                                                                                                                                                              | `deleting` · `deleteError` · `confirmDelete` |
| `useScenePhase(sceneId)`(`src/scene/`)                                                                      | `{phase, scene, retry, reload}`(편집기 · 뷰어 공용. `useTwinSceneEditing` 도 쓴다)                                                                                                                                                                              | `useScene` · `resolveQueryPhase`             |
| `useTwinLiveData` · `useTwinReplay` · `useTwinRecorder` · `useTwinSimulation`                               | 그대로                                                                                                                                                                                                                                                          | 그대로(자리만)                               |

### 4.5 L1 조각

**편집기(`src/editor/components/`)**: 지금 것은 아래처럼 바꾸고, 새로 만드는 것은 `TwinSceneEditor` 의 JSX 에서 그대로 떼어 낸다.

| 조각                                                                                | props 변화 또는 내용                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AssetBrowser`                                                                      | `assets` · `phase` · `onRetry` · `thumbnailUrl(asset)` 를 더한다. `tab`/`defaultTab`/`onTabChange` · `category`/… · `search`/… 를 controllable 로. host 훅 제거                                                                                                      |
| `BindingPanel` · `BindingTargets`                                                   | `screenImages?: {images?, phase?, renderLibrary?}` 를 더한다. 없으면 화면 이미지 종류가 없다(D7). 라이브러리 창은 슬롯으로 받는다                                                                                                                                    |
| `ScreenImageLibrary`                                                                | `useScreenImageLibrary()` 의 값을 props 로 받는다. host 훅 제거                                                                                                                                                                                                      |
| `ModelImportDialog`                                                                 | `useModelImport()` 의 값을 props 로 받는다. `open` · `onOpenChange` 는 그대로                                                                                                                                                                                        |
| `FloorplanImportDialog`                                                             | `useFloorplanImport()` 의 값을 props 로 받는다                                                                                                                                                                                                                       |
| `SceneTree` · `NodeInspector` · `NodeDetails` · `ModelLibrary` · `FloorplanPreview` | 자리만 옮긴다. `NodeDetails` 의 `tab` 은 controllable 로                                                                                                                                                                                                             |
| 새 `EditorHeaderActions`                                                            | `{dirty, saving, onSave?, onOpenViewer?, onExit?}`                                                                                                                                                                                                                   |
| 새 `SaveStatusBar`                                                                  | `{error, conflict, onReload, onOverwrite}`                                                                                                                                                                                                                           |
| 새 `TransformToolbar`                                                               | `{mode, onModeChange, snap, onSnapChange, onUndo, onRedo}`                                                                                                                                                                                                           |
| 새 `SelectionToolbar`                                                               | `{onDuplicate?, onDropToFloor?, onAlign?(axis), onDelete?, onImportDxf?, drawing?, onDrawingChange?, underlayActive?, onUnderlayToggle?}`(처리기가 없으면 단추가 없다)                                                                                               |
| 새 `WallDrawingBar`                                                                 | `{height, onHeightChange, thickness, onThicknessChange, underlayWidth?, onUnderlayWidthChange?}`                                                                                                                                                                     |
| 새 `UnderlayFileInput`                                                              | `ref` prop(React 19) 숨은 `<input type=file accept="image/*">` · `onFile(file)`                                                                                                                                                                                      |
| 새 `LeaveConfirmDialog`                                                             | `{open, onConfirm, onCancel}`                                                                                                                                                                                                                                        |
| 새 `EditorSkeleton`                                                                 | `{sidebarWidth}`                                                                                                                                                                                                                                                     |
| 새 `EditorSidebar`                                                                  | `{width, onResizeStart?(clientX), children}`(구분선 + `aside`)                                                                                                                                                                                                       |
| 새 `SceneNodeDetails`                                                               | 펼친 행의 속성 · 데이터 연결(`NodeDetails` + `NodeInspector` + `BindingPanel`). `{node, tab, onTabChange, summary, models, bindings, screenImages, readOnly, onRename(id, name), onTransform(id, transform), onParams(id, params), onDelete?(id), onBindingsChange}` |
| 새 `ToolButton`                                                                     | 툴바의 아이콘 단추 · 툴팁(`{label, icon, onClick, pressed?}`). 두 툴바가 함께 쓴다                                                                                                                                                                                   |

**뷰어(`src/viewer/components/`)**

| 조각                                                                          | props 변화 또는 내용                                                                                                                                                                   |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ValuesPanel` · `TwinStatusOverlay`                                           | `formatTime` 을 받는다. host 훅 제거                                                                                                                                                   |
| `ReplayBar` · `ScenarioDialog` · `TwinEnterSiteMenu` · `TwinImmersiveOverlay` | 자리만 옮긴다                                                                                                                                                                          |
| 새 `ViewerHeaderActions`                                                      | `{recording, sampleCount, onRecordToggle?, valuesOpen, onValuesOpenChange?, onReplay?, onSimulate?, simulationBlocked?, onEditScenario?, onOpenEditor?}`. 콜백이 없으면 그 단추가 없다 |
| 새 `ViewerNoticeBar`                                                          | `{message, onDismiss?}`. 문구가 없으면 그리지 않고, `onDismiss` 가 없으면 닫기 단추가 없다                                                                                             |
| 새 `ViewerSkeleton`                                                           | 지금의 불러오는 중 본문(`twin-scene-skeleton`)                                                                                                                                         |
| 새 `EntryDeleteDialog`                                                        | `{kind, entry, deleting, error, onCancel, onConfirm}`(`DeleteFileDialog` 감쌈). 종류마다 하나씩 그린다                                                                                 |
| 새 `ValuesDrawer`                                                             | `{values?(슬롯), node?, readings?, onCloseNode?}`. 오른쪽 칸(값 패널 + 고른 노드의 읽기). 둘 다 없으면 그리지 않는다                                                                   |

**공용(`src/scene/` · `src/canvas/`)**: `ScenePhaseFrame`(`{phase, skeleton, onRetry?, headerStart?, headerEnd?, className?}`)이 편집기 · 뷰어의 불러오는 중 · 실패 · 없음 분기를 하나로 그린다. 씬이 있으면 L3 가 이 틀 대신 화면을 그린다.

### 4.6 순수 파생(`core` 로)

| 함수                                                                     | 파일                              | 지금 위치                                      |
| ------------------------------------------------------------------------ | --------------------------------- | ---------------------------------------------- |
| `nodeReadings(nodes, bindings, snapshot, staleKeys?)`                    | `src/lib/twin/readings.ts`        | `TwinViewer` 의 `readings`                     |
| `statusEmissiveOf(readings)` · `STATUS_EMISSIVE`                         | 같은 파일                         | `EMISSIVE` · `statusEmissive`                  |
| `nodeAnimations(nodes, bindings, values)`                                | 같은 파일                         | `animation`(`paramOverrides` 등 호출)          |
| `valueEntriesOf(nodes, bindings)`                                        | 같은 파일                         | `valueEntries`                                 |
| `bindingSummaryOf(bindings)`                                             | `src/lib/twin/editor-bindings.ts` | `bindingSummary`                               |
| `bindingsReadyToSave(nodes, bindings)` · `liveBindings(nodes, bindings)` | 같은 파일                         | `handleSave` 의 검사 · 지운 노드 바인딩 떨구기 |
| `assetNodeSource(asset)` · `modelNodePlacement(model, scale)`            | `src/lib/twin/placement.ts`       | `placeAsset` · `placeModel`                    |

`readings.ts` 가 가져오는 `paramOverrides` · `flowSpeed` · `travelOffset` 이 three 를 쓰지 않는지 Phase 4 에서 확인한다. 쓰면 `core` 대신 루트 진입점으로 낸다(경계는 `boundary.test.ts` 가 검사한다).

### 4.7 `TwinCanvas` 핸들

```ts
export interface TwinCanvasHandle {
  readonly view: TwinViewApi | null; // 프리셋 · 맞추기 · 지금 시점. 렌더러가 서기 전에는 null
  capture(): string | null; // 썸네일(data URL). 렌더러가 서기 전에는 null
  readonly immersive: TwinImmersiveApi | null; // 렌더러가 서 있으면 있다(몰입 중이 아니어도. Phase 9)
}
// React 19 의 ref prop. onViewReady · onCaptureReady · onImmersiveReady 를 없앤다.
<TwinCanvas ref={canvasRef} … />
```

## 5. 진행 방식 (모든 Phase 공통)

각 Phase 마다 아래를 반복한다. 순서를 건너뛰거나 여러 Phase 를 한 커밋에 묶지 않는다.

1. Phase 구현
2. `./run format` → `./check-all.sh` 통과(format · lint · build · pack · storybook · test · e2e). 시험 출력의 콘솔 블록(`stderr |` · `stdout |`)과 미처리 오류는 0 이어야 한다
3. 이 파일의 해당 Phase Checklist 를 갱신한다(`[ ]` → `[x]`). 구현 중 드러난 사실은 그 Phase 아래 "구현 중 드러난 것" 으로 남긴다. D12 의 동결 단언을 바꿨으면 여기에 이유를 적는다
4. `/git-commit` 으로 커밋한다(영어 Conventional Commits, 제목 50자 이내)
5. 다음 Phase 로 간다

E2E 는 `dist/` 를 기준으로 실행하므로 `./check-all.sh` 의 `build` 단계 다음에 실행되는 순서를 바꾸지 않는다. 시험 수는 Phase 마다 기준선(139 파일 · 2,472 시험)보다 줄면 안 된다. 옮기거나 합쳐서 줄었으면 그 사실을 적는다.

## 6. Phase

### Phase 0. 기준선과 플랜 등록

- [x] `./check-all.sh` 를 한 번 실행해 모든 단계가 통과함을 확인하고, 단계별 시간과 시험 수(§2.1)를 "구현 중 드러난 것" 에 적는다
- [x] `CLAUDE.md` 에 "진행 중인 플랜" 절을 두고 이 파일을 한 줄로 가리킨다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 기준선(`c371bdc`, 2026-12-14): `./check-all.sh` 전체 통과(52 초). format 4 초 · lint 6 초 · build 5 초 · pack 8 초 · storybook 3 초 · test 14 초(139 파일 · 2,472 시험) · e2e 12 초(17 시험)
- 플랜을 쓴 뒤 버전이 `0.2.1` 로 올랐다. `src/core.ts` 의 `VERSION` 은 여전히 `'0.1.0'` 이다(§2.5)

### Phase 1. 회귀 기준선 시험

리팩터링 전에, 지금 동작을 **공개 경계로만** 관측하는 시험을 갖춘다. 관측 수단은 DOM 과 캔버스 대역의 props 다(§2.4).

**1-1. 편집기 시험을 공개 경계로 옮긴다**(`src/TwinSceneEditor.test.tsx`)

- [x] `renderEditor` 의 준비 완료 판정을 `useTwinEditorStore.getState().nodes` 대신 `canvas.props?.nodes` 길이로 한다
- [x] `editSomething()` 을 캔버스 대역의 `onTransformStart` → `onTransformEnd(id, transform)` 호출로 바꾼다(드래그 한 번과 같다)
- [x] 노드 수 · 이름 단언(196 · 229 · 231 · 235행)을 `canvas.props.nodes` 로 바꾼다
- [x] 선택 · 삭제(207 · 208행)를 `canvas.props.onSelect('lamp-1', false)` 와 삭제 도구 단추 누르기로 바꾼다
- [x] `afterEach` 의 `useTwinEditorStore.getState().clear()` 를 지운다. 대신 "편집기를 닫고 다시 그리면 앞의 노드가 남지 않는다" 시험을 더한다
- [x] 이 파일이 `@/store/twin-editor` 를 가져오지 않음을 확인한다

**1-2. 편집기 동작 중 시험이 없는 것을 더한다**(같은 파일, `describe('회귀 기준선')`)

- [x] 바인딩을 고치면(`BindingPanel` 에서 추가) 바뀜 표시가 나오고 `onDirtyChange(true)` 가 불린다. 저장하면 `useReplaceBindings` 가 놓인 노드의 바인딩만 받고 표시가 걷힌다
- [x] 미완성 바인딩이 있으면 문서를 저장하지 않고 띠에 `editor.bindingsIncomplete` 문구를 보인다
- [x] 배치를 되돌려도(`editor.undo` 단추) 바인딩은 남는다
- [x] 도구 막대: 이동 · 회전 · 크기 단추가 `canvas.props.transformMode` 를, 스냅 단추가 `canvas.props.snap` 을 바꾼다
- [x] 선택 도구 막대: 복제는 노드를 하나 늘리고, 바닥에 내리기 · X 정렬 · Z 정렬은 `canvas.props.nodes` 의 좌표를 바꾼다. 각각 되돌리기 한 칸이다
- [x] 캔버스에서 하나를 고르면 그 행이 펼쳐지고 속성 칸(`NodeInspector`)이 보인다. 둘을 고르면 펼침이 바뀌지 않는다. 데이터 탭을 고른 채 다른 노드를 고르면 데이터 탭이 유지된다
- [x] 벽 그리기: 단추를 누르면 `canvas.props.drawMode` 가 참이다. `onDrawPick` 을 두 점으로 부르면 벽 노드가 하나 생긴다. `Escape` 를 누르면 그리기가 끝나고, 그리는 중이 아니면 `Escape` 가 다른 처리(대화상자 닫기)를 막지 않는다. 높이 · 두께 칸 값이 새 벽의 파라미터가 된다
- [x] 평면도 이미지: 숨은 파일 입력에 그림을 넣으면 `canvas.props.underlay` 가 생기고(폭 20, 비율에 따른 깊이, 불투명도 0.6), 폭 칸을 바꾸면 깊이가 비율로 따라온다. 단추를 다시 누르면 걷히고 `URL.revokeObjectURL` 이 불린다(`Image` 는 대역으로 `onload` 를 부른다)
- [x] 올린 모델: 모델 탭에서 놓으면 노드 이름이 모델 이름이고 `position[1]` 이 `-(bbox.minY) * scale` 이다. 이름 바꾸기가 `useUpdateModel` 을 부른다. 씬에 놓인 모델을 지우면 수를 들고 다시 묻고, 확인하면 `force: true` 로 다시 부른다
- [x] 보기: 보기 메뉴에서 카메라를 고르면 `canvas.props.activeCameraId` 가 그 id 이고, 그 카메라 노드를 지우면 `null` 이다. 카메라를 고른 채 "시점에 맞추기" 를 누르면 대역의 `currentView()` 값으로 위치 · `fov` 가 바뀐다
- [x] 하늘 · 지면 같은 환경 에셋이 이미 놓여 있으면 카탈로그의 그 카드를 누를 수 없다
- [x] 바뀐 것이 있을 때 `beforeunload` 이벤트가 `preventDefault` 된다. 저장한 뒤에는 되지 않는다
- [x] 사이드바 구분선을 끌면 폭이 바뀌고 손을 떼면 `localStorage['cvp.twin.sidebarWidth']` 에 남는다. 다시 그리면 그 폭이다

**1-3. 뷰어 동작 중 시험이 없는 것을 더한다**(`src/TwinViewer.test.tsx`, `describe('회귀 기준선')`)

- [x] 각본 고치기 단추로 대화상자를 열고 저장하면 `useUpdateScenario` 가 `{scenarioId, input}` 을 받는다
- [x] 각본을 지우면 확인을 거쳐 `useDeleteScenario` 를 부르고 실시간으로 돌아온다
- [x] 상태 덮개의 노드를 누르면 그 노드가 강조되고(`canvas.props.selectedIds` 또는 강조 prop) 그 노드의 읽기가 보인다
- [x] 알림 띠의 닫기 단추가 띠를 걷는다
- [x] 표시 계산 고정: 견본 씬(값 · 흐름 · 이동 바인딩이 있는 것)에 정한 값을 넣고 `canvas.props.statusEmissive` · `canvas.props.animation` 을 `toEqual` 로 고정한다. 끊긴 채널은 회색(발광 0)이다
- [x] 되감기에서 기록을 고르면 `ReplayBar` 의 재생 · 속도 · 반복이 `useTwinReplay` 의 상태를 바꾼다

**1-4. 동결**

- [x] 이 Phase 의 커밋 해시를 이 파일 §6 Phase 1 아래에 "동결 기준 커밋" 으로 적는다. 이후 `git diff <해시> -- src/**/TwinSceneEditor.test.tsx src/**/TwinViewer.test.tsx e2e-tests/` 에는 import · `vi.mock` 경로 줄만 남아야 한다(D12)
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

동결 기준 커밋: `0770526`(`test: Freeze editor and viewer behavior baseline`). 이후의 확인은 `git diff 0770526 -- src/**/TwinSceneEditor.test.tsx src/**/TwinViewer.test.tsx e2e-tests/` 다.

구현 중 드러난 것:

- 시험 수: 139 파일 · 2,494 시험(기준선보다 22 늘었다). 편집기 시험 20 → 36, 뷰어 시험 32 → 38. `./check-all.sh` 전체 통과(52 초). format 3 초 · lint 6 초 · build 4 초 · pack 9 초 · storybook 3 초 · test 16 초 · e2e 11 초(17 시험). 시험 출력의 콘솔 블록 · 미처리 오류 0
- 제품 코드(`src/**` 의 시험이 아닌 파일)는 고치지 않았다. 바뀐 파일은 두 화면 시험뿐이다
- 두 시험 파일의 import 를 `vi.mock` 앞(파일 맨 위)으로 옮겼다(code-style 의 "테스트 파일 Import"). 캔버스 대역이 남기는 props 의 타입은 `Partial<TwinCanvasProps>` 다. 편집기 대역은 마운트 뒤 받은 props 를 `canvas.history` 에도 남긴다
- `editSomething()` 이 이름 바꾸기에서 끌어 옮기기(`belt-1` → [5, 0, 0])로 바뀌어, 저장 시험은 저장된 문서의 이름(`컨베이어 A`) 대신 `belt-1` 의 위치를 본다. 충돌 뒤 다시 불러오기 시험도 이름 대신 위치가 [0, 0, 0] 으로 돌아오는지 본다
- `afterEach` 의 스토어 비우기를 지워도 시험 사이에 노드가 새지 않는다. 편집기가 언마운트 때 스토어를 비우고, RTL 이 시험마다 언마운트한다. 그 effect 를 잠시 지우면 새 시험 "편집기를 닫고 다시 그리면 앞의 노드가 남지 않는다" 와 펼침 시험이 실패함을 확인했다
- 상태 덮개(1-3): 뷰어는 캔버스에 `selectedIds` 나 다른 강조 prop 을 넘기지 않는다. 덮개의 노드나 캔버스의 노드를 고르면 오른쪽 칸(`section`, 이름은 노드 이름)에 그 노드의 읽기가 보일 뿐이다. 플랜의 "그 노드가 강조되고" 는 지금 동작이 아니므로 시험은 실제 동작(`canvas.props.selectedIds` 가 없음 · 옆 칸 · 닫기 단추)을 고정했다
- 벽 그리기 · 평면도 깔기 · DXF 가져오기 단추는 선택 도구 막대에 있어 아무것도 고르지 않으면 없다. 평면도 폭 칸은 그리는 중에만 보인다. 시험은 먼저 노드를 고른다
- 미완성 바인딩으로 저장을 막으면 문서 버전은 그대로이고 바뀜 표시도 남는다
- 되감기(1-3): 타임라인 길이가 0 이면 재생을 눌러도 끝에 있어 재생되지 않는다(`useTwinReplay` 의 `atEnd`). 그래서 `recording-client` 대역의 길이를 시험이 정하게 했다(`replay.durationMs`, 기본 0). 재생 중의 프레임은 `requestAnimationFrame` 대역으로 멈춘다
- 드롭다운 메뉴 항목이 연 대화상자(올린 모델의 이름 변경 · 삭제 확인)를 닫으면 jsdom 에서 `body` 에 `pointer-events: none` 이 남는다. 대화상자가 열려 있는 동안은 오히려 빈 값이다. 당시에는 jsdom 에 닫힘 애니메이션이 없어 메뉴의 층이 대화상자와 같은 커밋에서 사라지는 순서 때문이라고 보았지만, 원인은 Radix 내부 패키지의 중복 설치였다(Phase 11 의 "구현 중 드러난 것"). 제품 코드는 고치지 않았고, 그 시험만 user-event 의 포인터 검사를 끄고 끝에 `body` 를 되돌렸다. 이 우회는 원인을 고치며 걷어냈다

### Phase 2. 폴더 재배치(동작 변화 없음)

§4.1 의 자리로 `git mv` 만 한다. 코드의 뜻은 바꾸지 않는다(D11).

- [x] `src/components/TwinCanvas.tsx` · `ThreeCanvas.tsx` · `TwinViewMenu.tsx` → `src/canvas/`. `hooks/useTwinViewHotkeys.ts` · `hooks/useTwinScreenMedia.ts` → `src/canvas/`
- [x] `src/components/SceneHeader.tsx` → `src/scene/`
- [x] `src/components/editor/*` → `src/editor/components/`. `hooks/useTwinEditorHotkeys.ts` · `hooks/useWallDrawing.ts` → `src/editor/hooks/`. `store/twin-editor.ts` → `src/editor/state/store.ts`
- [x] `src/components/viewer/*` · `TwinStatusOverlay.tsx` · `TwinEnterSiteMenu.tsx` · `TwinImmersiveOverlay.tsx` → `src/viewer/components/`. `hooks/useTwinLiveData.ts` · `useTwinReplay.ts` · `useTwinRecorder.ts` · `useTwinSimulation.ts` → `src/viewer/hooks/`
- [x] `src/TwinSceneEditor.tsx` → `src/editor/`, `src/TwinViewer.tsx` → `src/viewer/`. 시험 · 스토리도 함께 옮긴다
- [x] `hooks/useResizableSidebar.ts` → `src/ui/`
- [x] 모든 `@/…` import 와 `vi.mock('…')` 경로를 고친다. **대역 경로가 틀리면 `vi.mock` 이 조용히 무시되고 실제 WebGL 캔버스가 그려진다.** 두 화면 시험에 "캔버스 대역이 쓰였다(`canvas.props` 가 `null` 이 아님)" 단언이 있는지 확인하고, 없으면 준비 함수에 더한다
- [x] 스토리 `title` 이 경로를 따르면 새 자리에 맞게 고친다
- [x] `src/index.ts` 의 경로만 고친다(내보내는 이름은 그대로)
- [x] `docs/guides/origin.md` 의 "경로 대응" 표를 새 자리로 고친다
- [x] 동결 diff(Phase 1-4)에 경로 줄만 있음을 확인한다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 옮긴 파일은 81 개다(시험 · 스토리 포함). 모두 `git mv` 로 옮겨 `git diff -M` 이 이름 바뀜으로 잡는다. 내용이 바뀐 줄은 `@/…` import · `vi.mock` 경로 · 스토리 `title` · `src/index.ts` 의 경로뿐이다. 내보내는 이름은 그대로다
- 플랜에 없는 파일은 없었다. `src/components/` · `src/hooks/` · `src/store/` 의 파일이 모두 목록에 있었고, 함께 옮긴 것은 각 파일의 시험 · 스토리(`useResizableSidebar.test.ts` → `src/ui/` 등)다. 세 폴더는 비워서 지웠다
- 스토리 `title` 은 원본 앱의 경로(`components/twin/…` · `components/twin/editor/…` · `components/twin/viewer/…` · `vision/ThreeCanvas`)를 따랐으므로 새 자리(`canvas/TwinCanvas` · `editor/components/SceneTree` · `viewer/components/ValuesPanel` · `editor/TwinSceneEditor` · `viewer/TwinViewer` 등)로 고쳤다. 스토리 id 를 가리키는 곳은 저장소에 없다. `src/ui/` 의 스토리는 옮기지 않았으므로 그대로 둔다
- `src/lib/twin/immersive-rig.ts` 가 `@/editor/hooks/useTwinEditorHotkeys` 의 `shouldIgnoreHotkey` 를 가져온다(전에는 `@/hooks/…`). `lib` 이 `editor` 에 기대는 방향이라 Phase 3 의 층 규칙에 걸린다. 이 Phase 에서는 경로만 고쳤다
- `src/lib/**` 주석의 `components/vision/…` · `components/feedback/…` 은 원본 앱의 경로를 가리키므로 그대로 둔다. `src/boundary.test.ts` 의 `@/hooks/e` 같은 문자열은 경계 검사의 가짜 소스라 그대로 둔다
- 캔버스 대역 확인: 편집기 시험은 준비 함수가 `canvas.props?.nodes` 의 길이를 기다리고(대역이 쓰이지 않으면 시간 초과), 뷰어 시험은 준비 함수에 `expect(canvas.props).not.toBeNull()` 이 이미 있다. 단언을 더하지 않았다
- 동결 diff: `git diff -M 0770526 -- src/**/TwinSceneEditor.test.tsx src/**/TwinViewer.test.tsx e2e-tests/` 는 두 화면 시험의 이름 바뀜과 파일마다 3 줄(화면 import · `TwinCanvas` 타입 import · `vi.mock('@/canvas/TwinCanvas')`)뿐이다. `e2e-tests/` 는 바뀌지 않았다
- `./check-all.sh` 전체 통과(52 초). format 3 초 · lint 6 초 · build 5 초 · pack 8 초 · storybook 4 초 · test 15 초 · e2e 11 초(17 시험). 시험 수는 그대로 139 파일 · 2,494 시험이고 콘솔 블록 · 미처리 오류 0
- `docs/guides/origin.md` 의 "경로 대응" 표는 원본의 `components/vision` · `components/twin` · `stores` · `hooks` 를 한 줄씩 대던 것을 파일별로 갈라 새 자리를 적었다

### Phase 3. 경계 장치와 공용 기초

- [x] `src/ui/useControllableState.ts`: `useControllableState<T>({value, defaultValue, onChange})` → `[value, setValue]`. controlled 일 때 내부 상태를 쓰지 않고, uncontrolled 에서 controlled 로 바뀌면 개발 중 경고 없이 바깥 값을 따른다. 시험: controlled · uncontrolled · `onChange` 가 같은 값에는 불리지 않음
- [x] `src/ui/usePersistentState.ts`: `usePersistentState(key, defaultValue, {parse, serialize})`. `localStorage` 를 쓸 수 없는 환경(예외)에서 기본값으로 동작한다. 시험 포함
- [x] `useResizableSidebar` 를 `{width?, defaultWidth, onWidthChange?, min, max}` 로 바꾼다. 저장은 하지 않는다. `TwinSceneEditor` 는 `usePersistentState('cvp.twin.sidebarWidth', …)` 로 같은 키에 저장한다(D9). Phase 1-2 의 사이드바 시험이 그대로 통과해야 한다
- [x] `eslint.config.js`: §4.2 의 층별 `no-restricted-imports` 블록을 더한다. 진입점(`@/core` · `@/editor` · `@/viewer` · `@/index`)을 진입점 파일 밖에서 가져오지 못하게 한다. 아직 어기는 파일은 `BOUNDARY_EXCEPTIONS` 배열에 경로로 둔다(D13)
- [x] `src/boundary.test.ts`: L1 경로의 소스에 `localStorage` · `sessionStorage` · `@/host` 문자열이 없음을 본다(주석 제외, 기존 `stripComments` 재사용). 같은 `BOUNDARY_EXCEPTIONS` 를 읽는다(`eslint.config.js` 와 시험이 함께 쓰도록 `scripts/boundary-exceptions.mjs` 에 둔다)
- [x] `ValuesPanel` · `TwinStatusOverlay` 에 `formatTime(value): string` prop 을 더하고 `useFormatDateTime` 을 지운다. `TwinViewer` 가 `useFormatDateTime().formatTime` 을 넘긴다. 두 스토리에서 `withHost` 를 뗀다. 두 파일을 예외 목록에서 뺀다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 새 API. `useControllableState<T>({value?, defaultValue, onChange?}): [T, setValue]`(`setValue` 는 렌더마다 같고 갱신 함수를 받는다. controlled 면 사본 없이 `value` 를 돌려주고 `onChange` 로 알리기만 한다. uncontrolled 에서 한 처리기 안의 갱신 함수는 앞의 결과에 이어 계산한다). `usePersistentState<T>(key, defaultValue, {parse?, serialize?}?): [T, setValue]`(기본은 JSON. `parse` 가 `undefined` 를 돌려주거나 던지면 기본값. 저장소가 던지거나 없으면 기본값으로 동작하고 기억하지 못할 뿐이다. `key` 는 처음 그릴 때만 읽는다)
- 사이드바의 저장 시점: `useResizableSidebar({width?, defaultWidth, onWidthChange?, onWidthCommit?, min, max})` 로 했다. `onWidthChange` 는 D5 대로 폭이 바뀔 때마다(포인터가 움직일 때마다) 부르고, 손을 뗄 때 마지막 폭으로 `onWidthCommit` 을 한 번 부른다(움직이지 않고 떼도 부른다. 전의 저장과 같다). Radix Slider 의 `onValueChange` · `onValueCommit` 과 같은 짝이다. "`onWidthChange` 를 손을 뗄 때만 부르고 끄는 동안의 폭은 안에 둔다" 는 안은 controlled 폭이 끄는 동안 바깥 값과 어긋나 D5 의 뜻과 맞지 않아 버렸다. `TwinSceneEditor` 는 `usePersistentState('cvp.twin.sidebarWidth', 288, {parse, serialize: String})` 의 값을 `defaultWidth` 로, 그 setter 를 `onWidthCommit` 으로 넘긴다. 키와 값 꼴(`'388'`)은 그대로이고, 범위 밖의 옛 값을 버리는 판정은 `parseSidebarWidth(raw, {min, max})`(`src/ui/useResizableSidebar.ts`)로 옮겼다. Phase 7 의 L3 선택 prop 은 `onSidebarWidthChange?` 에 더해 `onSidebarWidthCommit?` 을 둘 수 있다
- 동결된 사이드바 시험(Phase 1-2)은 그대로 통과한다. `useResizableSidebar.test.ts` 의 저장 시험(저장된 폭으로 시작 · 범위 밖이면 기본 폭 · 손을 뗄 때 저장)은 `usePersistentState.test.ts` 와 `parseSidebarWidth` 시험으로 옮겼고, 사이드바 훅에는 "저장소를 만지지 않는다" · controlled · 확정 시험을 더했다
- ESLint 층 블록(`eslint.config.js`): 같은 파일에 맞는 블록이 여럿이면 뒤의 `no-restricted-imports` 가 앞의 것을 통째로 덮는다. 그래서 라이브러리 공통 패턴(`~/` · 패키지 이름 · 상대 경로)을 `LIBRARY_PATTERNS` 로 두고 모든 층 블록에 함께 넣었다. 블록은 (1) `src/**` 공통, (2) 진입점 파일 · 시험 · 스토리 밖에서 진입점 모듈(`@/core` · `@/index` · `@/editor` · `@/viewer`, `paths` 라 정확히 그 이름만) 금지, (3) L1(`@/host/**` · `@/*/state/**` · `@/*/hooks/**`), (4) 세션 스토어(`react` · `react-dom` · `@/host/**`), (5) `lib/`(`@/editor` · `@/viewer` · `@/host` · `@/canvas` · `@/scene`) 다. 시험 · 스토리는 층 블록 밖이다(host 로 그려 보는 시험, Phase 6 의 `*.composed.stories.tsx`, Phase 10 의 진입점 조립 시험이 있다). 예외 목록의 파일은 층 블록의 `ignores` 로 빠지고 (1) · (2) 는 그대로 받는다. 위반을 잠시 넣어 확인했다: L1 의 host · 스토어 · 훅 · 상대 경로 · 진입점, `import type` 의 host, 예외 파일의 진입점 · 상대 경로, 스토어의 `react` · `react-dom/client` · host, `lib/` 의 `@/canvas` · `@/scene` · `@/editor/hooks` · `@/index` 가 모두 오류이고, `@/canvas/TwinCanvas` · `@/editor/components/…` · `zundo` · `@/ui/cn` · 시험의 `@/core` 는 오류가 아니다
- `src/boundary.test.ts` 는 같은 층 규칙을 `importSpecifiers`(동적 `import()` · `vi.mock()` 포함)로 다시 보고, L1 소스(주석 제외)의 `localStorage` · `sessionStorage` · `@/host` 글자, 진입점 모듈의 가져오기, 예외 목록의 신선함(파일이 있음 · 층에 속함 · 아직 어김 · 까닭이 있음)을 본다. 위반과 낡은 예외를 잠시 넣어 각 시험이 실패함을 확인했다. `src/` 는 상대 경로를 가져오지 않으므로 시험은 `scripts/boundary-exceptions.mjs` 를 파일 주소의 동적 `import()` 로 읽는다
- 예외 목록(`BOUNDARY_EXCEPTIONS`, 5 개, 모두 Phase 6 에서 뺀다): `src/editor/components/AssetBrowser.tsx` · `BindingPanel.tsx` · `BindingTargets.tsx` · `ScreenImageLibrary.tsx` · `ModelImportDialog.tsx`. 모두 host 훅을 부른다
- 예외로 두지 않고 고친 위반 둘: `src/lib/twin/immersive-rig.ts` 가 `@/editor/hooks/useTwinEditorHotkeys` 의 `shouldIgnoreHotkey` 를 가져오던 것은 그 함수와 `isEditable` 을 `src/lib/hotkeys.ts` 로 옮겨 고쳤다(`useTwinEditorHotkeys` · `useTwinViewHotkeys` · `immersive-rig` 가 함께 쓴다, 시험을 더했다). 플랜에 없던 위반으로 `src/canvas/TwinCanvas.tsx`(L1)가 `@/editor/state/store` 의 `TWIN_SNAP_STEPS` 를 가져오고 있었다. 상수를 `src/constants/snap.ts` 로 옮겨 고쳤다(`useWallDrawing` 도 그곳에서 읽는다. 스토어에서 다시 내지 않는다. §4.3 의 줄을 고쳤다)
- `ValuesPanel` · `TwinStatusOverlay` 는 `formatTime`(필수)과 함께 `toISOString?` 도 받는다. 두 조각이 `<time>` 의 `dateTime` · `title` 에 host 의 `toISOString` 을 쓰고 있어, `formatTime` 만 받으면 host 가 정한 ISO 표기가 빠진다. 없으면 `src/lib/datetime.ts` 의 `isoDateTime`(데모 host · 가짜 host 와 같은 결과)이다. `TwinViewer` 는 `useFormatDateTime()` 의 둘을 모두 넘긴다. 두 조각의 시험은 `@/host/hooks` 대역을 지우고 prop 을 넘기며, `toISOString` prop 시험을 하나씩 더했다. `docs/guides/origin.md` 의 해당 줄을 고쳤다
- 동결 diff(`git diff -M 0770526 -- src/TwinSceneEditor.test.tsx src/TwinViewer.test.tsx src/editor/TwinSceneEditor.test.tsx src/viewer/TwinViewer.test.tsx e2e-tests/`)는 Phase 2 와 같이 파일마다 경로 3 줄뿐이다. 이 Phase 에서 두 화면 시험과 `e2e-tests/` 는 바뀌지 않았다
- `./check-all.sh` 전체 통과(1 분 18 초). format 4 초 · lint 17 초 · build 14 초 · pack 9 초 · storybook 3 초 · test 17 초 · e2e 14 초(17 시험). lint 를 따로 다시 재면 6 초다. 시험은 143 파일 · 2,528 시험(Phase 2 보다 4 파일 · 34 시험 늘었다: `useControllableState` 9 · `usePersistentState` 7 · `hotkeys` 3 · `datetime` 2 · `boundary` +8 · `useResizableSidebar` +3 · `ValuesPanel` +1 · `TwinStatusOverlay` +1). 콘솔 블록 · 미처리 오류 0

### Phase 4. 순수 파생을 `core` 로

- [x] `src/lib/twin/readings.ts`: §4.6 의 `nodeReadings` · `statusEmissiveOf` · `STATUS_EMISSIVE` · `nodeAnimations` · `valueEntriesOf` 를 `TwinViewer` 에서 그대로 옮긴다. 시험: 끊긴 채널은 `unknown` · 화면 이미지 바인딩은 읽기에 없음 · 노드 상태는 가장 나쁜 것 · `travel` 을 물린 노드는 값 0 이어도 기록이 있음 · 아무것도 물리지 않은 노드는 기록이 없음
- [x] `paramOverrides` · `flowSpeed` · `travelOffset` · `hasTravelInput` 의 import 그래프가 three 에 닿지 않는지 `boundary.test.ts` 로 확인한다. 닿으면 `readings.ts` 를 루트 진입점에서만 내고 그 사실을 적는다
- [x] `src/lib/twin/editor-bindings.ts`: `bindingSummaryOf` · `bindingsReadyToSave(nodes, bindings): boolean` · `liveBindings(nodes, bindings)`. 시험: 미완성 대상 · 틀린 키 · 겹친 키 · 지운 노드의 바인딩
- [x] `src/lib/twin/placement.ts`: `assetNodeSource(asset)`(파라메트릭이면 빌더 기본값) · `modelNodePlacement(model, scale)`(`{source, overrides}`, 바닥 높이). 언어별 이름은 인자로 받는다(`t` 를 가져오지 않는다). 시험 포함
- [x] `TwinViewer` · `TwinSceneEditor` 가 새 함수를 쓰게 바꾼다. Phase 1-3 의 표시 계산 고정 시험이 그대로 통과해야 한다
- [x] `src/core.ts` 에서 낸다. `docs/guides/api.md` 의 `core` 표에 더한다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 고른 시그니처. `nodeReadings(nodes, bindings, values, staleKeys?): TwinNodeReading[]` 의 셋째 인자는 제공자 전체가 아니라 값 맵(`TwinValueMap`)이다. 지금 코드의 "끊김은 실시간 값에만" 판정(`provider === live`)은 화면에 남기고, 화면이 실시간일 때만 `live.staleKeys` 를 넘긴다. `statusEmissiveOf(readings): Record<string, number>` · `STATUS_EMISSIVE`(전의 `EMISSIVE`) · `nodeAnimations(nodes, bindings, values): Record<string, TwinNodeAnimation>` · `valueEntriesOf(nodes, bindings): ValueEntry[]`. 계산 본문은 그대로 옮겼다(미디어 바인딩을 읽기에서 빼는 것, 움직임은 모든 바인딩을 입력으로 보는 것, `travel` 을 물린 노드는 값 0 이어도 기록을 남기는 것 포함)
- 타입 자리: `TwinNodeReading`(전에는 `TwinStatusOverlay`) · `ValueEntry`(전에는 `ValuesPanel`) · `TwinNodeAnimation`(전에는 `TwinCanvas`)을 `src/lib/twin/readings.ts` 로 옮겼다. `lib/` 은 L1 조각을 가져올 수 없기 때문이다. 세 조각은 lib 에서 타입을 가져오고 다시 내지 않는다(조각의 시험 · 스토리도 lib 에서 가져오게 고쳤다). `TwinNodeAnimation` 은 `core` 에서 나가므로 `src/index.ts` 의 캔버스 묶음에서 그 이름을 지웠다(루트는 `export * from '@/core'` 로 그대로 낸다). `ValueEntry` 는 `@/types/twin` 의 `TwinValueEntry`(값 API 한 줄)와 이름이 비슷하지만 뜻이 다르다. 이름은 Phase 10 의 API 정리에서 다시 본다
- `src/lib/twin/editor-bindings.ts`: `bindingSummaryOf(bindings): Map<string, NodeBindingSummary>` · `liveBindings<T>(nodes, bindings): T[]` · `bindingsReadyToSave(nodes, bindings): boolean`. `nodes` 는 `{id}` 만 본다. `bindingsReadyToSave` 는 `liveBindings` 로 고른 것에서 키 겹침을 판정한다(지운 노드와 키가 겹쳐도 보낼 것에는 하나뿐이라 막지 않는다. 지금의 `handleSave` 와 같다). `NodeBindingSummary` 는 `SceneTree` 에서 옮겼고 `SceneTree` 는 lib 에서 가져온다
- `src/lib/twin/placement.ts`: `assetNodeSource(asset): TwinNodeSource` · `modelNodePlacement(model, scale = 1): TwinNodePlacement`(`{source, overrides}`). 계획의 "언어별 이름은 인자로 받는다" 는 `assetNodeSource` 가 이름을 아예 다루지 않는 쪽으로 했다. 이름을 받는 함수를 두면 GLB 에셋에도 부르는 쪽이 문구(`t`)를 먼저 찾아야 하고, `t` 를 함수 인자로 넘기지 않는다는 규칙(code-style)도 있다. 파라메트릭 이름 고르기는 편집기의 `placeAsset` 에 남겼다(Phase 7 의 `usePlacement` 로 간다). 모델 이름은 언어별이 아니라 `modelNodePlacement` 가 싣는다
- core 와 루트: `animation.ts` 가 가져오는 것은 `lib/twin/document` · `lib/twin/parametric`(이미 `core` 에서 내는 것)뿐이고 three · React · DOM 에 닿지 않는다. `src/boundary.test.ts` 의 "reaches no React, three or DOM globals from src/core.ts" 가 통과한다. 세 파일 끝에 `three` 가져오기를 잠시 넣으면 이 시험이 세 파일을 모두 위반으로 잡는 것을 확인했다. 그래서 세 모듈을 `src/core.ts` 에서 낸다(루트는 `core` 를 다시 낸다)
- 줄 수: `TwinViewer` 923 → 826, `TwinSceneEditor` 1,193 → 1,150
- 동결 diff(`git diff -M 0770526 -- src/TwinSceneEditor.test.tsx src/TwinViewer.test.tsx src/editor/TwinSceneEditor.test.tsx src/viewer/TwinViewer.test.tsx e2e-tests/`)는 Phase 2 와 같이 파일마다 경로 3 줄뿐이다. 표시 계산 고정(1-3) · 바인딩 저장 · 올린 모델 놓기 시험이 고치지 않고 통과한다
- `docs/guides/api.md` 에 "표시 계산과 편집 판정(`core`)" 표를 두고, 진입점 표의 `core` 줄에 표시 계산 · 편집 판정을 더했다
- `./check-all.sh` 전체 통과(55 초). format 3 초 · lint 6 초 · build 5 초 · pack 8 초 · storybook 4 초 · test 17 초 · e2e 12 초(17 시험). 시험은 146 파일 · 2,557 시험(Phase 3 보다 3 파일 · 29 시험 늘었다: `readings` 12 · `editor-bindings` 10 · `placement` 7). 콘솔 블록 · 미처리 오류 0

### Phase 5. 편집 세션(스토어 팩토리)

- [x] `src/editor/state/store.ts`: `createTwinEditorStore(init)`(§4.3). 모듈 변수 `dragBaseline` 과 `withoutHistory` 를 팩토리 안의 클로저로 옮기고, 액션 안의 `useTwinEditorStore.temporal` 을 그 인스턴스의 `temporal` 로 바꾼다. 바인딩 슬라이스(`bindings` · `bindingsDirty` · `setBindings` · `loadScene` · `markSaved({bindings})`)를 더한다. `partialize` 는 `{nodes}` 그대로다(D4). 모듈 싱글턴 `useTwinEditorStore` 를 지운다
- [x] `src/editor/state/store.test.ts`: 지금 시험(269줄)을 `createTwinEditorStore()` 인스턴스로 바꾼다. 더할 시험: 두 인스턴스는 노드 · 선택 · 기록을 나누지 않는다 · 한쪽의 드래그 중(`beginTransform`)이 다른 쪽 commit 에 영향을 주지 않는다 · `setBindings` 는 기록에 남지 않는다 · `loadScene` 은 기록을 비운다
- [x] `src/editor/hooks/useTwinEditor.ts`: `createTwinEditor` · `useTwinEditor` · `useTwinEditorState`(§4.3). `actions` 객체는 인스턴스마다 한 번 만든다. 시험: 렌더가 거듭되어도 `actions` 가 같은 객체 · `useTwinEditorState` 가 고른 조각이 바뀔 때만 다시 그린다
- [x] `useTwinEditorHotkeys(editor, enabled, handlers)` 로 바꾸고 시험을 인스턴스로 바꾼다
- [x] `TwinSceneEditor` 가 `useTwinEditor()` 로 자기 세션을 만들고, `bindings` · `bindingsDirty` 의 `useState` 를 세션으로 옮긴다. 언마운트 때 `clear()` 를 부르던 effect 를 지운다(인스턴스가 함께 사라진다). 선택 prop `editor?: TwinEditor` 를 더한다(주면 그것을 쓴다)
- [x] 새 시험(`src/editor/TwinSceneEditor.test.tsx` 의 동결 블록 밖): 편집기 둘을 한 페이지에 그리면 한쪽에서 놓은 장비가 다른 쪽 캔버스에 없다(단축키는 한쪽만 켠다, D16)
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 스토어(`src/editor/state/store.ts`): `createTwinEditorStore(init?: TwinEditorInit): TwinEditorStore`(`TwinEditorInit = {nodes?, bindings?}`, 처음 값은 바뀜도 되돌리기 기록도 아니다). `zustand/vanilla` 의 `createStore` 로 만들어 React 에 닿지 않는다. `dragBaseline` · `withoutHistory` 는 팩토리 안의 클로저이고 액션은 자기 인스턴스의 `temporal` 만 부른다. 상태 타입은 `TwinEditorSnapshot`(값) · `TwinEditorActions`(액션) · `TwinEditorState`(둘의 합)로 갈랐다. `loadNodes` · `clear` 는 쓰는 곳이 `loadScene` 과 지운 언마운트 effect 뿐이라 지웠다. `setBindings` · `markSaved` 는 `withoutHistory` 안에서 고친다. zundo 는 `partialize` 가 `{nodes}` 여도 `set` 마다 기록을 한 칸 쌓으므로(같음 비교 없음), 멈추지 않으면 바인딩을 고칠 때마다 아무것도 바꾸지 않는 되돌리기 칸이 생긴다. `setBindings` · `loadScene` · `markSaved` 는 `readonly` 배열을 받아 복사한다(§4.3 의 `TwinBindingInput[]` 보다 넓다)
- 세션(`src/editor/hooks/useTwinEditor.ts`): `createTwinEditor(init?)` · `useTwinEditor(init?)`(`useState` 의 지연 초기값이라 `init` 은 처음 한 번) · `useTwinEditorState(editor, select, equal = shallow)`. zustand 5 의 `useStore` 는 비교 함수를 받지 않고 `zustand/traditional` 은 `use-sync-external-store` 를 의존성으로 더해야 해서, `useShallow` 와 같은 방식(앞의 값과 같으면 앞의 값을 돌려준다)에 비교 함수만 받게 했다. `actions` 는 스토어 상태에서 값 칸을 뺀 객체를 세션을 만들 때 한 번 고른다(zustand 의 액션 함수는 처음 만든 것이 바뀌지 않는다). `history` 도 세션마다 한 객체다
- `useTwinEditorHotkeys(editor, enabled, handlers)`. 시험은 세션 인스턴스로 바꾸고 "켠 세션의 선택만 지운다" 를 더했다
- `TwinSceneEditor`: 선택 prop `editor?` · `hotkeys?`(기본 `true`)를 더했다(D14 의 선택 prop). `hotkeys={false}` 는 편집 단축키(삭제 · Esc)와 보기 단축키(`useTwinViewHotkeys`)를 함께 끈다. 보기 단축키도 `window` 에 걸리기 때문이다. 훅은 조건 없이 불러야 하므로 `editor` 를 받아도 `useTwinEditor()` 로 빈 세션 하나를 만들어 두고 쓰지 않는다. 값은 `useTwinEditorState` 한 번으로 일곱 칸을 객체로 고른다(얕은 비교). 처리기(`handleSelect` · 변형 셋 · 보이기 · 잠그기 등)는 `actions` · `editor` 에만 기대므로 렌더가 거듭되어도 같다. 바인딩 `useState` 둘은 세션으로 옮겼다(`BindingPanel` 의 `onChange` 는 `actions.setBindings` 그대로). 씬 싣기는 노드 · 바인딩을 함께 `loadScene` 으로 레이아웃 effect 에서 한다. 전에는 바인딩만 렌더 중에 화면 상태로 넣었는데, 이제 바깥 스토어라 렌더 중에 고칠 수 없다. 세션이 바뀌면(`editor` prop) 받은 씬을 새 세션에 다시 싣는다. 언마운트 때 `clear()` 하던 effect 는 지웠고 동결 시험 "편집기를 닫고 다시 그리면 앞의 노드가 남지 않는다" 가 그대로 통과한다
- 저장 흐름(검사 → 문서 → 썸네일 → 바인딩 교체 → `markSaved({bindings: live})`)은 그대로다. 다른 점 하나: 지운 노드의 바인딩을 떨구는 `liveBindings` 가 저장을 시작할 때 읽은 노드(보낸 문서의 노드)를 쓴다. 전에는 썸네일을 올린 뒤의 스토어 노드를 읽어, 저장하는 사이에 지운 노드의 바인딩이 서버 문서에는 있는 노드인데도 떨어질 수 있었다
- 편집기 둘 시험은 동결 파일 밖의 새 파일 `src/editor/TwinSceneEditor.multi.test.tsx` 에 두었다. 동결 파일의 캔버스 대역은 마지막에 그린 props 하나만 `canvas.props` 에 남겨 편집기 둘을 가를 수 없고, 대역을 넓히면 기존 줄이 바뀐다. 새 파일의 대역은 자기 자리에 `data-names`(그리는 노드 이름)를 적는 `div` 를 그리고, 시험은 편집기마다 `section` 안에서 그 자리를 읽는다. 시험 셋: 왼쪽 카탈로그로 놓은 장비가 오른쪽 캔버스에 없고 바뀜 표시 · 실행 취소도 제 것만이다 · 단축키는 켠 편집기(왼쪽)에만 걸린다(오른쪽 `hotkeys={false}`, 양쪽에서 같은 노드를 고르고 `Delete`) · `editor` 로 준 세션에 씬을 싣고 편집한다. `useTwinEditor` 를 잠시 모듈 하나의 세션으로 바꾸면 앞의 두 시험이 실패함을 확인했다
- 공개 API: `src/index.ts` 에서 `useTwinEditorStore` 를 지우고 `createTwinEditor` · `useTwinEditor` · `useTwinEditorState` · `TwinEditor` · `TwinEditorActions` · `TwinEditorInit` · `TwinEditorSnapshot` · `TwinEditorStore` 를 낸다(Phase 10 에서 `@cvprun/twin/editor` 로 정리한다). `docs/guides/api.md` 의 진입점 표 · 편집기 prop 표를 고치고 "편집 세션" 절을 더했다. README 두 개와 `CLAUDE.md` 는 스토어를 말하지 않아 고치지 않았다
- 줄 수: `TwinSceneEditor` 1,150 → 1,170(prop 둘과 주석, `useCallback` 의 의존성 줄)
- 동결 diff(`git diff -M 0770526 -- src/TwinSceneEditor.test.tsx src/TwinViewer.test.tsx src/editor/TwinSceneEditor.test.tsx src/viewer/TwinViewer.test.tsx e2e-tests/`)는 Phase 2 와 같이 파일마다 경로 3 줄뿐이다. 이 Phase 에서 두 화면 시험과 `e2e-tests/` 는 바뀌지 않았다
- `./check-all.sh` 전체 통과(52 초). format 4 초 · lint 5 초 · build 5 초 · pack 8 초 · storybook 4 초 · test 15 초 · e2e 11 초(17 시험). 시험은 148 파일 · 2,577 시험(Phase 4 보다 2 파일 · 20 시험 늘었다: `store` +8 · `useTwinEditor` 8 · `useTwinEditorHotkeys` +1 · `TwinSceneEditor.multi` 3). 콘솔 블록 · 미처리 오류 0

### Phase 6. 편집기의 잎 조각을 controlled 로

- [x] `useTwinAssetCatalog()` 를 만들고 `AssetBrowser` 를 §4.5 대로 바꾼다. 탭 · 분류 · 검색은 `useControllableState`. 시험(`AssetBrowser.test.tsx`)은 host 대신 props 로 그리도록 바꾸고, 훅 시험(`useTwinAssetCatalog.test.tsx`)은 `createFakeHost` + `renderHook` 으로 쓴다. 카탈로그 썸네일 3단(구운 주소 → 임시 썸네일 → 도형)은 그대로다
- [x] `BindingPanel` · `BindingTargets` 가 `screenImages` prop 을 받게 한다. 지금 시험의 "host 에 화면 그림 묶음이 없으면 화면 이미지 종류가 없다" 는 "`screenImages` 가 없으면" 으로 같은 단언을 유지한다
- [x] `useScreenImageLibrary()` 를 만들고 `ScreenImageLibrary` 를 그리기만 하게 바꾼다. 올리기 전 검사(`inspectScreenImage`)는 훅이 한다
- [x] `useModelImport({onImported})` 를 만들고 `ModelImportDialog` 를 그리기만 하게 바꾼다. 열림이 바뀔 때 상태를 비우는 지금의 `syncedOpen` 처리는 훅의 `reset()` 과 L3 의 `onOpenChange` 로 옮긴다. 중단(`AbortSignal`) · 진행률이 그대로인지 시험한다
- [x] `useFloorplanImport({file, open})` 를 만들고 `FloorplanImportDialog` 를 그리기만 하게 바꾼다. 시험: DXF 고정 파일(`src/lib/dxf/__fixtures__/room.dxf`)로 레이어 역할 · 단위 · 원점 · 바닥판 · 기둥 선택이 `build()` 결과에 반영된다
- [x] 다섯 조각의 스토리에서 `withHost` 를 떼고 props 로 그린다. 훅을 쓰는 조립 예는 `*.composed.stories.tsx` 로 따로 둔다
- [x] 예외 목록에서 이 조각들을 뺀다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 훅이 돌려주는 이름을 조각의 prop 이름(D5 의 `x` · `onXChange` · `onVerb`)과 맞췄다. 편집기는 `<AssetBrowser {...assetCatalog} />` · `<ModelImportDialog {...modelImport} open onOpenChange />` 처럼 펼쳐 넘긴다. §4.4 의 `retry` · `setName` · `submit()` 같은 이름은 그래서 `onRetry` · `onNameChange` · `onSubmit` 이 됐다(§4.4 의 네 줄을 고쳤다). 훅의 값 타입(`TwinAssetCatalog` · `TwinScreenImageLibrary` · `TwinModelImport` · `TwinFloorplanImport`)은 훅 파일에 두고, 조각은 자기 props 타입만 안다. L2 가 L1 을 가져오지 않고 구조 타입으로 맞는다
- `useTwinAssetCatalog()`: `{assets, phase, stale, onRetry, thumbnailUrl}`. 다시 받기 실패의 알림 줄(지금의 `phase === 'ready' && isError`)을 조각이 알 수 있게 `stale` 을 더했다(`resolveCardState` 의 `stale` 과 같은 뜻). `AssetBrowser` 는 `assets` · `phase`(기본 `'ready'`) · `stale` · `onRetry` · `thumbnailUrl(asset)` 와 controllable 셋(`tab` · `category` · `search`, 각각 `default…` · `on…Change`)을 받는다. 탭 타입은 `AssetBrowserTab`. 분류 · 검색으로 거르기는 번역된 빌더 이름을 보므로 조각에 남겼다. 썸네일 3단(구운 주소 → 임시 그림 → 도형)은 `AssetPreview` 가 host 대신 `thumbnailUrl` 을 부를 뿐 그대로이고, 기존 썸네일 시험 11 개가 props 로 그대로 통과한다. 올린 모델 탭은 `models` 가 없으면 없다(D7). 편집기는 `features.models ? (models ?? []) : undefined` 를 넘긴다 — 모델 목록을 받는 중에도 탭이 지금처럼 남는다
- 화면 그림이 `BindingTargets` 에 닿는 길: **슬롯**으로 했다. `BindingPanel` · `ScreenImagePicker` 는 `screenImages?: BindingScreenImages`(`{images?, phase?, renderLibrary?(props)}`)를 받는다. `renderLibrary` 는 `{open, onOpenChange, selectedId, onPick}`(`ScreenImageLibrarySlotProps`)를 받아 라이브러리 창을 그린다. 창의 열림은 지금처럼 고르는 칸(L1, D6)이 든다. 계획의 `{images, phase, imageUrl, onOpenLibrary}` 는 창을 화면 하나에 두는 모양이라, 어느 바인딩이 창을 열었는지 화면이 따로 들고 고른 그림을 그 바인딩에 되돌려야 해서 버렸다. `imageUrl` 은 고르는 칸이 쓰지 않아 뺐다. 편집기는 `useScreenImageLibrary()` 를 한 번 불러 목록 · 단계를 넘기고, 슬롯은 파일 안의 `ManagedScreenImageLibrary`(훅 + 창)를 그린다. 창마다 훅을 부르므로 알림 · 지우기 확인이 지금처럼 창마다 따로다. 묶음이 없는 host 에서는 `screenImages` 를 넘기지 않는다. 시험 "host 에 화면 그림 묶음이 없으면 …" 은 "screenImages 가 없으면 화면이 있어도 화면 이미지 종류가 없다" 로 이름만 바꾸고 단언은 그대로다
- `useScreenImageLibrary()`: 묶음이 없으면 `undefined`(D7). 지우기 확인 대상(`pendingDelete`)과 `onDeleteRequest` · `onDeleteCancel` · `onDeleteConfirm` 을 훅에 두었다. 확인 창이 닫히는지가 지우기의 결과(실패면 이유를 남기고 연 채로 둔다)에 달려서다. D6 의 "삭제 확인은 L1" 은 결과를 기다리지 않는 확인(`ModelLibrary`)의 경우다. 계획의 `broken` · `markBroken`(읽지 못한 그림)은 그리기의 일이라 `AssetPreview` 의 `brokenUrl` 처럼 조각에 남겼다. 단계는 지금 판정(`isLoading` → 받는 중, 받아 둔 것 없이 `isError` → 실패, 그 밖은 목록)을 그대로 옮겼다. 알림 문구(거절 · 지운 그림을 건 씬 수)는 훅이 `t` 로 만든다(host 의 `errorText` 와 같이 문구가 데이터로 온다)
- `useModelImport({open, file, onImported})` · `useFloorplanImport({open, file, onImport})`: 바깥에서 받은 파일(`file`)과 닫힐 때 비우기(`syncedOpen`)를 열림을 받는 훅 안으로 옮겼다. 계획의 `reset()` · L3 의 `onOpenChange` 대신 이 모양으로 한 것은 비우는 때(열림이 거짓으로 바뀔 때)가 지금과 정확히 같아서다. 가져오기가 끝나면 훅이 `onImported` · `onImport` 를 부르고, 편집기가 그 안에서 놓고 닫는다(전에는 대화상자가 `onImported` 뒤에 `onOpenChange(false)` 를 불렀다. 순서가 같다). 계획의 `build(): TwinNode[]` 는 두지 않고 `onSubmit()` 이 노드를 `onImport` 로 넘긴다. 시험은 그 노드로 역할 · 단위 · 원점 · 바닥판 · 기둥 · 벽 높이가 결과에 반영됨을 본다(`useFloorplanImport.test.ts`, `room.dxf`). 평면도의 변환 선택(벽 높이 · 두께 · 원점 · 바닥판 · 기둥)은 지금처럼 닫아도 남는다. 오류 문구(`floorplan.error.*` · `floorplan.warn.tooLarge`)는 훅이 만든다
- 중단(`AbortSignal`): 지금 대화상자는 `signal` 을 넘기지 않았다(포트에는 `signal?` 이 있다). 올리는 중에는 닫기 · 취소가 잠겨 있어 사용자가 중단할 길은 없다. 그래서 `useModelImport` 는 올릴 때마다 `AbortController` 를 만들어 `signal` 을 넘기고, 훅을 쓰는 화면이 사라질 때(편집기를 떠났다)만 중단하며 그 뒤의 결과(`onImported` · 오류)를 버린다. 화면 안의 동작은 바뀌지 않는다. `docs/guides/host-port.md` 의 모델 가져오기 줄에 적었다. 진행률(`onProgress` → 백분율)은 그대로이고 시험으로 고정했다
- 미리보기 캔버스(three 를 동적으로 불러 GLB 장면을 한 장 그린다)는 그리기의 일이라 `ModelImportDialog` 에 남겼다
- 스토리: 다섯 조각의 스토리에서 `withHost` 를 뗐다. props 로 단계별 상태(받는 중 · 실패 · 다시 받기 실패 · 검사 중 · 거절 · 올리는 중 · 지우기 확인 · 읽은 도면 · 벽 없음 등)를 그린다. 평면도 스토리는 시험의 `room.dxf` 를 `?raw` 로 읽는다. 훅을 쓰는 조립 예는 `*.composed.stories.tsx` 다섯 개(제목 `editor/composed/…`)에 두었다(`withHost` 는 여기서만 쓴다. 평면도는 host 가 필요 없다)
- 예외 목록: 다섯 줄을 모두 지워 `BOUNDARY_EXCEPTIONS = []` 다. 층 규칙(ESLint · `src/boundary.test.ts`)이 이제 모든 L1 조각에 걸린다. `TwinSceneEditor`(L3)는 아직 host 훅을 직접 부르지만 L3 는 층 블록 밖이다(Phase 7 에서 L2 로 옮긴다)
- 시험: 조각 시험은 host 없이 props 로 그린다. 전에 host 로 넣던 데이터(카탈로그 · 썸네일 주소 · 화면 그림 · 검사 결과)는 같은 값을 props 로 넣었고, 흐름 시험(파일 고르기 → 검사 → 올리기, DXF 읽기 → 역할 바꾸기 → 가져오기, 올리기 거절 · 지운 그림의 씬 수)은 훅 시험(`renderHook` + `createFakeHost`, 평면도는 host 없음)으로 옮겨 같은 단언을 둔다. 조각 시험 +16(`AssetBrowser` 18 → 22 · `BindingPanel` 22 → 25 · `ScreenImageLibrary` 9 → 11 · `ModelImportDialog` 7 → 11 · `FloorplanImportDialog` 6 → 9), 훅 시험 4 파일 39(`useTwinAssetCatalog` 5 · `useScreenImageLibrary` 12 · `useModelImport` 11 · `useFloorplanImport` 11)
- 동결 diff(`git diff -M 0770526 -- src/TwinSceneEditor.test.tsx src/TwinViewer.test.tsx src/editor/TwinSceneEditor.test.tsx src/viewer/TwinViewer.test.tsx e2e-tests/`)는 Phase 2 와 같이 파일마다 경로 3 줄뿐이다. 편집기 화면 시험은 캔버스만 대역이고 바꾼 조각이 가짜 host 위에서 그대로 그려져 통과한다(바깥 파일 GLB · DXF, 모델 탭, 바인딩 저장 포함)
- 줄 수: `TwinSceneEditor` 1,170 → 1,230(훅 넷과 슬롯 조립. Phase 7 에서 조립으로 다시 쓴다)
- `./check-all.sh` 전체 통과(54 초). format 3 초 · lint 6 초 · build 5 초 · pack 8 초 · storybook 4 초 · test 16 초 · e2e 12 초(17 시험). 시험은 152 파일 · 2,632 시험(Phase 5 보다 4 파일 · 55 시험 늘었다). 콘솔 블록 · 미처리 오류 0

### Phase 7. 편집기 데이터 훅과 조립

- [x] `useTwinSceneEditing(editor, sceneId)`: 씬 단계 · 싣기(씬 id 가 바뀔 때 한 번, `useLayoutEffect` 로. 렌더 중에 바깥 스토어를 고치면 React 경고가 난다) · 저장 순서(검사 → 문서 → 썸네일(실패 무시) → 바인딩) · 충돌 · 다시 불러오기를 옮긴다. 시험(`renderHook` + 가짜 host): 저장 순서 · 충돌 뒤 덮어쓰기는 서버 버전으로 · 썸네일 묶음이 없으면 찍지 않는다 · 썸네일 실패가 저장을 막지 않는다
- [x] `useTwinLeaveGuard` · `useTwinEditorDirty`: 시험(바뀜이 없으면 곧바로 `go` · 있으면 `pending` · `confirm` 이 `go` 를 부른다 · `beforeunload`)
- [x] `useTwinModelLibrary` · `usePlacement` · `useWallDrawingTool` · `useFloorplanUnderlay` · `useEditorCamera` · `useSceneTreeFold` · `useEditorImports` 를 §4.4 대로 만든다. 각 훅에 `renderHook` 시험을 둔다. `useFloorplanUnderlay` 는 언마운트 때 URL 을 푼다(§2.5, "옮기며 바꾼 것" 에 적는다)
- [x] 새 L1 조각(§4.5 의 "새 …")을 `TwinSceneEditor` 의 JSX 에서 그대로 떼어 낸다. 클래스 · 문구 · aria 속성을 바꾸지 않는다(E2E 와 화면 시험이 찾는다). 조각마다 props 만으로 그리는 스토리와 짧은 시험(콜백이 없으면 단추가 없다 등)을 둔다
- [x] `src/editor/TwinSceneEditor.tsx` 를 L2 훅과 L1 조각의 조립으로 다시 쓴다. 목표 250줄 이하. props 는 그대로이고(D14) 선택 prop `editor?` · `sidebarWidth?` · `defaultSidebarWidth?` · `onSidebarWidthChange?` · `onSaved?` 만 더한다. 고정 처리기(`SceneTree` 의 memo 행에 가는 것)는 `editor.actions` 를 그대로 넘겨 렌더마다 새로 만들지 않는다
- [x] 동결 시험(Phase 1)과 E2E 6 ~ 11 · 13 번이 그대로 통과함을 확인한다
- [x] 예외 목록에 편집기 파일이 남지 않았음을 확인한다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 훅의 꼴(§4.4 의 일곱 줄을 고쳤다): `useTwinSceneEditing(editor, sceneId, {onSaved?})` 는 `{phase, scene, canAuthor, retry, save({overVersion?}), saving, saveError, showError(message), conflict, reloadAfterConflict, onCaptureReady}` 다. 계획의 `dismissSaveError` 대신 `showError` 를 두었다 — 저장 띠는 다음 저장이 비우고(지금과 같다), 모델 지우기 실패가 같은 띠를 쓰기 때문이다. `canvasRef` 는 Phase 9 에서 들어오므로 그때까지 `onCaptureReady` 다. 싣기는 렌더 중에 "실을 씬 id" 만 상태로 정하고 `useLayoutEffect([loadedSceneId, editor])` 가 세션에 싣는다(렌더 중에 바깥 스토어를 고치지 않는다). 저장 뒤에 같은 씬을 다시 받아도 다시 싣지 않는다(되돌리기 기록이 남는다)
- `onSaved?(result)` 의 `result` 는 `TwinSceneSaved`(`{sceneId, version, nodes, bindings}`)다. 문서 · 썸네일 · 바인딩이 모두 끝난 뒤 한 번 부른다. 충돌 뒤 덮어쓰기면 서버가 준 새 버전이다. 공개 진입점이 타입을 낸다
- `useTwinModelLibrary(editor, {onError?})`: 계획의 `error` 를 두지 않고 지우기 실패 문구를 `onError` 로 넘긴다. 편집기는 `editing.showError` 를 넘겨 지금처럼 저장 띠에 보인다. 모델 목록은 묶음이 없으면 `undefined`, 받는 중이면 빈 목록(모듈 상수)이다
- `useWallDrawingTool`: 조각의 prop 이름에 맞춰 `onHeightChange` · `onThicknessChange` · `onDrawingChange` 로 했고, Esc 처리기 `escape(): boolean`(그리는 중이었으면 끝내고 참)을 더했다. `useTwinEditorHotkeys` 의 `onEscape` 로 그대로 넘긴다
- `useFloorplanUnderlay()`: 숨은 입력의 ref 를 훅이 들지 않는다. React Compiler 규칙(`react-hooks/refs`)이 렌더 중에 ref 가 든 객체를 `ref=` 로 넘기는 것을 막아서다. 입력 ref 와 "깔기 · 걷기" 토글은 L3 가 든다(두 줄). 주소는 걷을 때 · 다른 그림으로 바꿀 때 · 언마운트할 때 푼다(§2.5, `docs/guides/origin.md` 의 "옮기며 바꾼 것" 에 적었다)
- `useEditorCamera(editor, {canAuthor, hotkeys?})`: 캔버스의 `onViewReady` 를 받는 처리기와 `fit(selection)` 을 돌려준다. 보기 단축키(`useTwinViewHotkeys`)를 훅 안에서 건다. 활성 카메라 id 는 그 노드가 사라지면 `null` 로 읽는다(되돌리면 다시 그 카메라다, 지금과 같다)
- `useSceneTreeFold` → `useSceneTree(editor)`: 펼침 · 서브탭에 더해 바인딩 요약(`bindingSummary`)과 행 처리기 셋(`toggleVisible` · `toggleLocked` · `removeNode`)을 둔다. 셋은 `SceneTree` 의 memo 행에 가므로 고정 함수다(시험으로 고정했다). 셋 다 세션의 고정 동작 위에 있어 렌더마다 새로 만들지 않는다
- `useEditorImports({importFile, canAuthor, modelsEnabled, onModelImported?, onFloorplanImported?})`: 계획의 `{open, file, setOpen}` 대신 `useModelImport` · `useFloorplanImport` 를 안에서 불러 대화상자 props 를 통째로 돌려준다(`{...imports.model}`). 씨앗 파일과 두 훅을 L3 에서 따로 이으면 열림 · 씨앗 · 닫을 때 비우기를 화면이 세 번 맞춰야 해서다. 같은 파일 객체를 다시 받으면 다시 열지 않는 규칙은 그대로다
- 계획에 없던 것: L2 `useBindingScreenImages(renderLibrary)`(`BindingPanel` 의 `screenImages` 를 만든다) · `src/canvas/useTwinModelUrls()`(캔버스의 주소 함수 둘. L3 가 `@/host` 를 부르지 않게 했고 Phase 8 의 뷰어도 쓴다) · L1 `SceneNodeDetails`(펼친 행의 `NodeDetails` + `NodeInspector` + `BindingPanel`. `renderDetails` 의 JSX 를 그대로 뗐다) · L1 `ToolButton`(두 툴바가 함께 쓴다)
- `ManagedScreenImageLibrary`(훅 + 창)는 `src/editor/ManagedScreenImageLibrary.tsx` 로 옮겼다. 훅을 부르므로 L1 이 아니고, 편집기 화면과 같은 자리(L3 곁의 도우미)에 둔다. 사이드바 폭(D9 의 저장 키 · 값 꼴 그대로)은 `src/editor/useEditorSidebarWidth.ts` 로 뗐다. `sidebarWidth` 도 `defaultSidebarWidth` 도 주지 않을 때만 `cvp.twin.sidebarWidth` 를 읽고 쓴다. 둘 다 L3 곁의 도우미라 층 블록 밖이다
- 툴바 둘은 각각 `TooltipProvider delayDuration={300}` 을 든다. 전에는 화면 하나가 둘을 감쌌다. 지연 시간은 같고, 한 툴바에서 다른 툴바로 옮길 때 툴팁을 곧바로 여는 "지연 건너뛰기" 만 툴바마다 따로다. Provider 는 DOM 을 그리지 않으므로 DOM 은 그대로다
- L1 조각은 모두 처리기를 인자 없이(또는 정한 인자로만) 부른다 — 누름 이벤트를 넘기지 않는다. `SelectionToolbar` 는 모든 처리기가 선택이고 없으면 그 단추가 없다
- 줄 수: `TwinSceneEditor` 1,230 → 374(가져오기 51 줄 · props 타입 43 줄 · 몸통 278 줄). 250 줄은 넘었다. 남은 것은 조각에 props 를 하나씩 잇는 줄(캔버스 23 · 에셋 목록 14 · 사이드바 14 · 세 툴바 35 등)이다. 훅의 반환을 펼쳐 넘기면(`{...wall}`) 줄은 줄지만 조각마다 어느 값이 어디로 가는지 숨고 이름이 맞지 않는 prop 이 섞여 들어가서 하지 않았다. `ScenePhaseFrame`(Phase 8)이 불러오는 중 · 실패 분기 약 25 줄을 줄인다. Phase 11 의 "250 줄 이하" 는 그때 다시 본다
- 동결 diff 는 파일마다 경로 3 줄뿐이다. 편집기 화면 시험 36 · 다중 편집기 시험 3 이 그대로 통과한다. E2E 17 개가 모두 통과한다(6 ~ 11 · 13 포함). `BOUNDARY_EXCEPTIONS = []`, `TwinSceneEditor` 는 `@/host` 를 가져오지 않는다
- 시험: 25 파일 87 시험을 더했다. 훅 12 파일 56(`useTwinSceneEditing` 13 · `useTwinLeaveGuard` 5 · `useTwinEditorDirty` 1 · `useTwinModelLibrary` 5 · `usePlacement` 3 · `useWallDrawingTool` 4 · `useFloorplanUnderlay` 6 · `useEditorCamera` 5 · `useSceneTree` 5 · `useEditorImports` 6 · `useBindingScreenImages` 2 · `useTwinModelUrls` 1), 조각 11 파일 25, L3 도우미 2 파일 6(`ManagedScreenImageLibrary` 2 · `useEditorSidebarWidth` 4). 조각 스토리 11 개(제목 `editor/components/…`, props 만으로 그린다)
- `./check-all.sh` 전체 통과(55 초). format 4 초 · lint 5 초 · build 6 초 · pack 8 초 · storybook 4 초 · test 17 초 · e2e 11 초(17 시험). 시험은 177 파일 · 2,719 시험(Phase 6 보다 25 파일 · 87 시험 늘었다). 콘솔 블록 · 미처리 오류 0

### Phase 8. 뷰어 데이터 훅과 조립

- [x] `useTwinViewerScene` · `useTwinValueControls` · `useTwinScenarioSet` · `useTwinRecordingSet` · `useTwinTimeline` 을 §4.4 대로 만든다. 각각 `renderHook` + 가짜 host 시험(값 쓰기와 되돌리기 · 각본 만들기/고치기/지우기 · 기록 시작 실패의 알림 · 기록 중인 것은 지우지 못함)
- [x] `useTwinSite`: 몰입 상태를 옮긴다. **VR 세션 요청은 메뉴 항목 처리기 안에서 동기로 부른다**(사용자 활성화 안에서만 성공한다). `enter('vr')` 가 `await` 앞에서 `requestImmersiveSession()` 을 부르는지 시험한다. `vrSettings` 는 controllable 이고 L3 가 `usePersistentState` 로 지금 키에 저장한다(D9). `lib/twin/vr-settings.ts` 의 `load` · `save` 는 L3 의 기본값에서만 부른다
- [x] 새 L1 조각(`ViewerHeaderActions` · `ViewerNoticeBar` · `ViewerSkeleton` · `EntryDeleteDialog` · `ValuesDrawer`)을 `TwinViewer` 의 JSX 에서 그대로 떼어 낸다. 스토리와 짧은 시험
- [x] `ScenePhaseFrame` 으로 편집기 · 뷰어의 불러오는 중 · 실패 · 없음 분기를 하나로 만든다(`data-testid="twin-editor-skeleton"` 등 시험이 찾는 표지는 그대로)
- [x] `src/viewer/TwinViewer.tsx` 를 조립으로 다시 쓴다. 목표 250줄 이하. props 는 그대로이고 선택 prop `vrSettings?` · `onVrSettingsChange?` 만 더한다
- [x] 동결 시험과 E2E 2 ~ 5 · 8 · 11 · 12 번이 그대로 통과함을 확인한다. 예외 목록에 뷰어 파일이 남지 않았음을 확인한다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 훅의 꼴(§4.4 의 뷰어 표를 고쳤다). Phase 6 · 7 처럼 반환값을 조각의 prop 이름에 맞추고, 조각 하나에 갈 값은 묶음으로 낸다(`values.panel` → `ValuesPanel`, `scenarios.dialog` → `ScenarioDialog`, `*.bar` → `ReplayBar`, `*.deletion` → `EntryDeleteDialog`, `recordings.notice` → `ViewerNoticeBar`, `site.menu` · `site.overlay` · `site.canvas` → `TwinEnterSiteMenu` · `TwinImmersiveOverlay` · `TwinCanvas` 의 몰입 props). 묶음에 다른 prop 이 섞이지 않으므로 펼쳐 넘겨도 어느 값이 어느 조각으로 가는지 이름에 남는다
- 계획과 다른 점: `useTwinValueControls` 는 `{live, panel}` 이다. `write` · `reset` · `problem` 은 `panel` 의 `onChange` · `onReset` · `error` 가 됐고, `dismiss`(쓰기 실패 걷기)는 지금 화면이 쓰지 않아 두지 않았다. `useTwinScenarioSet` 은 `valueKeys` 대신 `bindings` 를 받아 각본 키를 스스로 고르고, What-if 를 열 수 없는 이유(`blocked`)를 위해 `canAuthor` 를 받는다. 대화상자 열기는 `enter()`(각본이 없으면 새 각본) · `edit()` 둘이다. `useTwinRecordingSet` 은 `start` · `stop` 대신 지금 단추와 같은 `toggle()` 이다. 기록 · 각본 지우기 확인은 두 묶음이 같은 흐름이라 `useEntryDeletion(remove, onDeleted)` 으로 뺐다(실패하면 이유를 남기고 연 채로 둔다)
- 계획에 없던 훅: `useTwinReadings(nodes, bindings, {values, staleKeys?})`(읽기 · 상태 발광 · 움직임. `useTwinTimeline` 은 어느 값을 그리는지만 정한다) · `useTwinViewerCamera(nodes)`(활성 카메라 · 프리셋 · 맞춤) · `src/scene/useScenePhase(sceneId)`(`{phase, scene, retry, reload}`). `useScenePhase` 는 `useTwinViewerScene` 과 `useTwinSceneEditing` 이 함께 쓴다 — 편집기의 `useScene` · `resolveQueryPhase` · 다시 받기를 그리로 옮겨 같은 판정을 두 번 두지 않았다
- host 의 시각 형식(`useFormatDateTime`)은 `useTwinViewerScene` 이 `formatTime` · `toISOString` 으로 낸다. L3 는 `@/host` 를 부르지 않고, 값 패널 · 상태 덮개가 같은 형식을 받는다
- 카메라와 몰입의 순서: 현장에 들어가면 카메라 뷰를 놓아야 하고(카메라 → 몰입), 보기 단축키는 몰입 중에 꺼야 한다(몰입 → 카메라). 그래서 카메라 훅은 단축키 처리기(`hotkeys`)만 내고, L3 가 `useTwinSite({…, onEnter: () => camera.setActiveCameraId(null)})` 다음에 `useTwinViewHotkeys(site.immersive === null, camera.hotkeys)` 를 건다. `onEnter` 는 세션을 청하기 전에 동기로 부른다
- VR: `useTwinSite` 의 `enter('vr')` 는 `onEnter` 다음 곧바로 `requestImmersiveSession()` 을 부르고 그 뒤에만 기다린다. 훅 시험이 `act` 안에서 `enter('vr')` 바로 뒤에 `requestSession` 이 불렸음을 본다. 요청을 `Promise.resolve().then(…)` 뒤로 잠시 미루면 이 훅 시험은 실패하고 동결된 화면 시험은 통과함을 확인했다(화면 시험은 user-event 가 기다린 뒤에 보므로 동기성을 가르지 못한다)
- VR 설정(D9): `useTwinSite` 는 `vrSettings` · `defaultVrSettings` · `onVrSettingsChange` 를 `useControllableState` 로 받고 저장소를 만지지 않는다(훅 시험이 `Storage` 를 엿봐 확인한다). 저장은 L3 곁의 `src/viewer/useViewerVrSettings.ts`(편집기의 `useEditorSidebarWidth` 와 같은 자리)가 `loadTwinVrSettings` · `saveTwinVrSettings` 로 한다. `usePersistentState` 를 쓰지 않은 것은 지금 형식(기본값과 다른 키만 남기고 모두 기본값이면 키를 지운다)을 그대로 두기 위해서다. `TwinViewer` 는 선택 prop `vrSettings?` · `onVrSettingsChange?(settings)` 를 더했고(D14), `vrSettings` 를 주면 읽지도 쓰지도 않는다. 캔버스의 `onVrSettingsChange` 는 지금처럼 바뀐 조각(`patch`)을 주고, 바깥으로는 합친 설정 전체를 알린다. prop 의 타입 `TwinVrSettings` 를 루트 진입점에서 낸다(`docs/guides/api.md`)
- L1 조각 다섯(`ViewerHeaderActions` · `ViewerNoticeBar` · `ViewerSkeleton` · `EntryDeleteDialog` · `ValuesDrawer`)은 `TwinViewer` 의 JSX 를 그대로 뗐다. 클래스 · 문구 · aria 는 그대로다. 처리기는 누름 이벤트 없이 부른다(전에는 편집 단추가 `onOpenEditor` 에 이벤트를 넘겼다). `ValuesDrawer` 는 계획의 "덮개와 닫기 단추" 가 아니라 지금 화면의 오른쪽 `aside`(값 패널 슬롯 + 고른 노드의 읽기 칸)다. 값 패널에는 닫기 단추가 없었다
- 지우기 확인은 종류마다 하나씩(`kind="recording"` · `kind="scenario"`) 그린다. 전에는 하나를 두고 제목을 갈랐다. 닫혀 있으면 DOM 이 없으므로 화면은 같고, 지우는 중 표시는 그 종류의 지우기만 본다
- `ScenePhaseFrame`(`src/scene/`, L1): `{phase, skeleton, onRetry?, headerStart?, headerEnd?, className?}`. `phase === 'ready'` 로 그리면 "씬이 없다" 다. L3 는 `phase !== 'ready' || !scene` 이면 이 틀을 돌려준다. 계획의 `children`(씬이 있을 때의 화면)은 두지 않았다 — 자식 JSX 가 틀보다 먼저 만들어져 `scene` 이 없을 때의 분기를 L3 가 다시 해야 해서다. 골격은 슬롯이라 편집기는 `EditorSkeleton`(`twin-editor-skeleton`), 뷰어는 `ViewerSkeleton`(`twin-scene-skeleton`)을 넘긴다. 두 화면의 실패 패널 여백이 달랐다(편집기 `p-6`, 뷰어 `px-4 py-6`). 하나로 그리며 `p-6` 으로 맞췄고 `docs/guides/origin.md` 의 "옮기며 바꾼 것" 에 적었다. 이 밖의 클래스 · 문구 · 시험 표지는 그대로다
- 줄 수: `TwinViewer` 826 → 229(가져오기 32 줄 · props 타입 18 줄 · 설명 11 줄 · 몸통 168 줄). 250 줄 이하다. `TwinSceneEditor` 374 → 356(`ScenePhaseFrame` 으로 불러오는 중 · 실패 분기 약 25 줄이 줄었다. 남은 것은 Phase 7 에 적은 대로 조각에 props 를 하나씩 잇는 줄이다. Phase 11 에서 다시 본다)
- 경계: `TwinViewer` 는 `@/host` 를 가져오지 않는다. `BOUNDARY_EXCEPTIONS = []` 그대로이고, 새 L1 조각(뷰어 다섯 · `ScenePhaseFrame`)이 층 블록 안에서 lint · `boundary.test.ts` 를 통과한다
- 동결 diff 는 파일마다 경로 3 줄뿐이다. 뷰어 화면 시험 38 · 편집기 화면 시험 36 · 다중 편집기 시험 3 이 그대로 통과한다. E2E 17 개가 모두 통과한다(2 ~ 5 · 8 · 11 · 12 포함). 대역 경로(`@/canvas/TwinCanvas` · `react-i18next` · `@/i18n/useTwinI18n` · `@/lib/twin/recording-client`)의 모듈은 옮기지 않았다. 되감기 훅(`useTwinReplay`)이 여전히 `@/lib/twin/recording-client` 를 가져와 대역이 닿는다
- 시험: 16 파일 55 시험을 더했다. 훅 9 파일 36(`useScenePhase` 3 · `useTwinViewerScene` 2 · `useTwinValueControls` 4 · `useTwinScenarioSet` 6 · `useTwinRecordingSet` 5 · `useTwinTimeline` 4 · `useTwinReadings` 3 · `useTwinViewerCamera` 2 · `useTwinSite` 7), L3 도우미 1 파일 2(`useViewerVrSettings`), 조각 6 파일 17(`ViewerHeaderActions` 4 · `ViewerNoticeBar` 3 · `ViewerSkeleton` 1 · `EntryDeleteDialog` 3 · `ValuesDrawer` 3 · `ScenePhaseFrame` 3). 조각 스토리 6 개(제목 `viewer/components/…` · `scene/ScenePhaseFrame`, props 만으로 그린다)
- `./check-all.sh` 전체 통과(56 초). format 3 초 · lint 7 초 · build 5 초 · pack 8 초 · storybook 4 초 · test 19 초 · e2e 10 초(17 시험). 시험은 193 파일 · 2,774 시험(Phase 7 보다 16 파일 · 55 시험 늘었다). 콘솔 블록 · 미처리 오류 0

### Phase 9. `TwinCanvas` 핸들

- [x] `TwinCanvasHandle`(§4.7)을 정의하고 `ref` prop 으로 받는다(`useImperativeHandle`). `onViewReady` · `onCaptureReady` · `onImmersiveReady` 를 지운다. 엔진 내부(effect · three 객체)는 바꾸지 않는다(사용자 결정)
- [x] `useTwinSceneEditing` 의 캡처 · `useEditorCamera` 의 보기 · `useTwinSite` 의 몰입을 `canvasRef.current?.…` 로 바꾼다
- [x] 두 화면 시험의 캔버스 대역을 `ref` 로 핸들을 주는 대역으로 바꾼다. 동결 단언은 그대로다(대역 구현만 바뀐다)
- [x] `TwinCanvas.stories.tsx` · `docs/guides/api.md` 의 "캔버스만 쓰기" 표를 고친다
- [x] E2E 12 번(보기 프리셋 · 1인칭)과 13 번(내보내기 · 썸네일 경로)이 통과함을 확인한다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 핸들의 꼴: `TwinCanvasHandle {readonly view: TwinViewApi | null; capture(): string | null; readonly immersive: TwinImmersiveApi | null}`(`src/canvas/TwinCanvas.tsx`, 루트 진입점에서 낸다). `TwinCanvasProps` 에 `ref?: Ref<TwinCanvasHandle>` 를 두고 React 19 의 `ref` prop 으로 받는다(`forwardRef` 없음). getter 대신 값 칸으로 했다. 세 통로를 `useMemo` · `useCallback`(의존성은 지운 effect 와 같다: 시점은 `[ready, sceneBounds, startTween, readPose]`, 몰입 · 캡처는 `[ready]`)으로 만들고 `useImperativeHandle(ref, …, [viewApi, capture, immersiveApi])` 가 바뀔 때마다 새 핸들을 단다. 부르는 쪽이 핸들을 들어 두지 않고 부를 때마다 `ref.current` 에서 읽으므로 getter 가 없어도 늘 지금 통로다. 통로의 몸통(프리셋 · 맞춤 · 지금 시점 · 짐벌을 떼고 한 프레임 그려 찍기 · 리그의 포인터 락 · 나가기)은 그대로 옮겼고 엔진의 effect · three 객체는 건드리지 않았다
- 수명: 전에는 렌더러가 서기 전과 해제 때 콜백에 `null` 을 넘겼다. 이제 렌더러가 서기 전에는 핸들이 있되 `view` · `immersive` 가 `null` 이고 `capture()` 가 `null` 이다. 캔버스가 사라지면 React 가 `ref` 를 `null` 로 비운다. 새 시험 `src/canvas/TwinCanvas.test.tsx`(`ThreeCanvas` 를 비워 렌더러가 서지 않게 한다)가 둘을 본다. 통로가 효과(passive) 대신 레이아웃 단계에 달리지만, 부르는 쪽은 모두 사용자 처리기에서 읽으므로 차이가 없다
- §4.7 의 `immersive` 주석 "몰입 중일 때만" 은 지금 동작이 아니다. 전의 `onImmersiveReady` 는 렌더러가 서면 곧바로 통로를 주었고, `useTwinSite.leave()` 는 리그 통로가 있으면 리그에 맡기고(리그가 `onImmersiveExit` 로 돌아온다) 없으면 곧바로 비운다. 몰입 중일 때만 주면 이 분기의 뜻이 바뀌므로 렌더러가 서 있으면 주는 지금 동작을 지켰고 §4.7 을 고쳤다
- ref 를 쥐는 쪽: 화면(L3)이 `useRef<TwinCanvasHandle | null>(null)` 하나를 만들어 `<TwinCanvas ref={canvasRef}>` 와 훅에 함께 넘긴다. 편집기는 `useTwinSceneEditing(editor, sceneId, {canvasRef, onSaved})` · `useEditorCamera(editor, {canvasRef, canAuthor, hotkeys})`, 뷰어는 `useTwinViewerCamera(nodes, canvasRef)` · `useTwinSite({…, canvasRef})` 다. 훅이 ref 를 만들어 반환값에 넣는 안은 버렸다 — 캔버스에 `ref` 는 하나만 달 수 있어 훅 둘이 각자 만들면 하나가 남고, 훅의 반환 객체에 든 ref 를 `ref=` 로 넘기는 것은 React Compiler 규칙(`react-hooks/refs`)이 막는다(Phase 7 의 평면도 입력과 같은 까닭). 저장의 `canvasRef` 는 선택이다(없거나 캔버스가 서기 전이면 썸네일 없이 저장한다). 보기 · 몰입의 것은 필수다
- 훅은 `TwinCanvasHandle` 을 가져오지 않고 쓰는 칸만 구조 타입으로 받는다(Phase 6 의 규약): `SceneEditingCanvasHandle {capture()}` · `EditorCameraCanvasHandle {view}` · `ViewerCameraCanvasHandle {view}` · `TwinSiteCanvasHandle {immersive}`. `RefObject<TwinCanvasHandle | null>` 이 그대로 맞는다. 반환값에서 `onCaptureReady` · `onViewReady` · `canvas.onImmersiveReady` 를 지웠다(§4.4 의 네 줄을 고쳤다)
- 동결 diff(`git diff -M 0770526 -- src/TwinSceneEditor.test.tsx src/TwinViewer.test.tsx src/editor/TwinSceneEditor.test.tsx src/viewer/TwinViewer.test.tsx e2e-tests/`): 뷰어 시험과 `e2e-tests/` 는 Phase 2 와 같이 경로 3 줄뿐이다. 뷰어 시험은 `onViewReady` · `onImmersiveReady` 를 부른 적이 없어(대역이 통로를 주지 않았다) 대역을 바꾸지 않았다. `ref` 를 쓰지 않는 대역에서는 `ref.current` 가 `null` 로 남아 전과 같이 "리그가 없으면 곧바로 비운다" 로 간다. 편집기 시험에서 경로 3 줄 밖에 바뀐 줄은 아래가 전부이고, `expect(…)` 줄은 하나도 바뀌지 않았다
  - 대역 구현: 머리 주석 2 줄(`handle` 설명) · `HandleProbe` 타입 · `vi.hoisted` 의 `canvas` 에 `handle` 칸 · `vi.mock` 의 몸통(`await import('react')` 의 `useImperativeHandle` 로 `props.ref` 에 `canvas.handle` 을 단다. 훅을 부르므로 이름 있는 함수 `TwinCanvasDouble` 이다) · 준비 함수 `renderEditor` 의 `canvas.handle` 초기화 1 줄(렌더러가 서기 전과 같은 `{view: null, capture: () => null, immersive: null}`)
  - 지운 prop 을 부르던 동작 줄 3(단언 줄이 아니다. 시험 몸통에서 캔버스가 통로를 준 것을 흉내 내던 줄이다): "저장할 때 캔버스를 찍어 host 의 썸네일로 올린다" 의 `act(() => canvas.props?.onCaptureReady?.(() => 'data:…'))` → `canvas.handle.capture = () => 'data:…';`, "썸네일 묶음이 없어도 저장한다(찍지 않는다)" 의 `act(() => canvas.props?.onCaptureReady?.(capture))` → `canvas.handle.capture = capture;`, "카메라를 고른 채 시점에 맞추면 …" 의 `act(() => canvas.props?.onViewReady?.(api))` → `canvas.handle.view = api;`. prop 이 없어져 타입 검사가 실패하고 부를 대상도 없어서 바꿨다. 핸들은 부를 때 읽히므로 `act` 가 필요 없다. 화면이 `ref` 를 캔버스에 달지 않으면 이 세 시험 중 첫째와 셋째가 실패함을 확인했다(둘째는 찍지 않음을 보므로 그대로 통과한다)(`ref={canvasRef}` 를 잠시 지웠다)
- `src/editor/TwinSceneEditor.multi.test.tsx` 의 대역은 캔버스 통로를 쓰지 않아 바꾸지 않았다(props 를 펼치지 않으므로 `ref` 도 달리지 않는다)
- 훅 시험은 콜백을 부르던 줄을 ref 객체(`{current: …}`)로 바꾸고, 캔버스가 서기 전 · 핸들이 바뀐 뒤를 더했다: `useEditorCamera` +2(서기 전이면 프리셋 · 맞춤 · 시점에 맞추기가 아무 일도 하지 않는다 · 부를 때마다 지금 핸들을 읽는다) · `useTwinViewerCamera` +1 · `useTwinSceneEditing` +1(서기 전이거나 잇지 않았으면 썸네일 없이 저장) · `useTwinSite` +1(리그가 서기 전이면 다시 잡기는 아무 일도 없고 나가기는 곧바로 비운다)
- 스토리 `canvas/TwinCanvas` 는 `useRef<TwinCanvasHandle | null>` 하나로 보기 메뉴 · 1인칭 덮개를 잇는다. `docs/guides/api.md` 의 "캔버스만 쓰기" 표에서 세 콜백을 지우고 "핸들" 줄 · 예 · 핸들 표를 더했다
- 줄 수: `TwinSceneEditor` 356 → 357 · `TwinViewer` 229 → 232(ref 한 줄과 주석). `TwinCanvas` 1,757 → 1,758. `BOUNDARY_EXCEPTIONS = []` 그대로다
- E2E 17 개가 모두 통과한다. 12 번(보기 프리셋 · 1인칭)은 뷰어의 `view` · `immersive` 를, 13 번(내보내기 · 저장)은 편집기의 `capture()` 를 실제 WebGL 캔버스의 핸들로 지난다
- `./check-all.sh` 전체 통과(56 초). format 4 초 · lint 5 초 · build 6 초 · pack 8 초 · storybook 4 초 · test 18 초 · e2e 10 초(17 시험). 시험은 194 파일 · 2,780 시험(Phase 8 보다 1 파일 · 6 시험 늘었다: `TwinCanvas` 1 · 훅 +5). 콘솔 블록 · 미처리 오류 0

### Phase 10. 진입점과 공개 API

- [x] `package.json` 의 `exports` 에 `./editor` · `./viewer` 를 더한다. `scripts/package-info.mjs` 가 `src/editor.ts` · `src/viewer.ts` 를 진입점으로 읽는지, `./run pack:check` 의 진입점 점검(attw · publint · 소비자 import)이 새 둘을 포함하는지 확인한다
- [x] `src/editor.ts`: `TwinSceneEditor` · 세션(`createTwinEditor` · `useTwinEditor` · `useTwinEditorState` · 타입) · §4.4 편집기 훅 · §4.5 편집기 조각 · `TWIN_SNAP_STEPS`
- [x] `src/viewer.ts`: `TwinViewer` · §4.4 뷰어 훅 · §4.5 뷰어 조각
- [x] `src/index.ts`: `core` · `editor` · `viewer` 를 다시 내고 캔버스(`TwinCanvas` · `TwinCanvasHandle` · `TwinViewMenu`) · host 포트 · 파일 검사 · `twinI18n` · `useControllableState` 를 낸다. 지운 것: `useTwinEditorStore`
- [x] 조립 시험 `src/editor/composition.test.tsx`: `@/editor` 진입점만 가져와 `useTwinEditor` + `SceneTree` + `NodeInspector` + `TwinCanvas`(대역)로 host 없이 작은 편집기를 짜고, 놓기 · 고르기 · 되돌리기가 되는지 본다. `src/viewer/composition.test.tsx`: `@/viewer` 만으로 가짜 host 위에 값 패널과 상태 덮개를 짠다
- [x] Storybook 에 "직접 조립" 스토리 둘(편집기 · 뷰어)을 둔다
- [x] `src/core.ts` 의 `VERSION` 을 `package.json` 과 같은 `0.3.0` 으로 하고, 둘이 같음을 시험한다(§2.5). `package.json` 의 `version` 을 `0.3.0` 으로 올린다
- [x] 문서: `docs/guides/api.md` 를 층(§4.2) · 진입점 · controlled 규약(D5 ~ D8) · 세션 API · 훅 표 · 조각 표 · 조립 예로 다시 쓴다. `docs/guides/host-port.md` 에 "포트 항목을 부르는 L2 훅" 표를 더한다. `docs/guides/origin.md` 의 "옮기며 바꾼 것" 에 이 플랜의 변경을 적는다. `README.md` · `README.ko.md` 의 구조와 진입점, `CLAUDE.md` 의 "경계" 절을 고친다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- 진입점: `package.json` 의 `exports` 에 `./editor` · `./viewer` 를 더했다. `scripts/package-info.mjs` · `pack:check` ·
  `src/boundary.test.ts` 의 `PUBLIC_SPECIFIERS` 는 `exports` 를 읽으므로 고치지 않았다. `pack:check` 의 attw 표에
  네 진입점이 모두 나오고(node16 ESM · bundler 녹색), 소비자 스모크가 넷을 모두 가져와 빌드한다(덩어리 50 개).
  ESLint 의 진입점 파일 목록(`ENTRY_FILES`)에는 Phase 3 부터 `src/editor.ts` · `src/viewer.ts` 가 있었다
- 공개 면(값 · 타입 수): `@cvprun/twin/editor` 43 · 61(L3 1 · 세션 3 · `TWIN_SNAP_STEPS` · L2 훅 17 · L1 조각 21),
  `@cvprun/twin/viewer` 26 · 44(L3 1 · `TWIN_VR_DEFAULTS` · L2 훅 13 · L1 조각 11), 루트가 더하는 것 16 · 40(캔버스 `TwinCanvas` ·
  `TwinViewMenu` · `useTwinModelUrls` · `useTwinScreenMedia` · `useTwinViewHotkeys`, 틀 `SceneHeader` · `ScenePhaseFrame` ·
  `useScenePhase`, host `TwinHostProvider` · `useHostFeatures` · `useFormatDateTime`, 파일 검사 셋, `useControllableState`,
  `twinI18n`). 루트의 값은 `core` 111 을 더해 196 이다. 훅과 조각마다 props · 옵션 · 반환 타입을 함께 낸다
- 고른 경계: 캔버스 · 공용 틀(`ScenePhaseFrame` · `SceneHeader` · `useScenePhase`) · host 포트는 편집기와 뷰어가 함께
  쓰므로 루트에만 둔다(D10). 두 진입점이 같은 것을 함께 내면 어느 쪽 것인지가 흐려진다. 그래서 `editor` · `viewer` ·
  `core` 는 이름이 하나도 겹치지 않고, `src/index.test.ts` 가 그것과 "루트가 셋의 값을 같은 값으로 다시 낸다" ·
  "`useTwinEditorStore` 가 없다" 를 본다. `TwinVrSettings` 는 뷰어 prop 의 타입이라 `viewer` 로, `TransformMode` 는 순수
  타입이라 `core` 로 옮겼다
- 내지 않은 것: L3 곁의 도우미(`ManagedScreenImageLibrary` · `useEditorSidebarWidth` · `useViewerVrSettings`), 바인딩
  칸의 안쪽 조각(`BindingTargets` 의 `NumberField` · `ValueTargetEditor` · `ScreenImagePicker`), `useWallDrawing`
  (`useWallDrawingTool` 이 감싼다), `createTwinEditorStore`(`createTwinEditor` 가 감싼다), `playbackProps`, 훅이 쓰는 칸만
  적은 캔버스 핸들의 구조 타입(`EditorCameraCanvasHandle` 등, `RefObject<TwinCanvasHandle | null>` 이 맞는다), host
  포트의 낮은 훅(`useScene` 등)과 시험 도구. host 훅 중 `useHostFeatures` · `useFormatDateTime` 만 낸다 — 직접 짠
  화면이 묶음에 따라 조각에 값을 넘기거나(D7) 시각 형식을 넘기는(D8) 데 쓴다. `useResizableSidebar` 는
  `EditorSidebar` 를 끌 수 있게 하는 데 필요해 `editor` 에서 낸다
- 이름을 바꿨다: `ValueEntry` → `TwinValueBindingEntry`(값 API 한 줄 `TwinValueEntry` 와 갈린다). `export *` 로 겹치거나
  조각 이름과 겹치는 훅의 값 타입도 바꿨다: `useModelImport` 의 `TwinModelImport` → `TwinModelImportState`(파일 검사의
  `TwinModelImport` 와 겹쳤다), 짝을 맞춰 `TwinFloorplanImport` → `TwinFloorplanImportState`, `useSceneTree` 의
  `SceneTree` → `SceneTreeState`(조각 `SceneTree` 와 겹쳤다), `useTwinTimeline` 의 `TwinTimeline` → `TwinTimelineState`
  (`core` 의 녹화 타임라인과 겹쳐 TS2308 이 났다). 평면도 훅의 옵션은 `useModelImport` 와 맞춰 `FloorplanImportOptions`,
  변환 선택(전의 `FloorplanImportOptions`)은 `FloorplanConversionOptions` 다
- 설명 주석: 내보내는 훅 · 조각에 모두 설명이 있음을 확인했다. 빠졌던 셋을 더했다(`useTwinEditorHotkeys` 는 설명이
  옵션 타입 위에 있어 함수로 옮겼다 · `useHostFeatures` · `useFormatDateTime`). `TWIN_VR_DEFAULTS` 에도 더했다
- 조립 시험: `src/editor/composition.test.tsx`(3 시험)는 `@/editor` 와 대역 자리 `@/canvas/TwinCanvas` 만 가져와
  `useTwinEditor` · `useTwinEditorState` · `usePlacement` · `useSceneTree` · `AssetBrowser` · `TransformToolbar` · `SceneTree` ·
  `NodeInspector` · `TwinCanvas` 로 host 없는 편집기를 짠다. 놓기 · 캔버스에서 고르기(그 행의 속성 칸이 열린다) ·
  되돌리기 · 다시 하기 · 속성 칸의 삭제 · 변형 모드 · 스냅을 본다. 놓은 노드도 목록에 같은 이름의 행이 생겨 카탈로그를
  `section` 으로 감싸 그 안에서 찾는다. `src/viewer/composition.test.tsx`(4 시험)는 `@/viewer` 와 시험용 host
  (`@/host/testing`)만 가져와 `useTwinViewerScene` · `useTwinValueControls` · `useTwinReadings` · `TwinStatusOverlay` ·
  `ValuesPanel` · `ViewerSkeleton` 을 짠다. 받는 중의 골격 · 바인딩마다 값 줄 · 규칙을 넘은 읽기가 덮개에 펼쳐지고
  바깥 값이 바뀌면 걷힌다 · 값 쓰기 · 쓸 수 없는 씬은 보기만을 본다. 빠진 공개 이름은 없었다
- 스토리: `editor/Composition`(`src/editor/Composition.stories.tsx`, 실제 캔버스 · 내장 카탈로그 · `SceneNodeDetails` 의
  데이터 연결까지)과 `viewer/Composition`(`src/viewer/Composition.stories.tsx`, 견본 라인 host 위의 캔버스 · 상태 덮개 ·
  값 패널 · `ScenePhaseFrame`). 둘 다 진입점 모듈(`@/core` · `@/editor` · `@/viewer` · `@/index`)과 스토리의 host 만
  가져온다
- 버전: `package.json` · `package-lock.json` · `VERSION` 을 `0.3.0` 으로 했고 `src/core.test.ts` 가 `package.json` 을
  읽어 같음을 본다. 태그 · 게시 · push 는 하지 않았다(D17)
- 문서: `docs/guides/api.md` 를 층 · 진입점 · controlled 규약 · 편집 세션 · 훅 표 · 조각 표 · 공용 · 직접 조립 예 순서로
  다시 쓰고 뒤에 화면 props · 파일 검사 · 표시 계산 · 캔버스 · host 가 갖출 것을 두었다(조립 예 둘은 진입점 모듈로 바꿔
  타입 검사를 통과함을 확인했다). `docs/guides/host-port.md` 에 "포트 항목을 부르는 L2 훅" 표, `docs/guides/origin.md`
  의 "옮기며 바꾼 것" 에 이 플랜의 변경 여덟 줄(층 · 세션 · 저장할 때 남길 바인딩 · controlled 와 저장소 · core 로 옮긴
  계산 · 캔버스 핸들 · 모델 올리기 중단 · 툴바 툴팁), `docs/guides/demo-app.md` 의 "경계" 에 라이브러리 안의 층 표를
  더했다. `README.md` · `README.ko.md` 에 진입점 표 · 짧은 조립 예 · `src/` 구조, `CLAUDE.md` 의 "두 결과물" · "경계" 에
  진입점 넷과 층 규칙을 적었다
- 동결 diff(`git diff -M 0770526 -- src/TwinSceneEditor.test.tsx src/TwinViewer.test.tsx src/editor/TwinSceneEditor.test.tsx src/viewer/TwinViewer.test.tsx e2e-tests/`)는 Phase 9 가 남긴 그대로다. 이 Phase 에서 두 화면 시험과
  `e2e-tests/` 는 바뀌지 않았다. `BOUNDARY_EXCEPTIONS = []` 그대로다
- 시험은 198 파일 · 2,792 시험(Phase 9 보다 4 파일 · 12 시험 늘었다: `index` 4 · `core` 1 · 편집기 조립 3 · 뷰어 조립 4).
  콘솔 블록 · 미처리 오류 0. `./check-all.sh` 전체 통과(1 분 12 초). format 4 초 · lint 6 초 · build 6 초 · pack 9 초 ·
  storybook 4 초 · test 25 초 · e2e 18 초(17 시험)

### Phase 11. 전체 검증

- [x] `./check-all.sh` 의 모든 단계(format · lint · build · pack · storybook · test · e2e)가 통과한다
- [x] 시험 출력의 콘솔 블록(`stderr |` · `stdout |`)과 미처리 오류가 0 이다(`env -u AI_AGENT -u CLAUDECODE NO_COLOR=1 ./test run`). 경고가 있으면 원인을 고친다(끄거나 가리지 않는다)
- [x] 시험 수가 기준선(139 파일 · 2,472 시험) 이상이다. E2E 17 개가 모두 통과한다
- [x] `BOUNDARY_EXCEPTIONS` 가 비어 있다
- [x] 동결 diff(Phase 1-4 의 커밋 기준)에 import · `vi.mock` 경로 줄과 Phase 9 의 대역 구현 줄만 있다. 단언 줄의 변경이 있으면 각각 "구현 중 드러난 것" 에 이유가 있다
- [ ] `src/editor/TwinSceneEditor.tsx` · `src/viewer/TwinViewer.tsx` 가 각각 250줄 이하다
- [x] `src/components/` · `src/hooks/` · `src/store/` 가 없다
- [ ] 브라우저 확인(`./dev`, 사람이 본다): 견본 씬 열기 · 장비 끌어 옮기기와 되돌리기 · 벽 그리기 · 평면도 이미지 · DXF · GLB 끌어다 놓기 · 바인딩 연결 뒤 뷰어에서 슬라이더 · What-if · 녹화와 되감기 · 1인칭 · 사이드바 폭이 새로 고침 뒤에도 남음. 콘솔 오류 0
- [ ] 사용자 실행: WebXR 기기에서 VR 들어가기 · 나오기(헤드리스로 볼 수 없다)
- [x] 이 파일의 상태 줄을 "구현 완료" 로 바꾼다
- [x] `./run format` → `./check-all.sh` → 체크리스트 갱신 → `/git-commit`

구현 중 드러난 것:

- `./check-all.sh`(`737fd5b`): format 4 초 · lint 6 초 · build 6 초 · pack 9 초 · storybook 4 초 · test 21 초 · e2e 13 초(17 시험), 모두 통과(1 분 3 초). 시험은 198 파일 · 2,792 시험(기준선 139 · 2,472 에서 +59 파일 · +320 시험)이고 콘솔 블록 · 미처리 오류는 0 이다
- 동결 diff(`git diff -M 0770526`): `TwinViewer.test.tsx` 는 경로 3 줄만, `TwinSceneEditor.test.tsx` 는 경로 3 줄과 Phase 9 의 대역 구현 줄 · 동작 3 줄(없앤 콜백 호출을 핸들 대입으로)이다. `expect(` 줄의 변경은 0 이다. `e2e-tests/` 는 바뀌지 않았다
- **줄 수 목표 미달(체크하지 않음)**: `TwinViewer.tsx` 는 232 줄로 목표 안이지만 `TwinSceneEditor.tsx` 는 357 줄이다(가져오기 51 · props 형식 43 · 본문 약 260). 조각마다 prop 을 한 줄씩 잇는 조립이라 더 줄이면 어느 값이 어느 prop 으로 가는지 가려진다(Phase 7 의 이유). 목표를 바꿀지 더 나눌지는 사용자가 정한다
- 브라우저 확인(체크하지 않음, 사람이 볼 항목이 남았다): E2E 17 개가 견본 씬 · 장비 놓기와 되돌리기 · 인스펙터 · 바인딩과 뷰어 · DXF · GLB · 화면 그림 · 보기 프리셋과 1인칭 · What-if · 녹화와 되감기 · 내보내기를 실제 브라우저(헤드리스 Chromium, 콘솔 오류 0)에서 본다. E2E 가 보지 않는 셋은 임시 Playwright 시나리오(저장소에 넣지 않음)로 `dist/` 에서 확인했다: 사이드바 폭이 새로 고침 뒤에도 남음(통과) · 벽 그리기와 `Escape` · 평면도 이미지와 평면도 폭 칸(통과) · 올린 모델 이름 바꾸기 뒤 페이지를 누를 수 있음(**실패**)
- **올린 모델 이름 바꾸기 뒤 `body` 에 `pointer-events: none` 이 남는다(플랜이 끝난 뒤 고쳤다, 2026-12-14).** Phase 1 이 jsdom 에서 본 것이 실제 Chromium 에서도 3 초 넘게 남는다. 기준선 `c371bdc` 로 빌드한 데모에서도 같은 시나리오가 실패하므로 이 플랜의 회귀가 아니고 원래 있던 결함이다
  - 원인은 설치 트리다. 잠금 파일이 Radix 의 두 릴리스 묶음에 걸쳐 있어 `@radix-ui/react-dismissable-layer` 가 세 벌(`react-dialog` 아래 1.2.3 · `react-menu` 아래 1.2.3 · 최상위 1.2.1) 설치되었고, 메뉴와 대화상자가 열린 층을 따로 세었다(Radix 패키지 19개가 두 벌 이상이었다)
  - `body.style.pointerEvents` 의 변화를 브라우저에서 기록하면 `'' → none`(메뉴 열림) → `none → none`(대화상자가 `none` 을 원래 값으로 기억) → `none → ''`(메뉴 닫힘) → `'' → none`(대화상자가 닫히며 되돌림) 순서다. 이름 변경의 저장 · 취소와 삭제의 확인 · 취소가 모두 같다
  - 같은 원인으로 대화상자 안 선택 목록의 `Escape` 가 대화상자까지 닫았다(GLB 가져오기의 "단위 배율")
  - `@radix-ui/*` 를 한 묶음으로 올려 내부 패키지를 한 벌로 맞췄다. `package.json` 의 범위와 제품 코드는 그대로이고 잠금 파일만 바뀐다. 한 벌이면 기록은 `'' → none` → `none → ''` 둘뿐이다
  - 회귀 시험: `src/dependencies.test.ts`(잠금 파일에서 패키지마다 한 벌) · `ModelLibrary.test.tsx`(네 흐름 뒤의 `body`) · E2E 16(메뉴에서 연 대화상자 뒤의 클릭) · 17(선택 목록의 `Escape`). 고치기 전 설치 트리에서 모두 실패함을 확인했다. Phase 1 이 편집기 시험에 둔 포인터 검사 우회는 걷어냈다([게시](../guides/publishing.md) 의 "의존성")
