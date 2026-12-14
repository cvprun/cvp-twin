# 공개 API

진입점은 둘이다.

| 진입점              | 내용                                                                                                                                                                                                                                                                                           |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@cvprun/twin/core` | 씬 문서(`TwinDocument` · 파싱 · 직렬화) · 공유 타입 · zod 스키마 · 바인딩 규칙 평가 · 값 · 표시 계산 · 편집 판정 · 시뮬레이션 · 녹화 형식 · 파라메트릭 빌더 · 내장 카탈로그. React · three · DOM 을 쓰지 않아 Worker · CLI · Node 에서도 가져온다                                              |
| `@cvprun/twin`      | `core` 의 것 전부와 화면: `TwinViewer` · `TwinSceneEditor` · `TwinCanvas` · `TwinHostProvider` · host 포트 타입 · 편집 세션(`createTwinEditor` · `useTwinEditor` · `useTwinEditorState`) · `useTwinSimulation` · `twinI18n` · 파일 검사(`inspectGlb` · `modelImportOf` · `inspectScreenImage`) |

문서 형식은 [씬 문서 형식](document-format.md), 데이터를 주는 쪽은 [host 포트](host-port.md)를 본다.

## 뷰어

```tsx
import {TwinHostProvider, TwinViewer} from '@cvprun/twin';

<TwinHostProvider host={HOST}>
  <div style={{height: '100vh'}}>
    <TwinViewer sceneId={sceneId} onOpenEditor={() => go(`/scenes/${sceneId}/edit`)} />
  </div>
</TwinHostProvider>;
```

| prop                  | 뜻                                                                              |
| --------------------- | ------------------------------------------------------------------------------- |
| `sceneId`             | 그릴 씬. host 의 `useScene` 이 읽는다                                           |
| `onOpenEditor?`       | 편집기로 가는 단추. 없으면 그리지 않는다(쓸 수 없을 때도 그리지 않는다)         |
| `headerStart?`        | 제목 줄의 앞. host 의 빵부스러기 · 뒤로 가기 등                                 |
| `headerEnd?`          | 제목 줄의 끝. host 의 설정 단추 등                                              |
| `className?`          | 바깥 틀의 클래스. 뷰어는 받은 영역을 채우므로(`h-full`) 부모에 높이를 준다      |
| `vrSettings?`         | 헤드셋의 이동 방식 설정(`TwinVrSettings`, 루트 진입점의 타입, controlled). 아래 |
| `onVrSettingsChange?` | 손목 패널이 설정을 바꿀 때마다 바뀐 설정 전체로                                 |

실시간 값 · 값 패널 · 상태 덮개 · 보기 메뉴 · 현장 들어가기(1인칭 · VR) · What-if(시나리오) · 녹화와 되감기가
한 화면에 있다. 시나리오 · 녹화 묶음이 없는 host 는 그 단추가 없다.

헤드셋의 이동 방식 설정은 `vrSettings` 를 주지 않으면 뷰어가 브라우저에 기억한다(`localStorage` 의 `cvp.twin.vr`,
기본값과 다른 키만). 주면 읽거나 쓰지 않고 바뀐 설정을 `onVrSettingsChange` 로 알리기만 한다.

## 씬 편집기

```tsx
import {TwinHostProvider, TwinSceneEditor} from '@cvprun/twin';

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
| `editor?`               | 편집 세션(아래). 주면 그 세션을 쓰고, 없으면 마운트마다 자기 세션을 만든다                            |
| `hotkeys?`              | 단축키(삭제 · Esc · 보기)를 `window` 에 거는가. 기본은 `true`                                         |
| `sidebarWidth?`         | 오른쪽 사이드바의 폭(px, controlled). 아래                                                            |
| `defaultSidebarWidth?`  | 처음 폭(uncontrolled). 아래                                                                           |
| `onSidebarWidthChange?` | 구분선을 끄는 동안 폭이 바뀔 때마다                                                                   |
| `onSidebarWidthCommit?` | 구분선에서 손을 뗄 때 마지막 폭으로 한 번                                                             |

- 편집 상태(노드 · 선택 · 되돌리기 기록 · 데이터 연결)는 편집 세션에 있다. 세션은 편집기마다 따로라 한 페이지에
  편집기를 여럿 그릴 수 있다. 단축키는 `window` 에 걸리므로 하나만 켜고 나머지는 `hotkeys={false}` 로 둔다.
  편집기를 떠나면(언마운트) 자기 세션도 함께 사라진다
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

## 편집 세션

편집기의 상태는 세션 객체(`TwinEditor`)다. `TwinSceneEditor` 의 `editor` 로 넘기면 바깥에서 같은 세션을 읽고
고칠 수 있다. 씬 id 가 바뀌면 편집기가 받은 씬을 그 세션에 싣는다(`loadScene`).

```tsx
import {TwinSceneEditor, useTwinEditor, useTwinEditorState} from '@cvprun/twin';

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

| 이름                                         | 뜻                                                                                                                                                                                                      |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createTwinEditor(init?)`                    | 세션을 만든다(훅 밖 · 시험). `init` 은 `{nodes?, bindings?}` 이고 바뀜도 되돌리기 기록도 아니다                                                                                                         |
| `useTwinEditor(init?)`                       | 마운트마다 세션 하나. `init` 은 처음 그릴 때만 읽는다                                                                                                                                                   |
| `useTwinEditorState(editor, select, equal?)` | 세션의 값을 골라 구독한다. 고른 값이 `equal`(기본은 얕은 비교)로 같으면 다시 그리지 않는다                                                                                                              |
| `TwinEditor`                                 | `{store, actions, history}`. `actions` 는 세션마다 한 번 만든 같은 객체다(`addNode` · `selectNode` · 변형 3단계 · `setBindings` · `loadScene` · `markSaved` 등). `history` 는 노드의 `undo` · `redo` 다 |
| `TwinEditorSnapshot`                         | `nodes` · `selectedIds`(마지막이 기준) · `transformMode` · `snap` · `dirty` · `bindings` · `bindingsDirty`                                                                                              |

데이터 연결(`bindings`)과 선택은 되돌리기 기록 밖이다. 배치를 되돌려도 데이터 연결은 남는다.

## 파일 검사

host 가 파일을 받기 전에 라이브러리의 검사를 쓸 수 있다. 편집기의 가져오기 대화상자가 쓰는 것과 같다.

| 함수                                     | 뜻                                                                                                                                  |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `inspectGlb(file)`                       | GLB 를 읽어 본다(`GlbInspection`: `ok` · 거절 까닭 · 경고 · 발자국 · 삼각형 수 · 크기). three 를 끌어온다                           |
| `modelImportOf(file, inspection, name?)` | 검사 결과로 `useImportModel` 에 넘길 입력(`TwinModelImport`)을 만든다                                                               |
| `inspectScreenImage(file)`               | 화면 그림을 읽어 본다(`ScreenImageInspection`: 형식 · 10 MiB · 가로세로 16384 픽셀). 이름 · 크기를 `useUploadScreenImage` 에 넘긴다 |

## 표시 계산과 편집 판정(`core`)

뷰어 · 편집기가 화면 안에서 하던 계산이다. 순수 함수라 자기 화면을 짤 때 같은 결과를 낸다. `TwinCanvas` 의
`statusEmissive` · `animation` 에 그대로 넘긴다.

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

`TwinCanvas` 는 문서의 노드를 그리는 낮은 수준의 캔버스다. host 포트 없이 쓴다.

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

## host 가 갖출 것

| 항목      | 내용                                                                                                                                                                                                                                                                                                 |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| host 포트 | 뷰어 · 편집기는 `TwinHostProvider` 안에서 그린다([host 포트](host-port.md)). host 객체는 모듈 상수다                                                                                                                                                                                                 |
| 문구      | `twinI18n`(`{ns, resources: {ko, en}}`)을 i18next 에 등록한다. 네임스페이스는 `cvpTwin` 이다. 아래 예                                                                                                                                                                                                |
| CSS       | Tailwind v4 를 쓰면 자기 CSS 에서 `@cvprun/twin/theme.css` 를 가져오고 `@source` 로 패키지를 가리킨다. 쓰지 않으면 컴파일한 `@cvprun/twin/style.css` 를 가져온다. 어두운 화면은 `<html class="dark">`                                                                                                |
| CSP       | GLB 의 meshopt 압축을 풀려면 `script-src 'wasm-unsafe-eval'`, GLB 안의 텍스처와 카탈로그의 임시 썸네일에 `img-src blob:`, 텍스처에 `connect-src blob:` 가 필요하다. `'unsafe-eval'` 이 없으면 zod 가 처음 검사할 때 eval 을 떠보는 것이 위반으로 남으므로 `z.config({jitless: true})` 를 먼저 부른다 |
| 화면 크기 | 화면은 받은 영역을 채운다. 부모에 높이를 준다                                                                                                                                                                                                                                                        |
| 번들 크기 | 화면이 three 를 바로 가져온다. 첫 화면을 가볍게 하려면 host 가 `TwinViewer` · `TwinSceneEditor` 를 `lazy(() => import(…))` 로 나눈다                                                                                                                                                                 |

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
