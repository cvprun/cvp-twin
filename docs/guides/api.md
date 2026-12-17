# 공개 API

뷰어와 씬 편집기는 다 짠 화면으로 그대로 쓸 수도 있고, 같은 데이터 훅과 화면 조각으로 자기 화면을 짤 수도 있다.
문서 형식은 [씬 문서 형식](document-format.md), 데이터를 주는 쪽은 [host 포트](host-port.md)를 본다.

## 층

| 층             | 하는 일                                                                                                                                                                                                     | 예                                                                                            |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| L3 다 짠 화면  | L2 훅과 L1 조각을 조립한 화면. host 를 직접 부르지 않는다                                                                                                                                                   | `TwinSceneEditor` · `TwinViewer`                                                              |
| 화면 훅 · 본문 | L3 의 조립을 둘로 가른 것. 화면 훅이 L2 훅을 잇고 조각마다 넘길 값을 계산하며, 본문(L1)이 그 값으로 제목 줄 아래를 그린다. 제목 줄과 씬을 받기 전의 틀만 자기 것으로 그리는 화면이 쓴다(아래 "틀만 바꾸기") | `useTwinViewerScreen` · `TwinViewerBody` · `useTwinSceneEditorScreen` · `TwinSceneEditorBody` |
| L2 데이터 훅   | host 포트와 편집 세션을 잇고, 조각에 넘길 값과 처리기를 돌려준다. 그리지 않는다                                                                                                                             | `useTwinSceneEditing` · `useTwinAssetCatalog` · `useTwinValueControls`                        |
| L1 화면 조각   | props 를 받아 그리고 콜백으로 알린다. host · 세션 · 저장소(`localStorage`)를 모른다                                                                                                                         | `SceneTree` · `NodeInspector` · `ValuesPanel` · `TwinCanvas`                                  |
| 편집 세션      | 편집기의 상태(노드 · 선택 · 되돌리기 기록 · 데이터 연결). React · host 없이 동작하고, L2 훅 · L3 가 인자로 받는다                                                                                           | `createTwinEditor` · `useTwinEditor`                                                          |
| host 포트      | 데이터를 읽고 쓰는 쪽. 소비자가 구현해 `TwinHostProvider` 로 준다. L2 훅만 부른다                                                                                                                           | `TwinHost`([host 포트](host-port.md), 포트 항목을 부르는 훅은 그 문서의 표에 있다)            |

L1 조각은 host 없이 그려지므로 시험 · 스토리 · 다른 데이터 계층(자기 서버의 훅)과 바로 잇는다. L2 훅은
`TwinHostProvider` 안에서 부른다. 세션만 쓰는 훅(`usePlacement` · `useSceneTree` · `useWallDrawingTool` 등)과
`useFloorplanImport` · `useFloorplanUnderlay` 는 host 를 부르지 않는다.

## 진입점

| 진입점                 | 내보내는 것                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@cvprun/twin/core`    | 씬 문서(`TwinDocument` · 파싱 · 직렬화 · 새 씬의 첫 노드 `defaultTwinNodes`) · 도메인 타입 · zod 스키마(문서 · 바인딩 · 채널 값 · 시나리오 · host 포트가 주고받는 행. 행의 열은 [host 포트](host-port.md)의 "행의 꼴") · 바인딩 규칙 평가 · 값 · 표시 계산 · 편집 판정 · 시뮬레이션 · 녹화 형식 · 파라메트릭 빌더 · 내장 카탈로그(`builtinTwinAssets`, 빌더를 실행하지 않는 정적 자료)와 내장 에셋의 모습 표지(`builtinAssetLook(slug)`. 구워 둔 썸네일이 낡았는지 가린다. [host 포트](host-port.md)의 "구워 둔 그림이 낡았는가") · 올리기 한도의 기본값(`TWIN_DEFAULT_LIMITS` · `resolveTwinLimits` · `byteLimitText`) · `VERSION`. React · three · DOM 을 쓰지 않아 Worker · CLI · Node 에서도 가져온다 |
| `@cvprun/twin/editor`  | `TwinSceneEditor` · 화면 훅과 본문(`useTwinSceneEditorScreen` · `TwinSceneEditorBody`) · 편집 세션 · 편집기의 L2 훅(아래 표) · L1 조각(아래 표)과 그 props · 값 타입 · `TWIN_SNAP_STEPS`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `@cvprun/twin/viewer`  | `TwinViewer` · 화면 훅과 본문(`useTwinViewerScreen` · `TwinViewerBody`) · 뷰어의 L2 훅 · L1 조각과 그 props · 값 타입 · `TwinVrSettings` · `TWIN_VR_DEFAULTS`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `@cvprun/twin`         | 위 셋을 모두 다시 내고, 둘이 함께 쓰는 것을 더한다: 캔버스(`TwinCanvas` · `TwinCanvasHandle` · `TwinCanvasComponent` · `TwinViewMenu` · 캔버스 훅) · 틀(`SceneHeader` · `ScenePhaseFrame` · `useScenePhase`) · host 포트(`TwinHost` 와 그 타입. 올리기 한도는 `TwinHostLimits`) · 파일 검사 · 카탈로그 썸네일 세션 · `useControllableState` · `twinI18n`                                                                                                                                                                                                                                                                                                                                                  |
| `@cvprun/twin/testing` | 받아 쓰는 쪽의 시험 · 스토리가 쓰는 대역: host 포트의 가짜 구현(`createFakeHost`) · 포트의 적합성 건(`twinHostContract`)과 캔버스의 대역(`createTwinCanvasDouble`). 루트는 이것을 다시 내지 않는다. 아래 "시험 도구"                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

`editor` · `viewer` 는 서로 이름이 겹치지 않고 `core` 와도 겹치지 않는다(`src/index.test.ts`). 캔버스 · host 포트 ·
문구 묶음은 루트에서 가져온다. 루트는 셋을 다시 내기만 하므로 어느 진입점에서 가져와도 같은 값이다. 번들러는 쓰지
않는 것을 떨군다(`sideEffects` 는 CSS 뿐이다). 패키지는 모듈을 합치지 않고 내므로 일부만 가져오면 거기서 닿는 모듈만
남는다. `core` 의 스키마와 상수만 가져온 묶음은 줄여서 3 kB 남짓이고, 루트의 `twinI18n` 만 가져온 묶음은 문구 두
벌(40 kB)뿐이며 React 를 끌어오지 않는다([게시](publishing.md)의 "묶음 무게"). `exports` 가 진입점만 열어 두므로
안쪽 파일을 경로로 가져올 수는 없다.

라이브러리가 내지 않는 것: 저장소를 직접 다루는 낮은 함수(`loadTwinVrSettings` · `saveTwinVrSettings` ·
`usePersistentState`. `useViewerVrSettings` · `useEditorSidebarWidth` 가 감싼다), 바인딩 칸의 안쪽
조각(`BindingTargets` 의 칸들), `useWallDrawing`(`useWallDrawingTool` 이 감싼다), 세션 스토어의 팩토리(`createTwinEditorStore`, `createTwinEditor` 가 감싼다), host 포트의 낮은 훅
(`useScene` · `useValues` 등, L2 훅이 감싼다)과 시험 도구(`createFakeHost` · `renderWithHost` · `withHost`).
REST 계약(목록의 쪽 · 정렬, 만들기 · 고치기 입력, 올리기 서명, 쓰기 속도 · 크기 같은 서버 한도)과 카탈로그 표의 SQL
도 내지 않는다. host 의 것이다.

## controlled 규약

| 규약                         | 내용                                                                                                                                                                                                                                               |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 상태 prop                    | `x` · `defaultX` · `onXChange` 셋이다(Radix 와 같다). `x` 를 주면 controlled, 주지 않으면 `defaultX` 로 시작하는 uncontrolled 다. 예: `AssetBrowser` 의 `tab` · `category` · `search`, `NodeDetails` 의 `tab`, `TwinSceneEditor` 의 `sidebarWidth` |
| 사건                         | `onVerb`(`onPlace` · `onSelect` · `onDelete`)다. 처리기는 누름 이벤트 없이 정한 인자로만 불린다                                                                                                                                                    |
| 데이터 · 콜백이 없음         | 그 UI 가 없다는 뜻이다. `onExit` 가 없으면 나가기 단추가, `models` 가 없으면 올린 모델 탭이, `screenImages` 가 없으면 화면 이미지 종류가 없다. 묶음의 있고 없음을 prop 으로 바꾸는 일은 L2 훅(또는 `useHostFeatures`)이 한다                       |
| 저장 전까지만 있는 UI 상태   | 대화상자의 입력 초안 · 이름 바꾸기 초안 · 메뉴 펼침 · 규칙 편집 펼침은 조각 안에 둔다. 바깥이 들 것이 없다                                                                                                                                         |
| 문구와 시각                  | 조각은 문구 묶음(`cvpTwin`)을 직접 읽는다. 시각 표시는 host 의 설정이라 prop 이다(`formatTime` · `toISOString`, `useTwinViewerScene` 이나 `useFormatDateTime` 이 준다)                                                                             |
| 저장소                       | `localStorage` 는 L3 의 기본 동작에서만 쓴다(사이드바 폭 `cvp.twin.sidebarWidth` · 헤드셋 설정 `cvp.twin.vr`). 값을 prop 으로 주면 읽지도 쓰지도 않는다. 직접 짠 화면은 같은 동작을 `useEditorSidebarWidth` · `useViewerVrSettings` 로 쓴다        |
| 훅의 반환과 조각의 prop 이름 | 같다. 조각 하나에 갈 값은 묶음으로 돌려주므로 펼쳐 넘긴다(`<AssetBrowser {...catalog} />` · `<ValuesPanel {...values.panel} />` · `<ReplayBar {...recordings.bar} />`)                                                                             |

자기 조각에서 같은 규약을 쓰려면 `useControllableState({value, defaultValue, onChange})` 가 `[value, setValue]` 를
돌려준다. controlled 면 안에 사본을 두지 않고 `onChange` 로 알리기만 하며, 같은 값에는 `onChange` 를 부르지 않는다.

## 편집 세션

편집기의 상태는 세션 객체(`TwinEditor`)다. React 컨텍스트를 두지 않고 L2 훅 · L3 에 인자로 넘긴다. 세션마다 노드 ·
선택 · 되돌리기 기록이 따로라 한 페이지에 편집기를 여럿 그릴 수 있다. `TwinSceneEditor` 의 `editor` 로 넘기면
바깥에서 같은 세션을 읽고 고칠 수 있다. 씬 id 가 바뀌면 편집기가 받은 씬을 그 세션에 싣는다(`loadScene`).

```tsx
import {TwinSceneEditor, useTwinEditor, useTwinEditorState} from '@cvprun/twin/editor';

function SceneEditing({sceneId}: {sceneId: string}) {
  const editor = useTwinEditor();
  const nodeCount = useTwinEditorState(editor, state => state.nodes.length);
  return (
    <>
      <p>{nodeCount}</p>
      <TwinSceneEditor sceneId={sceneId} editor={editor} />
    </>
  );
}
```

| 이름                                         | 뜻                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createTwinEditor(init?)`                    | 세션을 만든다(훅 밖 · 시험). `init` 은 `{nodes?, bindings?}` 이고 바뀜도 되돌리기 기록도 아니다                                                                                                                                                                                                                                                                                               |
| `useTwinEditor(init?)`                       | 마운트마다 세션 하나. `init` 은 처음 그릴 때만 읽는다. 세션은 컴포넌트와 함께 사라진다                                                                                                                                                                                                                                                                                                        |
| `useTwinEditorState(editor, select, equal?)` | 세션의 값을 골라 구독한다. 고른 값이 `equal`(기본은 얕은 비교)로 같으면 다시 그리지 않는다. 여러 값을 객체로 골라도 된다                                                                                                                                                                                                                                                                      |
| `TwinEditor`                                 | `{store, actions, history}`. `actions` 는 세션마다 한 번 만든 같은 객체다(`addNode` · `selectNode` · 변형 3단계 · `setBindings` · `loadScene` · `markSaved` 등). `history` 는 노드의 `undo` · `redo` 다. `markSaved({nodes, bindings, savedBindings?})` 는 저장을 시작할 때 세션에서 읽은 배열을 받아, 그것이 지금 것일 때만 바뀜 표시를 걷는다(저장이 도는 동안의 편집은 바뀐 것으로 남는다) |
| `TwinEditorSnapshot`                         | `nodes` · `selectedIds`(마지막이 기준) · `transformMode` · `snap` · `dirty` · `bindings` · `bindingsDirty`                                                                                                                                                                                                                                                                                    |
| `TwinEditorActions` · `TwinEditorState`      | 액션의 꼴 · 값과 액션의 합(`store.getState()`)                                                                                                                                                                                                                                                                                                                                                |

- 데이터 연결(`bindings`)과 선택은 되돌리기 기록 밖이다. 배치를 되돌려도 데이터 연결은 남는다
- 캔버스를 끄는 동안은 `beginTransform` → `setNodeTransform`(여러 번) → `commitTransform` 이 되돌리기 한 칸이다.
  캔버스의 `onTransformStart` · `onTransformChange` · `onTransformEnd` 에 그대로 넘긴다
- `actions` 의 함수는 렌더마다 같으므로 memo 조각(`SceneTree` 의 행)에 그대로 넘겨도 다시 그려지지 않는다
- 문서 단위로 바깥과 주고받으려면 `useTwinEditorState(editor, s => s.nodes)` 로 읽고 `editor.actions.loadScene(…)`
  으로 넣는다. 저장 경계에서만 알리려면 `TwinSceneEditor` 의 `onSaved` 를 쓴다

## 편집기 훅(L2, `@cvprun/twin/editor`)

| 훅                                                                                                           | 돌려주는 것 · 하는 일                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useTwinSceneEditorScreen(sceneId, options?)`                                                                | 화면 훅. `{phase, scene, retry, canAuthor, editor, header, skeleton, body}`. 이 표의 훅을 `TwinSceneEditor` 와 같은 차례로 잇고 `header`(`EditorHeaderActions` 의 props) · `skeleton`(`EditorSkeleton` 의 props) · `body`(`TwinSceneEditorBody` 의 props)를 계산한다. `options` 는 `TwinSceneEditor` 의 prop 에서 `sceneId` · 제목 줄 슬롯 · `className` 을 뺀 것이다                                                       |
| `useTwinSceneEditing(editor, sceneId, {canvasRef?, onSaved?})`                                               | 씬을 받아 세션에 싣고 저장한다. `{phase, scene, canAuthor, retry, save({overVersion?}), saving, saveError, showError, conflict, reloadAfterConflict}`. 저장할 때 `canvasRef.current?.capture()` 로 썸네일을 찍는다. `saving` 은 검사를 지난 뒤부터 문서 · 썸네일 · 바인딩이 끝날 때까지 참이고, 그동안 다시 부른 `save` 는 아무것도 하지 않는다. 기대 버전은 세션이 읽은 버전이다([host 포트](host-port.md) 의 "필수 항목") |
| `useTwinEditorDirty(editor)`                                                                                 | 노드나 데이터 연결이 바뀌었는가                                                                                                                                                                                                                                                                                                                                                                                             |
| `useTwinLeaveGuard({dirty, onDirtyChange?})`                                                                 | `{leave(go), pending, confirm(), cancel()}`. 바뀜이 없으면 `go` 를 곧바로 부르고, 있으면 묻는다(`LeaveConfirmDialog`). `beforeunload` 를 막는다                                                                                                                                                                                                                                                                             |
| `useTwinEditorHotkeys(editor, enabled, {onEscape?})`                                                         | 삭제 키 · Esc 를 `window` 에 건다. 한 페이지에 편집기가 여럿이면 하나만 켠다                                                                                                                                                                                                                                                                                                                                                |
| `usePlacement(editor)`                                                                                       | `{placeAsset(asset), placedEnvironment}`. `AssetBrowser` 의 `onPlace` · `placedBuilderIds` 로 넘긴다. host 를 부르지 않는다                                                                                                                                                                                                                                                                                                 |
| `useTwinAssetCatalog()`                                                                                      | `AssetBrowser` 에 펼칠 `{assets, phase, stale, onRetry, thumbnailUrl}`                                                                                                                                                                                                                                                                                                                                                      |
| `useTwinModelLibrary(editor, {onError?})`                                                                    | `{models, enabled, place(model, scale?), rename, remove(model, force), blockedDelete, dismissBlocked}`. 모델 묶음이 없으면 `models` 가 `undefined` 다                                                                                                                                                                                                                                                                       |
| `useModelImport({open, file?, onImported?})`                                                                 | `ModelImportDialog` 에 펼칠 값(`TwinModelImportState`: 검사 · 이름 · 단위 · 진행률 · 오류 · `maxBytes` · `onFileChange` · `onSubmit`). 검사는 host 의 한도(`limits`)로 한다. 닫히면 비운다                                                                                                                                                                                                                                  |
| `useFloorplanImport({open, file?, onImport?})`                                                               | `FloorplanImportDialog` 에 펼칠 값(`TwinFloorplanImportState`: 도면 · 레이어 역할 · 단위 · 변환 선택 · 해석 결과). host 를 부르지 않는다                                                                                                                                                                                                                                                                                    |
| `useEditorImports({importFile?, canAuthor, modelsEnabled, …})`                                               | `{model, floorplan}`. 위 두 훅에 `open` · `onOpenChange` 를 더한 대화상자 props 다. 받은 파일(`importFile`)을 확장자로 갈라 연다                                                                                                                                                                                                                                                                                            |
| `useScreenImageLibrary(options?)`                                                                            | `ScreenImageLibrary` 에 펼칠 값(목록 · 올리기 · 지우기 확인 · `maxBytes`). 올리기 전 검사는 host 의 한도(`limits`)로 한다. 묶음이 없으면 `undefined`. `{enabled: false}` 면 목록을 읽지 않고 `images` 는 `undefined`, `phase` 는 `loading` 이다(기본은 읽는다)                                                                                                                                                              |
| `useBindingScreenImages(renderLibrary, options?)`                                                            | `BindingPanel` 의 `screenImages`(`{images, phase, renderLibrary}`). 묶음이 없으면 `undefined`. `options` 는 위와 같다. 읽기를 꺼 둔 동안에도 값을 돌려준다                                                                                                                                                                                                                                                                  |
| `useWallDrawingTool(editor)`                                                                                 | `{drawing, start, stop, onDrawingChange, escape, height, onHeightChange, thickness, onThicknessChange, cursor, preview, pick}`. 캔버스의 `drawMode` · `onDrawPick` 과 `WallDrawingBar` 에 잇는다                                                                                                                                                                                                                            |
| `useFloorplanUnderlay()`                                                                                     | `{underlay, pickFile(file), setWidth, clear}`. 캔버스의 `underlay` 로 넘긴다. 걷거나 바꾸거나 사라질 때 그림 주소를 푼다                                                                                                                                                                                                                                                                                                    |
| `useEditorCamera(editor, {canvasRef, canAuthor, hotkeys?})`                                                  | `{activeCameraId, setActiveCameraId, preset, fit(selection), alignCameraToView, canAlignCamera}`. 보기 단축키를 건다. `TwinViewMenu` 에 잇는다                                                                                                                                                                                                                                                                              |
| `useSceneTree(editor)`                                                                                       | `SceneTree` · `SceneNodeDetails` 의 화면 상태와 처리기(`SceneTreeState`: 펼침 · 바인딩 요약 · 보이기 · 잠그기 · 지우기 · 서브탭). 처리기는 렌더마다 같다                                                                                                                                                                                                                                                                    |
| `useResizableSidebar({width?, defaultWidth, onWidthChange?, onWidthCommit?, min, max})`                      | `{width, startResize(clientX)}`. `EditorSidebar` 의 `width` · `onResizeStart` 로 넘긴다. 저장은 `onWidthCommit` 에서 부르는 쪽이 한다                                                                                                                                                                                                                                                                                       |
| `useEditorSidebarWidth({sidebarWidth?, defaultSidebarWidth?, onSidebarWidthChange?, onSidebarWidthCommit?})` | `{width, startResize(clientX)}`(`useResizableSidebar` 와 같다). 폭을 받지 않으면 손을 뗄 때 브라우저에 기억하고 다음에 그 폭으로 시작한다(`localStorage` 의 `cvp.twin.sidebarWidth`, 220 ~ 640, 기본 288). 범위 밖의 옛 값은 버린다. 폭을 받으면 저장소에 쓰지 않는다. `TwinSceneEditor` 가 쓰는 것과 같다                                                                                                                  |

## 편집기 조각(L1, `@cvprun/twin/editor`)

| 조각                                          | 주요 props                                                                                                                                                                                                                                                                                                                    |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SceneTree`                                   | `nodes` · `selectedIds` · `unfoldedIds` · `bindingSummary` · `onSelect(id, additive)` · `onToggleUnfold` · `onToggleVisible` · `onToggleLocked` · `renderDetails(node)`                                                                                                                                                       |
| `SceneNodeDetails`                            | 펼친 행의 본문(속성 + 데이터 연결). `node` · `tab` · `summary` · `bindings` · `screenImages` · `onRename(id, …)` · `onTransform(id, …)` · `onParams(id, …)` · `onDelete(id)` · `onBindingsChange`. 처리기에 세션의 액션을 그대로 넘긴다                                                                                       |
| `NodeDetails`                                 | 속성 · 데이터 연결 서브탭. `tab`/`defaultTab`/`onTabChange` · `properties` · `bindings`(슬롯)                                                                                                                                                                                                                                 |
| `NodeInspector`                               | 노드 하나의 속성. `node` · `models` · `onRename(name)` · `onTransform(patch)` · `onParams` · `onToggleVisible?` · `onToggleLocked?` · `onDelete?`                                                                                                                                                                             |
| `BindingPanel`                                | 노드 하나의 데이터 연결. `nodeId` · `nodeName` · `bindings` · `readOnly` · `hasScreen` · `screenImages?`(`BindingScreenImages`, 라이브러리 창은 `renderLibrary` 슬롯) · `onChange`                                                                                                                                            |
| `AssetBrowser`                                | 카탈로그 · 올린 모델 탭. `assets` · `phase` · `thumbnailUrl` · `tab` · `category` · `search`(controllable) · `onPlace` · `placedBuilderIds` · `models?` · 모델 처리기                                                                                                                                                         |
| `ModelLibrary`                                | 올린 모델 목록. `models` · `canAuthor` · `onPlace` · `onImport` · `onRename` · `onDelete` · `blockedDelete`                                                                                                                                                                                                                   |
| `ScreenImageLibrary`                          | 화면 그림 창. `open` · `onOpenChange` · `selectedId` · `onPick` 에 `useScreenImageLibrary()` 의 값. `maxBytes?` 는 안내에 적을 크기 한도다(없으면 10 MiB)                                                                                                                                                                     |
| `ManagedScreenImageLibrary`                   | host 의 화면 그림으로 그린 `ScreenImageLibrary`(L1 조각이 아니라 조립이다. host 를 읽는다). `BindingPanel` 의 라이브러리 창 슬롯(`renderLibrary`)에서 그린다(아래 "직접 조립"). 묶음이 없으면 그리지 않는다                                                                                                                   |
| `ModelImportDialog` · `FloorplanImportDialog` | 가져오기 대화상자. `open` · `onOpenChange` 에 `useModelImport()` · `useFloorplanImport()` 의 값. `ModelImportDialog` 의 `maxBytes?` 는 크기 거절 문구에 적을 한도다(없으면 200 MiB)                                                                                                                                           |
| `FloorplanPreview`                            | 해석한 도면의 미리보기(`walls` · `columns` · `slab` · `unassigned`)                                                                                                                                                                                                                                                           |
| `EditorHeaderActions`                         | 제목 줄의 단추. `dirty` · `saving` · `onSave?` · `onOpenViewer?` · `onExit?`                                                                                                                                                                                                                                                  |
| `SaveStatusBar`                               | 저장 오류 · 충돌 띠. `error` · `conflict` · `onReload` · `onOverwrite`                                                                                                                                                                                                                                                        |
| `TransformToolbar`                            | `mode` · `onModeChange` · `snap` · `onSnapChange` · `onUndo` · `onRedo`                                                                                                                                                                                                                                                       |
| `SceneToolbar`                                | 씬의 도구(도면 가져오기 · 벽 그리기 · 평면도). `onImportDxf?` · `drawing?` · `onDrawingChange?` · `underlayActive?` · `onUnderlayToggle?` · `className?`. 고른 것과 상관없이 있다(빈 씬에서 첫 노드를 만든다). 자리를 잡지 않는다                                                                                             |
| `SelectionToolbar`                            | 고른 것의 도구. `onDuplicate?` · `onDropToFloor?` · `onAlign?(axis)` · `onDelete?` · `className?`. 자리를 잡지 않는다. 본문이 캔버스 왼쪽 아래 자리 하나에 씬 도구 → 선택 도구의 차례로 놓고, 좁으면 줄을 바꾼다                                                                                                              |
| `WallDrawingBar`                              | `height` · `onHeightChange` · `thickness` · `onThicknessChange` · `underlayWidth?` · `onUnderlayWidthChange?`                                                                                                                                                                                                                 |
| `UnderlayFileInput`                           | 숨은 그림 파일 입력. `ref` · `onFile(file)`                                                                                                                                                                                                                                                                                   |
| `LeaveConfirmDialog`                          | `open` · `onConfirm` · `onCancel`                                                                                                                                                                                                                                                                                             |
| `EditorSidebar` · `EditorSkeleton`            | 구분선이 있는 오른쪽 칸(`width` · `onResizeStart?` · `children`) · 받는 동안의 골격(`sidebarWidth`)                                                                                                                                                                                                                           |
| `TwinSceneEditorBody`                         | 편집기의 본문(저장 띠 · 카탈로그 · 캔버스와 도구 막대 · 사이드바의 씬 트리 · 대화상자). `useTwinSceneEditorScreen().body` 를 펼친다. `Canvas?` 로 캔버스 컴포넌트를 바꾼다. `sceneToolbar` 는 쓸 수 있는 씬이면 있고, `selectionToolbar` 는 거기에 고른 것이 있을 때 있다. 형제 여럿을 내므로 부모는 높이가 있는 세로 flex 다 |
| `ToolButton`                                  | 툴바의 아이콘 단추와 툴팁(`label` · `icon` · `onClick` · `pressed?`)                                                                                                                                                                                                                                                          |

## 뷰어 훅(L2, `@cvprun/twin/viewer`)

| 훅                                                                                | 돌려주는 것 · 하는 일                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useTwinViewerScene(sceneId)`                                                     | `{phase, scene, retry, reload, nodes, bindings, canAuthor, formatTime, toISOString}`                                                                                                                                                                                                                                                           |
| `useTwinViewerScreen(sceneId, {onOpenEditor?, vrSettings?, onVrSettingsChange?})` | 화면 훅. `{phase, scene, retry, canAuthor, header, body}`. 이 표의 훅을 `TwinViewer` 와 같은 차례로 잇고 `header`(`ViewerHeaderActions` 의 props) · `body`(`TwinViewerBody` 의 props)를 계산한다. 값 패널의 열림 · 고른 노드도 든다. 헤드셋 설정을 받지 않으면 기기에 기억한다                                                                 |
| `useTwinValueControls(sceneId, {nodes, bindings})`                                | `{live, panel}`. `live` 는 실시간 제공자(`useTwinLiveData` 에 답을 기다리는 쓰기를 얹은 것), `panel` 은 `ValuesPanel` 에 펼칠 `{entries, channels, staleKeys, onChange, onReset, pending, error}` 다. 쓰기는 150 ms 로 묶어 host 의 `writeValues` 로 넘기고 답을 기다리는 동안 쓴 값을 먼저 그린다([host 포트](host-port.md)의 "채널 값의 꼴") |
| `useTwinScenarioSet(sceneId, {bindings, canAuthor})`                              | `{enabled, scenarios, selectedId, select, simulation, blocked, enter(), edit(), dialog, bar, deletion}`. `dialog` · `bar` · `deletion` 은 `ScenarioDialog` · `ReplayBar` · `EntryDeleteDialog` 의 props 다                                                                                                                                     |
| `useTwinRecordingSet(sceneId, {values, canAuthor})`                               | `{enabled, recordings, selectedId, select, enter(), replay, recorder, toggle(), notice, bar, deletion}`. `notice` 는 `ViewerNoticeBar` 의 props 다                                                                                                                                                                                             |
| `useTwinTimeline({live, recordings, scenarios})`                                  | 지금 그리는 값의 출처(`'live' \| 'replay' \| 'simulation'`)와 `snapshot` · `staleKeys`(실시간만) · `updatedAt` · `hud` · `bar`                                                                                                                                                                                                                 |
| `useTwinReadings(nodes, bindings, {values, staleKeys?})`                          | `{readings, statusEmissive, animation}`. 상태 덮개 · 캔버스로 넘긴다. host 를 부르지 않는다                                                                                                                                                                                                                                                    |
| `useTwinViewerCamera(nodes, canvasRef)`                                           | `{activeCameraId, setActiveCameraId, preset, fit, hotkeys}`. 단축키는 부르는 쪽이 `useTwinViewHotkeys` 로 건다                                                                                                                                                                                                                                 |
| `useTwinSite({nodes, bindings, canvasRef, onEnter?, vrSettings?, …})`             | 현장 몰입. `{immersive, enter(mode), leave(), menu, overlay, canvas}`. `menu` · `overlay` · `canvas` 는 `TwinEnterSiteMenu` · `TwinImmersiveOverlay` · `TwinCanvas` 의 몰입 props 다. VR 은 메뉴 처리기 안에서 곧바로 세션을 청한다                                                                                                            |
| `useViewerVrSettings({vrSettings?, onVrSettingsChange?})`                         | `useTwinSite` 에 펼칠 `{vrSettings, defaultVrSettings, onVrSettingsChange}`. `vrSettings` 를 받지 않으면 기기에 남긴 설정으로 시작하고 바뀔 때마다 남긴다(`localStorage` 의 `cvp.twin.vr`, 기본값과 다른 키만). 받으면 저장소를 읽거나 쓰지 않는다. `TwinViewer` 가 쓰는 것과 같다                                                             |
| `useEntryDeletion(remove, onDeleted)`                                             | 지우기 확인 흐름 `{deletion, request(entry)}`. 실패하면 이유를 남기고 연 채로 둔다                                                                                                                                                                                                                                                             |
| `useTwinLiveData` · `useTwinReplay` · `useTwinRecorder` · `useTwinSimulation`     | 제공자(실시간 값 · 되감기 · 기록 · 각본 재생). 위 묶음 훅이 안에서 쓴다                                                                                                                                                                                                                                                                        |

## 뷰어 조각(L1, `@cvprun/twin/viewer`)

| 조각                   | 주요 props                                                                                                                                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ValuesPanel`          | 값 패널. `entries` · `channels` · `staleKeys` · `readOnly` · `onChange` · `onReset` · `pending` · `error` · `onFocusNode?` · `formatTime` · `toISOString?`                                   |
| `TwinStatusOverlay`    | 상태 덮개(주의 · 끊김 목록). `mode` · `status` · `readings` · `updatedAt` · `issues` · `onFocusNode?` · `formatTime` · `toISOString?`                                                        |
| `ValuesDrawer`         | 오른쪽 칸(값 패널 슬롯 + 고른 노드의 읽기). `values?` · `node?` · `readings?` · `onCloseNode?`. 둘 다 없으면 그리지 않는다                                                                   |
| `ReplayBar`            | 되감기 · What-if 막대. `useTwinRecordingSet().bar` · `useTwinScenarioSet().bar` 를 펼친다                                                                                                    |
| `ScenarioDialog`       | 각본 만들기 · 고치기. `useTwinScenarioSet().dialog` 를 펼친다                                                                                                                                |
| `EntryDeleteDialog`    | 기록 · 각본 지우기 확인. `kind` 와 `…deletion` 을 펼친다                                                                                                                                     |
| `ViewerHeaderActions`  | 제목 줄의 단추. `recording` · `sampleCount` · `onRecordToggle?` · `valuesOpen` · `onValuesOpenChange?` · `onReplay?` · `onSimulate?` · `onEditScenario?` · `onOpenEditor?`                   |
| `ViewerNoticeBar`      | 알림 띠. `message` · `onDismiss?`                                                                                                                                                            |
| `ViewerSkeleton`       | 받는 동안의 골격                                                                                                                                                                             |
| `TwinViewerBody`       | 뷰어의 본문(알림 띠 · 캔버스와 덮개 · 오른쪽 칸 · 대화상자). `useTwinViewerScreen().body` 를 펼친다. `Canvas?` 로 캔버스 컴포넌트를 바꾼다. 형제 셋을 내므로 부모는 높이가 있는 세로 flex 다 |
| `TwinEnterSiteMenu`    | 현장 들어가기 메뉴. `nodes` · `bindings` 와 `useTwinSite().menu` 를 펼친다                                                                                                                   |
| `TwinImmersiveOverlay` | 1인칭 시작 · 멈춤 덮개. `useTwinSite().overlay` 를 펼친다                                                                                                                                    |

## 공용(`@cvprun/twin`)

| 이름                                        | 층  | 뜻                                                                                                              |
| ------------------------------------------- | --- | --------------------------------------------------------------------------------------------------------------- |
| `TwinCanvas` · `TwinCanvasHandle`           | L1  | 문서의 노드를 그리는 캔버스와 그 핸들(아래 "캔버스만 쓰기")                                                     |
| `TwinViewMenu`                              | L1  | 보기 메뉴(프리셋 · 맞춤 · 카메라). `nodes` · `activeCameraId` · `onActiveCameraChange` · `onPreset` · `onFit`   |
| `SceneHeader`                               | L1  | 제목 줄(`start` · `title` · `actions` · `end`)                                                                  |
| `ScenePhaseFrame`                           | L1  | 씬이 없는 동안의 화면(받는 중 · 실패 · 없음). `phase` · `skeleton` · `onRetry?` · `headerStart?` · `headerEnd?` |
| `useScenePhase(sceneId)`                    | L2  | `{phase, scene, retry, reload}`                                                                                 |
| `useTwinModelUrls()`                        | L2  | 캔버스에 펼칠 `{assetModelUrl, modelContentUrl}`                                                                |
| `useTwinScreenMedia(bindings)`              | L2  | 캔버스의 `screenMedia`(화면 노드에 거는 그림)                                                                   |
| `useTwinViewHotkeys(enabled, handlers)`     | L2  | 숫자 키패드의 보기 단축키                                                                                       |
| `useHostFeatures()` · `useFormatDateTime()` | L2  | host 가 준 선택 묶음 · 시각 형식                                                                                |
| `useControllableState(options)`             | -   | 위 "controlled 규약"                                                                                            |
| `createThumbnailSession(assetModelUrl?)`    | -   | 카탈로그 썸네일을 굽는 세션(`ThumbnailSession`). 아래 표                                                        |

`createThumbnailSession` 은 host 가 카탈로그 썸네일(host 포트의 1단)을 구워 둘 때 쓴다. three 를 `import()` 로 받으므로
부르기 전까지 번들의 첫 조각에 들지 않는다.

| 항목             | 뜻                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------- |
| `assetModelUrl?` | GLB 에셋의 주소(`(slug) => string \| null`). 없거나 `null` 이면 그 에셋은 굽지 않는다(파라메트릭만 굽는다) |
| `render(asset)`  | 에셋 하나를 256×256 WebP `Blob` 으로 굽는다. 그릴 것이 없으면 `null`, WebGL 컨텍스트를 잃었으면 던진다     |
| `dispose()`      | 렌더러와 GPU 자원을 놓는다. 다 구운 뒤 한 번 부른다                                                        |

## 틀만 바꾸기

제목 줄을 자기 화면의 자리에 그리거나 씬을 받기 전의 화면이 자기 것이면 `TwinViewer` 를 그대로 쓸 수 없다. 그렇다고
조립을 베끼면 라이브러리를 올릴 때마다 원본의 차이를 손으로 옮겨야 한다. 화면 훅과 본문은 그 사이의 자리다. 화면
훅이 조립을 하고 본문이 제목 줄 아래를 그리므로, 받아 쓰는 화면에는 자기 틀만 남는다.

```tsx
import {
  TwinViewerBody,
  ViewerHeaderActions,
  ViewerSkeleton,
  useTwinViewerScreen,
} from '@cvprun/twin/viewer';

function MyViewerPage({sceneId}: {sceneId: string}) {
  const viewer = useTwinViewerScreen(sceneId, {onOpenEditor: openEditor});
  if (viewer.phase === 'loading') {
    return <MyFrame header={<MyHeader pending />} body={<ViewerSkeleton />} />;
  }
  if (viewer.phase === 'failed') {
    return (
      <MyFrame header={<MyHeader />} body={<MyLoadError onRetry={viewer.retry} />} />
    );
  }
  if (!viewer.scene) {
    return <MyFrame header={<MyHeader />} body={<MyNotFound />} />;
  }
  return (
    // 본문은 형제 셋을 낸다. 부모는 높이가 있는 세로 flex 다.
    <div className="flex h-full min-h-0 flex-col">
      <MyHeader
        title={viewer.scene.name}
        actions={<ViewerHeaderActions {...viewer.header} />}
      />
      <TwinViewerBody {...viewer.body} />
    </div>
  );
}
```

- `phase` 는 `loading` · `failed` · `ready` 다. `ready` 인데 `scene` 이 `null` 이면 없는 씬이다(받기 실패와 갈린다)
- 화면 훅은 `TwinHostProvider` 안에서 부른다. 씬을 받기 전에도 부른다(훅의 차례가 바뀌지 않는다)
- `header` 를 `ViewerHeaderActions` 에 펼치지 않고 자기 단추를 그려도 된다. 값은 그 조각의 props 그대로다
  (`onRecordToggle` 이 없으면 기록 단추를 그리지 않는 식이다)
- **캔버스를 바꾼다.** 본문의 `Canvas` prop 에 `TwinCanvasComponent`(`TwinCanvas` 와 같은 props 를 받고 `ref` 로
  `TwinCanvasHandle` 을 내는 컴포넌트)를 준다. jsdom 에는 WebGL 이 없으므로 화면 시험은 여기에 대역을 넣는다.
  캔버스를 늦게 받을 때(`lazy`)도 여기에 넣는다

```tsx
const CanvasDouble: TwinCanvasComponent = props => (
  <div data-testid="canvas">{props.nodes.length}</div>
);

render(<TwinViewerBody {...viewer.body} Canvas={CanvasDouble} />);
```

편집기도 같다. 화면 훅이 `header` · `skeleton` · `body` 를 주고, 제목 줄의 단추를 자기 것으로 그리려면 `header` 의
값을 읽는다.

```tsx
import {
  EditorSkeleton,
  TwinSceneEditorBody,
  useTwinSceneEditorScreen,
} from '@cvprun/twin/editor';

function MyEditorPage({sceneId}: {sceneId: string}) {
  const editor = useTwinSceneEditorScreen(sceneId, {onExit: goToList});
  if (editor.phase === 'loading') {
    return (
      <MyFrame
        header={<MyHeader pending />}
        body={<EditorSkeleton {...editor.skeleton} />}
      />
    );
  }
  if (editor.phase === 'failed') {
    return (
      <MyFrame header={<MyHeader />} body={<MyLoadError onRetry={editor.retry} />} />
    );
  }
  if (!editor.scene) {
    return <MyFrame header={<MyHeader />} body={<MyNotFound />} />;
  }
  const {dirty, saving, onSave, onExit} = editor.header;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <MyHeader
        title={editor.scene.name}
        actions={
          <>
            {dirty && <MyUnsavedMark />}
            <MyButton onClick={onExit}>목록으로</MyButton>
            {/* 쓸 수 없는 씬이면 onSave 가 없다. */}
            {onSave && (
              <MyButton onClick={onSave} disabled={saving}>
                저장
              </MyButton>
            )}
          </>
        }
      />
      <TwinSceneEditorBody {...editor.body} />
    </div>
  );
}
```

- `header.onExit` · `header.onOpenViewer` 는 화면 훅에 준 처리기를 감싼 것이다. 저장하지 않은 변경이 있으면 본문의 확인
  대화상자가 먼저 묻고, 확인하면 준 처리기를 부른다. 묻지 않고 떠나게 하려면 감싼 것 대신 자기 처리기를 단추에 건다
  (탭 닫기 · 새로고침은 그래도 `beforeunload` 로 막는다)
- `editor` 는 이 화면이 쓰는 편집 세션이다. 화면 훅에 `editor` 를 주지 않았으면 훅이 만든 것이다. 세션의 상태를 읽을
  일이 있으면(고른 노드 수 등) `useTwinEditorState(screen.editor, …)` 로 읽는다
- 화면 훅의 옵션(`importFile` · `hotkeys` · 사이드바 폭 · `onSaved` · `onDirtyChange`)은 아래 "씬 편집기" 의 prop 과 뜻이 같다

조각을 다르게 놓거나 일부만 쓰려면 아래 "직접 조립" 처럼 L2 훅과 L1 조각으로 짠다.

## 직접 조립

host 없이 세션 · 훅 · 조각으로 짠 작은 편집기다. 저장 · 가져오기는 없고 놓기 · 고르기 · 끌어 옮기기 · 속성 ·
되돌리기가 있다. 저장하려면 `useTwinSceneEditing` 을, 데이터 연결의 화면 그림을 쓰려면 `useBindingScreenImages` 를
더한다(`TwinHostProvider` 안에서). 화면 그림 목록은 노드를 펼쳐야 쓰이므로 그때까지 읽기를 미룰 수 있다(보기 아래).

```tsx
import {builtinTwinAssets} from '@cvprun/twin/core';
import {
  AssetBrowser,
  SceneNodeDetails,
  SceneTree,
  TransformToolbar,
  usePlacement,
  useSceneTree,
  useTwinEditor,
  useTwinEditorState,
} from '@cvprun/twin/editor';
import {TwinCanvas} from '@cvprun/twin';

function MyEditor() {
  const editor = useTwinEditor();
  const {actions, history} = editor;
  const {nodes, selectedIds, transformMode, snap} = useTwinEditorState(editor, s => ({
    nodes: s.nodes,
    selectedIds: s.selectedIds,
    transformMode: s.transformMode,
    snap: s.snap,
  }));
  const placement = usePlacement(editor);
  const tree = useSceneTree(editor);

  return (
    <div className="flex h-full">
      <TwinCanvas
        className="flex-1"
        nodes={nodes}
        selectedIds={selectedIds}
        onSelect={actions.selectNode}
        transformMode={transformMode}
        snap={snap}
        onTransformStart={actions.beginTransform}
        onTransformChange={actions.setNodeTransform}
        onTransformEnd={actions.commitTransform}
      />
      <aside className="w-80">
        <TransformToolbar
          mode={transformMode}
          onModeChange={actions.setTransformMode}
          snap={snap}
          onSnapChange={actions.toggleSnap}
          onUndo={history.undo}
          onRedo={history.redo}
        />
        <AssetBrowser
          assets={builtinTwinAssets()}
          onPlace={placement.placeAsset}
          placedBuilderIds={placement.placedEnvironment}
        />
        <SceneTree
          nodes={nodes}
          selectedIds={selectedIds}
          unfoldedIds={tree.unfoldedIds}
          onSelect={actions.selectNode}
          onToggleUnfold={tree.toggleUnfold}
          renderDetails={node => (
            <SceneNodeDetails
              node={node}
              tab={tree.detailsTab}
              onTabChange={tree.setDetailsTab}
              onRename={actions.renameNode}
              onTransform={actions.commitTransform}
              onParams={actions.setNodeParams}
              onDelete={tree.removeNode}
            />
          )}
        />
      </aside>
    </div>
  );
}
```

화면 그림 목록을 노드를 처음 펼칠 때 읽기 시작하고, 다시 접어도 받은 목록을 두는 꼴이다(`TwinSceneEditor` 가 이렇게
한다). 라이브러리 창은 `ManagedScreenImageLibrary` 를 그리는 함수로 넘긴다. 모듈 상수로 두면 목록이 바뀔 때만 새
값이다.

```tsx
// 모듈 범위
const renderLibrary = (props: ScreenImageLibrarySlotProps) => (
  <ManagedScreenImageLibrary {...props} />
);

// 컴포넌트 안
const [imagesWanted, setImagesWanted] = useState(false);
if (!imagesWanted && tree.unfoldedIds.length > 0) {
  setImagesWanted(true);
}
const screenImages = useBindingScreenImages(renderLibrary, {enabled: imagesWanted});
```

사이드바 폭 · 헤드셋 설정을 `TwinSceneEditor` · `TwinViewer` 와 같은 키에 기억하려면 `useEditorSidebarWidth({})` ·
`useViewerVrSettings({})` 를 쓴다(위 표).

뷰어 쪽은 host 위에서 값 패널과 상태 덮개만 짠 예다.

```tsx
import {TwinCanvas, useTwinModelUrls} from '@cvprun/twin';
import {
  TwinStatusOverlay,
  ValuesPanel,
  useTwinReadings,
  useTwinValueControls,
  useTwinViewerScene,
} from '@cvprun/twin/viewer';

function MyViewer({sceneId}: {sceneId: string}) {
  const scene = useTwinViewerScene(sceneId);
  const {live, panel} = useTwinValueControls(sceneId, scene);
  const shown = useTwinReadings(scene.nodes, scene.bindings, live);
  const modelUrls = useTwinModelUrls();
  if (!scene.scene) {
    return null;
  }
  return (
    <>
      <TwinCanvas
        {...modelUrls}
        nodes={scene.nodes}
        readOnly
        statusEmissive={shown.statusEmissive}
        animation={shown.animation}
      />
      <TwinStatusOverlay
        {...live}
        readings={shown.readings}
        formatTime={scene.formatTime}
      />
      <ValuesPanel
        {...panel}
        readOnly={!scene.canAuthor}
        formatTime={scene.formatTime}
      />
    </>
  );
}
```

같은 조립이 Storybook 의 `editor/Composition` · `viewer/Composition` 과 시험(`src/editor/composition.test.tsx` ·
`src/viewer/composition.test.tsx`)에 있다. 시험은 진입점 모듈만 가져와 짠다.

## 뷰어

```tsx
import {TwinHostProvider} from '@cvprun/twin';
import {TwinViewer} from '@cvprun/twin/viewer';

<TwinHostProvider host={HOST}>
  <div style={{height: '100vh'}}>
    <TwinViewer sceneId={sceneId} onOpenEditor={() => go(`/scenes/${sceneId}/edit`)} />
  </div>
</TwinHostProvider>;
```

| prop                  | 뜻                                                                         |
| --------------------- | -------------------------------------------------------------------------- |
| `sceneId`             | 그릴 씬. host 의 `useScene` 이 읽는다                                      |
| `onOpenEditor?`       | 편집기로 가는 단추. 없으면 그리지 않는다(쓸 수 없을 때도 그리지 않는다)    |
| `headerStart?`        | 제목 줄의 앞. host 의 빵부스러기 · 뒤로 가기 등                            |
| `headerEnd?`          | 제목 줄의 끝. host 의 설정 단추 등                                         |
| `className?`          | 바깥 틀의 클래스. 뷰어는 받은 영역을 채우므로(`h-full`) 부모에 높이를 준다 |
| `vrSettings?`         | 헤드셋의 이동 방식 설정(`TwinVrSettings`, controlled). 아래                |
| `onVrSettingsChange?` | 손목 패널이 설정을 바꿀 때마다 바뀐 설정 전체로                            |

실시간 값 · 값 패널 · 상태 덮개 · 보기 메뉴 · 현장 들어가기(1인칭 · VR) · What-if(시나리오) · 녹화와 되감기가
한 화면에 있다. 시나리오 · 녹화 묶음이 없는 host 는 그 단추가 없다.

`TwinViewer` 는 `useTwinViewerScreen` 과 `TwinViewerBody` 에 제목 줄(`SceneHeader`)과 씬을 받기 전의 틀
(`ScenePhaseFrame`)을 두른 것이다. 그 둘을 자기 것으로 그리려면 위 "틀만 바꾸기" 를 본다.

헤드셋의 이동 방식 설정은 `vrSettings` 를 주지 않으면 뷰어가 브라우저에 기억한다(`localStorage` 의 `cvp.twin.vr`,
기본값과 다른 키만). 주면 읽거나 쓰지 않고 바뀐 설정을 `onVrSettingsChange` 로 알리기만 한다. 처음 값은
`TWIN_VR_DEFAULTS` 다.

## 씬 편집기

```tsx
import {TwinHostProvider} from '@cvprun/twin';
import {TwinSceneEditor} from '@cvprun/twin/editor';

<TwinHostProvider host={HOST}>
  <div style={{height: '100vh'}}>
    <TwinSceneEditor
      sceneId={sceneId}
      onExit={() => go('/scenes')}
      onOpenViewer={() => go(`/scenes/${sceneId}`)}
      onDirtyChange={setDirty}
    />
  </div>
</TwinHostProvider>;
```

| prop                    | 뜻                                                                                                    |
| ----------------------- | ----------------------------------------------------------------------------------------------------- |
| `sceneId`               | 편집할 씬                                                                                             |
| `onExit?`               | 나가기 단추. 저장하지 않은 변경이 있으면 편집기가 먼저 묻고, 확인하면 부른다. 없으면 단추가 없다      |
| `onOpenViewer?`         | 뷰어로 가는 단추. 나가기와 같이 먼저 묻는다. 없으면 단추가 없다                                       |
| `onDirtyChange?`        | 바뀜(배치 · 데이터 연결) 상태가 바뀔 때. host 의 라우터가 떠나기를 막는 데 쓴다                       |
| `onSaved?`              | 저장이 끝날 때마다. `{sceneId, version, nodes, bindings}`(새 버전 · 보낸 노드 · 남긴 바인딩)를 받는다 |
| `importFile?`           | 가져오기 대화상자로 넘길 파일. 아래                                                                   |
| `headerStart?`          | 제목 줄의 앞                                                                                          |
| `headerEnd?`            | 제목 줄의 끝                                                                                          |
| `className?`            | 바깥 틀의 클래스. 받은 영역을 채운다                                                                  |
| `editor?`               | 편집 세션(위). 주면 그 세션을 쓰고, 없으면 마운트마다 자기 세션을 만든다                              |
| `hotkeys?`              | 단축키(삭제 · Esc · 보기)를 `window` 에 거는가. 기본은 `true`                                         |
| `sidebarWidth?`         | 오른쪽 사이드바의 폭(px, controlled). 아래                                                            |
| `defaultSidebarWidth?`  | 처음 폭(uncontrolled). 아래                                                                           |
| `onSidebarWidthChange?` | 구분선을 끄는 동안 폭이 바뀔 때마다                                                                   |
| `onSidebarWidthCommit?` | 구분선에서 손을 뗄 때 마지막 폭으로 한 번                                                             |

- `TwinSceneEditor` 는 `useTwinSceneEditorScreen` 과 `TwinSceneEditorBody` 에 제목 줄(`SceneHeader`)과 씬을 받기 전의 틀
  (`ScenePhaseFrame`)을 두른 것이다. 그 둘을 자기 것으로 그리려면 위 "틀만 바꾸기" 를 본다
- 편집 상태는 편집 세션에 있다. 한 페이지에 편집기를 여럿 그리면 단축키는 `window` 에 걸리므로 하나만 켜고 나머지는
  `hotkeys={false}` 로 둔다. 편집기를 떠나면(언마운트) 자기 세션도 함께 사라진다
- 탭 닫기 · 새로고침은 편집기가 `beforeunload` 로 막는다. host 의 화면 이동(라우터)은 `onDirtyChange` 로 받은 상태로
  host 가 막는다. 편집기 안의 단추(`onExit` · `onOpenViewer`)는 편집기가 묻는다
- 저장은 문서(`useSaveDocument`) → 썸네일(`thumbnail.save`, 실패해도 저장은 끝난다) → 바인딩(`useReplaceBindings`,
  바뀌었거나 지운 노드의 것이 있을 때) 순서다. 그사이 남이 저장했으면(`saveConflict`) "다시 불러오기 · 덮어쓰기" 를 묻는다
- `importFile` 은 host 가 받은 파일(끌어다 놓기 등)을 편집기의 가져오기로 넘긴다. 새 `File` 이 올 때마다 `.glb` 는 모델
  가져오기(모델 묶음이 있을 때), `.dxf` 는 평면도 가져오기를 그 파일로 연다. 쓸 수 없는 씬이거나 다른 확장자면
  무시한다. 같은 파일 객체를 다시 넘겨도 다시 열지 않는다(대화상자를 닫은 뒤 다시 열려면 `null` 을 거쳐 넘긴다)
- 사이드바 폭은 `sidebarWidth` 도 `defaultSidebarWidth` 도 주지 않으면 편집기가 브라우저에 기억한다
  (`localStorage` 의 `cvp.twin.sidebarWidth`, 손을 뗄 때). 둘 중 하나를 주면 기억한 폭을 읽거나 쓰지 않고, 폭을
  남기려면 host 가 `onSidebarWidthCommit` 으로 받아 둔다

## 파일 검사

host 가 파일을 받기 전에 라이브러리의 검사를 쓸 수 있다(루트에서 낸다). 편집기의 가져오기 대화상자가 쓰는 것과 같다.
둘째 인자는 크기의 한도다(`TwinLimits` 의 일부). 없으면 기본값(`core` 의 `TWIN_DEFAULT_LIMITS`: 모델 200 MiB · 화면 그림
10 MiB · 16384 픽셀)이다. 편집기의 훅은 host 가 포트의 `limits` 로 준 값을 넘긴다([host 포트](host-port.md) 의 "올리기 한도").

| 함수                                                                                     | 뜻                                                                                                                                                                                                                                                           |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `inspectGlb(file, limits?)`                                                              | GLB 를 읽어 본다(`GlbInspection`: `ok` · 거절 까닭 · 경고 · 발자국 · 삼각형 수 · 크기). `limits` 는 `{modelMaxBytes?}` 다. three 를 끌어온다                                                                                                                 |
| `modelImportOf(file, inspection, name?)`                                                 | 검사 결과로 `useImportModel` 에 넘길 입력(`TwinModelImport`)을 만든다                                                                                                                                                                                        |
| `inspectScreenImage(file, limits?)`                                                      | 화면 그림을 읽어 본다(`ScreenImageInspection`: 형식 · 크기 · 가로세로). `limits` 는 `{screenImageMaxBytes?, screenImageMaxSide?}` 다. 이름 · 크기를 `useUploadScreenImage` 에 넘긴다                                                                         |
| `resolveTwinLimits(limits?)` · `byteLimitText(bytes)` · `countLimitText(count, locale?)` | 빠진 한도를 기본값으로 채우고 쓸 수 없는 값(유한한 양수가 아닌 것)에 `RangeError` 를 던진다 · 바이트 상한을 문구에 넣을 글자(`200 MiB` · `512 KiB`, 내림)로 바꾼다 · 개수 상한을 그 언어의 짧은 표기(`300만` · `3 million`, 내림)로 바꾼다. `core` 에서 낸다 |
| `TWIN_MODEL_NAME_MAX`                                                                    | 모델 이름의 길이 상한(가져오기 창의 이름 칸). 모델을 받는 host 가 같은 값으로 검사한다. `core` 에서 낸다                                                                                                                                                     |

## 표시 계산과 편집 판정(`core`)

뷰어 · 편집기가 화면 안에서 하던 계산이다. 순수 함수라 자기 화면을 짤 때 같은 결과를 낸다. `TwinCanvas` 의
`statusEmissive` · `animation` 에 그대로 넘긴다. 뷰어의 `useTwinReadings` 가 앞의 셋을 값이 바뀔 때만 부른다.

| 함수                                                | 뜻                                                                                                                                                  |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `nodeReadings(nodes, bindings, values, staleKeys?)` | 바인딩마다 규칙을 적용한 읽기(`TwinNodeReading[]`). 화면 이미지 바인딩은 없다. `staleKeys` 의 값 키는 상태가 `unknown` 이고 `stale` 이다            |
| `statusEmissiveOf(readings)` · `STATUS_EMISSIVE`    | 노드별 발광 색(three 의 정수 hex). 노드의 상태는 그 노드가 문 채널 중 가장 나쁜 것이고, `unknown` 은 0(발광 없음)이다                               |
| `nodeAnimations(nodes, bindings, values)`           | 노드별 움직임(`TwinNodeAnimation`: 파라미터 · 흐름 · 이동). 움직일 것이 없는 노드는 없다. `travel` 을 물린 노드는 값이 0 이어도 있다(순찰과 갈린다) |
| `valueEntriesOf(nodes, bindings)`                   | 값 패널의 줄(`TwinValueBindingEntry[]`). 값 바인딩만이다                                                                                            |
| `bindingSummaryOf(bindings)`                        | 노드별 바인딩 수와 미완성 여부(`NodeBindingSummary`). 미완성은 대상 칸이 덜 찼거나 별칭 키가 틀리거나 겹친 것이다                                   |
| `bindingsReadyToSave(nodes, bindings)`              | 놓인 노드의 바인딩이 모두 완성인지. 아니면 host 가 바인딩 교체를 통째로 거절한다                                                                    |
| `liveBindings(nodes, bindings)`                     | 놓인 노드의 바인딩만 남긴다. 저장할 때 지운 노드의 바인딩을 떨군다                                                                                  |
| `assetNodeSource(asset)`                            | 카탈로그 에셋의 노드 출처. 파라메트릭이면 빌더의 기본 파라미터다. 노드 이름(파라메트릭은 언어별 문구)은 부르는 쪽이 정한다                          |
| `modelNodePlacement(model, scale?)`                 | 올린 모델을 놓는 출처와 덮어쓸 칸(`TwinNodePlacement`: 이름 · `scale` · 바닥에 앉히는 높이 `-(bbox.minY) * scale`)                                  |

## 캔버스만 쓰기

`TwinCanvas` 는 문서의 노드를 그리는 낮은 수준의 캔버스다(L1). host 포트 없이 쓴다.

```tsx
import {TwinCanvas, parseTwinDocument} from '@cvprun/twin';

<TwinCanvas
  className="h-96 w-full"
  nodes={parseTwinDocument(document)}
  readOnly
  assetModelUrl={slug => `/glb/${slug}.glb`}
/>;
```

| prop 묶음 | prop                                                                                                                             |
| --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 그리기    | `nodes` · `assetModelUrl(slug)` · `modelContentUrl({modelId, key})` · `backgroundColor` · `className`                            |
| 편집      | `readOnly` · `selectedIds` · `onSelect` · `transformMode` · `snap` · `onTransformStart` · `onTransformChange` · `onTransformEnd` |
| 상태 표시 | `statusEmissive`(노드별 발광 색) · `animation`(노드별 파라미터 · 흐름 · 이동) · `screenMedia`(노드별 화면 그림)                  |
| 보기      | `activeCameraId` · `onActiveCameraChange` · `showCameraHelpers`                                                                  |
| 벽 그리기 | `drawMode` · `onDrawPick` · `drawPreview` · `underlay`                                                                           |
| 현장 몰입 | `xr` · `immersive` · `xrSession` · `vrSettings` · `readings` · `hud` · `immersiveLabels` · `onImmersiveExit` 등                  |
| 핸들      | `ref`(`TwinCanvasHandle`, 아래)                                                                                                  |

주소가 없거나 `null` 인 GLB 노드는 자리 표시로 그린다. 파라메트릭 · 기본 도형 노드는 주소 없이 그린다.

시점을 옮기거나 썸네일을 찍거나 몰입 리그를 부를 때는 React 19 의 `ref` prop 으로 핸들(`TwinCanvasHandle`)을 받는다.

```tsx
import {TwinCanvas, type TwinCanvasHandle, type TwinNode} from '@cvprun/twin';

function Plan({nodes}: {nodes: TwinNode[]}) {
  const canvasRef = useRef<TwinCanvasHandle | null>(null);
  return (
    <>
      <TwinCanvas ref={canvasRef} nodes={nodes} />
      <button onClick={() => canvasRef.current?.view?.preset('top')}>
        위에서 보기
      </button>
    </>
  );
}
```

| 핸들        | 뜻                                                                                                                      |
| ----------- | ----------------------------------------------------------------------------------------------------------------------- |
| `view`      | 시점 통로(`TwinViewApi`): `preset(axis, opposite?)` · `fit(ids?)` · `currentView()`. 프리셋 · 맞춤은 카메라 뷰를 나온다 |
| `capture()` | 지금 화면의 썸네일(WebP data URL). 짐벌은 빼고 찍는다                                                                   |
| `immersive` | 몰입 리그 통로(`TwinImmersiveApi`): `requestPointerLock()` · `leave()`. 몰입 중이 아니어도 렌더러가 서 있으면 있다      |

렌더러가 서기 전에는 `view` · `immersive` 가 `null` 이고 `capture()` 가 `null` 을 돌려준다. 캔버스가 사라지면 `ref` 가
`null` 이다. 렌더러가 다시 서면 핸들이 바뀌므로 핸들을 따로 들어 두지 않고 부를 때마다 `ref.current` 에서 읽는다.

L2 훅(`useTwinSceneEditing` 의 `canvasRef` · `useEditorCamera` · `useTwinViewerCamera` · `useTwinSite`)은 같은 ref 를
받는다. 캔버스에 `ref` 는 하나만 달리므로 화면이 `useRef<TwinCanvasHandle | null>(null)` 하나를 만들어 캔버스와 훅에
함께 넘긴다. 훅은 쓰는 칸만 구조 타입으로 받아 `RefObject<TwinCanvasHandle | null>` 이 그대로 맞는다.

## 시험 도구(`@cvprun/twin/testing`)

받아 쓰는 쪽의 시험 · 스토리가 쓰는 대역이다. 뷰어 · 편집기를 그리는 시험에는 둘이 필요하다. host 포트를 채울 것과,
WebGL 이 없는 곳(jsdom)에서 캔버스의 자리를 채울 것이다. 받아 쓰는 쪽이 이것을 손으로 짜면 포트나 캔버스의 통로가 바뀔
때마다 따로 고쳐야 하므로 라이브러리가 낸다.

- 시험 틀(vitest · Testing Library · Storybook)을 가져오지 않는다. 시험 틀이 무엇이든 쓴다. `react` 와 `zod`(둘 다 피어
  의존이다)만 있으면 된다
- three 에 닿지 않는다. 캔버스를 대역으로 바꾼 시험은 three 를 읽지 않는다
- 제품 코드에서는 가져오지 않는다. 다른 진입점은 이 모듈들에 닿지 않고 루트도 다시 내지 않는다(`src/boundary.test.ts`)

| 이름                                  | 뜻                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createFakeHost(seed?, overrides?)`   | host 포트의 가짜 구현(`FakeTwinHost`). 씬 · 값 · 모델 · 화면 그림 · 시나리오 · 녹화를 메모리에 두고 포트대로 동작한다. `state` 로 메모리를 읽고 `setValues` 로 바깥의 값 변경을 흉내 낸다. `hold()` · `release()` 로 요청이 도는 동안을, 씨앗의 `rejectValueKeys` 로 값 쓰기의 거절을 만든다([host 포트](host-port.md) 의 "가짜 host") |
| `fakeScene(overrides?)`               | 기본 씬(`scene-1`, 빈 문서). `{...fakeScene(), document}` 처럼 고쳐 쓴다                                                                                                                                                                                                                                                               |
| `FakeHostError`                       | 가짜 host 가 던지는 오류(`code` · `body`). 저장 충돌은 `scene_conflict`(`body.version`), 놓인 모델의 삭제는 `model_in_use`(`body.scenes`), 검사를 통과하지 못한 바인딩은 `invalid_bindings`(`body.issues`)다                                                                                                                           |
| `twinHostContract({create, harness})` | host 포트의 적합성 건(`TwinHostContractCase[]`: `{name, run}`). 자기 host 가 포트의 약속(저장의 버전 · 충돌 · 바인딩 · 값 · 같은 객체)을 지키는지 본다. `harness` 로 `renderHook` · `act` 를 준다([host 포트](host-port.md) 의 "포트의 적합성 건")                                                                                     |
| `createTwinCanvasDouble(options?)`    | 캔버스의 대역(`TwinCanvasDouble`: `{Canvas, props}`). 아래                                                                                                                                                                                                                                                                             |
| `TWIN_CANVAS_DOUBLE_TEST_ID`          | 대역이 그리는 상자의 기본 `data-testid`(`twin-canvas-double`)                                                                                                                                                                                                                                                                          |

**캔버스의 대역.** `createTwinCanvasDouble({handle?, testId?})` 는 `TwinCanvas` 의 자리에 넣을 컴포넌트와, 그 컴포넌트가
받은 props 를 읽는 창을 준다.

| 항목      | 뜻                                                                                                                                                                                                              |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Canvas`  | 본문의 `Canvas` prop 이나 캔버스 모듈의 자리에 넣는다. 빈 상자 하나를 그린다. 상자에 받은 `className` 과 노드 수(`data-node-count`)가 실린다. WebGL 을 만들지 않는다                                            |
| `props`   | 붙어 있는 캔버스가 마지막으로 받은 props(`TwinCanvasProps`). 붙지 않았으면 `null` 이다. 캔버스의 알림은 `props.onSelect?.(id, false)` 처럼 직접 부른다(React 시험이면 `act` 안에서)                             |
| `handle?` | `ref` 로 내는 통로(`Partial<TwinCanvasHandle>`). 주지 않은 항목은 렌더러가 서기 전과 같다(`view: null` · `capture: () => null` · `immersive: null`). 부를 때마다 이 객체에서 읽으므로 시험이 도중에 바꿔도 된다 |
| `testId?` | 상자의 `data-testid`. 기본은 `twin-canvas-double` 이다                                                                                                                                                          |

대역 하나는 캔버스 하나의 자리다. 넣는 길은 둘이다.

```tsx
import {createFakeHost, createTwinCanvasDouble, fakeScene} from '@cvprun/twin/testing';
import {TwinHostProvider} from '@cvprun/twin';
import {TwinViewerBody, useTwinViewerScreen} from '@cvprun/twin/viewer';

// 1. 본문의 `Canvas` prop 으로 넣는다(화면 훅과 본문으로 짠 화면).
const canvas = createTwinCanvasDouble({
  handle: {capture: () => 'data:image/webp;base64,AA=='},
});

function Screen() {
  const viewer = useTwinViewerScreen('scene-1');
  return viewer.scene ? (
    <TwinViewerBody {...viewer.body} Canvas={canvas.Canvas} />
  ) : null;
}

render(
  <TwinHostProvider host={createFakeHost({scene: fakeScene({name: 'Line A'})})}>
    <Screen />
  </TwinHostProvider>
);
await waitFor(() => expect(canvas.props).not.toBeNull());
act(() => canvas.props?.onSelect?.('node-1', false));
```

```tsx
// 2. 캔버스를 내는 자기 모듈을 바꾼다(`TwinViewer` · `TwinSceneEditor` 를 그대로 쓰는 화면). vitest 의 예다.
const canvas = await vi.hoisted(async () => {
  const {createTwinCanvasDouble} = await import('@cvprun/twin/testing');
  return createTwinCanvasDouble();
});
vi.mock('~/twin-canvas', () => ({default: canvas.Canvas}));
```

## host 가 갖출 것

| 항목      | 내용                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 피어 의존 | `react` · `react-dom` · `i18next` · `react-i18next` · `zod` 를 host 가 설치한다. `core` 만 쓰는 곳(서버 · CLI)은 `zod` 만 있으면 된다                                                                                                                                                                                                                                                                                 |
| host 포트 | 뷰어 · 편집기와 L2 훅은 `TwinHostProvider` 안에서 그린다([host 포트](host-port.md)). host 객체는 마운트 동안 같은 객체다(모듈 상수이거나 범위마다 만든 것)                                                                                                                                                                                                                                                            |
| 문구      | `twinI18n`(`{ns, resources: {ko, en}}`)을 i18next 에 등록한다. 네임스페이스는 `cvpTwin` 이다. 아래 예                                                                                                                                                                                                                                                                                                                 |
| CSS       | Tailwind v4 를 쓰면 자기 CSS 에서 `@cvprun/twin/theme.css` 를 가져오고 `@source` 로 패키지를 가리킨다. 쓰지 않으면 컴파일한 `@cvprun/twin/style.css` 를 가져온다. 어두운 화면은 `<html class="dark">`                                                                                                                                                                                                                 |
| CSP       | GLB 의 meshopt 압축을 풀려면 `script-src 'wasm-unsafe-eval'`, GLB 안의 텍스처와 카탈로그의 임시 썸네일에 `img-src blob:`, 텍스처에 `connect-src blob:` 가 필요하다. `'unsafe-eval'` 이 없으면 zod 가 객체 스키마를 만들 때 eval 을 떠보는 것이 위반으로 남는다. `z.config({jitless: true})` 를 부르는 모듈을 앱의 시작 모듈이 다른 모듈보다 먼저 가져온다(본문에서 부르면 늦다. 가져온 모듈이 이미 스키마를 만들었다) |
| 화면 크기 | 화면은 받은 영역을 채운다. 부모에 높이를 준다                                                                                                                                                                                                                                                                                                                                                                         |
| 번들 크기 | 화면 · 캔버스가 three 를 바로 가져온다. 첫 화면을 가볍게 하려면 host 가 `TwinViewer` · `TwinSceneEditor`(또는 직접 짠 화면)를 `lazy(() => import(…))` 로 나눈다                                                                                                                                                                                                                                                       |

라이브러리는 토스트를 띄우지 않는다(알림은 화면 안의 띠와 칸에 남는다).

```ts
import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';
import {twinI18n} from '@cvprun/twin';

await i18n.use(initReactI18next).init({
  resources: {
    ko: {[twinI18n.ns]: twinI18n.resources.ko},
    en: {[twinI18n.ns]: twinI18n.resources.en},
  },
  lng: 'ko',
  fallbackLng: 'en',
});
```

host 가 자기 네임스페이스를 함께 쓰면 `resources` 의 언어마다 `[twinI18n.ns]` 를 더한다.
