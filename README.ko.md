# cvp-twin

[English](README.md)

React · three.js 용 디지털 트윈 씬 엔진 · 뷰어 · 씬 편집기
[`@cvprun/twin`](https://www.npmjs.com/package/@cvprun/twin)과, 그것으로 만든 서버 없는 데모 앱이다. 파라메트릭
장비 · GLB 모델 · DXF 평면도로 공장을 배치하고, 움직이는 것에 값을 묶고, What-if 각본을 돌린다. 모두 브라우저
안에서 한다.

## 개념

| 말       | 뜻                                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------------ |
| 씬       | 트윈 하나. 노드의 문서([문서 형식](docs/guides/document-format.md))와 바인딩                                             |
| 노드     | 씬에 놓인 것. 파라메트릭 빌더(컨베이어 · 회전 테이블 · 탱크 …) · 기본 도형 · 카탈로그 에셋 · 올린 GLB 모델               |
| 채널     | host 가 두는 이름 붙은 값(`belt-1.speed`). 숫자 · 켜고 끄기 · 글자 · 고르기                                              |
| 바인딩   | 채널을 노드의 슬롯(속도 · 각도 · 수위 …)에 표시 규칙(단위 · 경고 · 알람 한계)과 함께 잇는다. 화면에 그림을 걸기도 한다   |
| 시나리오 | 채널을 시간에 따라 움직이는 `set` · `ramp` · `noise` 사건의 각본. 실시간 값을 건드리지 않고 "이러면 어떻게 되나" 를 본다 |

녹화는 채널 값을 시간에 따라 담아 같은 씬에서 되감아 본다.

## 데모 앱

```sh
./npm ci
./dev            # http://localhost:48945
```

- **견본**: 아무것도 열지 않았으면 견본을 고른다. 작은 생산 라인 · DXF 평면도로 만든 작업장 · Khronos 의 공개 glTF
  모델이 있다.
- **파일**: 창 어디에 놓아도 되고(폴더도 된다) **파일 더하기** 로 골라도 된다. 씬 파일(`.twin.json`)은 씬을 열고,
  `.glb` 는 모델 가져오기를, `.dxf` 는 평면도 가져오기를 연다. 그림(PNG · JPEG · WebP)은 화면 그림이 된다.
- **보기와 편집**: 뷰어에는 값 패널 · 주의 목록 · 시점 프리셋 · 1인칭과 VR(브라우저가 지원하면) · What-if 각본 ·
  녹화와 되감기가 있다. **배치 편집** 은 씬 편집기(카탈로그 · 씬 트리 · 인스펙터 · 변형 기즈모 · 벽 그리기 ·
  바인딩)를 연다.
- **메모리에만**: 모든 것이 이 탭에 있다. 내보내지 않은 변경이 있으면 떠나기 전에 브라우저가 묻는다.
- **내보내기**: **내보내기** 가 `<씬 이름>.twin.json` 을 내려받는다. GLB · 그림 파일은 들어가지 않는다. 씬을 연 뒤
  같은 GLB 를 다시 놓으면 자리 표시였던 노드가 채워진다(모델은 내용의 SHA-256 으로 맞춘다).

## 라이브러리

```sh
npm i @cvprun/twin react react-dom i18next react-i18next zod
```

화면은 스스로 아무것도 읽거나 쓰지 않는다. **host 포트**(훅을 모은 객체. 마운트 동안 같은 객체로, 모듈 상수이거나 프로젝트마다 만들어 `useMemo` 로 든다)를 구현해 `TwinHostProvider` 에
준다. 항목은 [docs/guides/host-port.md](docs/guides/host-port.md) 를, 메모리 구현의 예는
[`demo/host/host.ts`](demo/host/host.ts) 를 본다.

```tsx
import i18n from 'i18next';
import {initReactI18next} from 'react-i18next';

import {
  TwinHostProvider,
  TwinSceneEditor,
  TwinViewer,
  twinI18n,
  type TwinHost,
} from '@cvprun/twin';
import '@cvprun/twin/style.css';

// 1. 문구를 등록한다(네임스페이스 `cvpTwin`, ko · en).
void i18n.use(initReactI18next).init({
  lng: 'ko',
  resources: {
    ko: {[twinI18n.ns]: twinI18n.resources.ko},
    en: {[twinI18n.ns]: twinI18n.resources.en},
  },
});

// 2. host 포트를 한 번 만든다: 모듈 상수이거나, 범위마다 만들어 useMemo 로 든다.
const HOST: TwinHost = createMyHost();

// 3. 높이가 있는 상자 안에 뷰어나 편집기를 그린다.
export function Twin({sceneId, editing}: {sceneId: string; editing: boolean}) {
  return (
    <div style={{height: '100vh'}}>
      <TwinHostProvider host={HOST}>
        {editing ? (
          <TwinSceneEditor
            sceneId={sceneId}
            onOpenViewer={() => go(`/scenes/${sceneId}`)}
          />
        ) : (
          <TwinViewer
            sceneId={sceneId}
            onOpenEditor={() => go(`/scenes/${sceneId}/edit`)}
          />
        )}
      </TwinHostProvider>
    </div>
  );
}
```

React · three.js · DOM 없이 도는 것은 `@cvprun/twin/core` 에 있다: 씬 문서 · 스키마 · 바인딩 규칙 · 값 · 각본
시뮬레이션 · 녹화 형식 · 파라메트릭 빌더. Worker · CLI · Node 에서 쓴다.

```ts
import {parseScenario, parseTwinDocument, scenarioValuesAt} from '@cvprun/twin/core';

const nodes = parseTwinDocument(document);
const values = scenarioValuesAt(parseScenario(spec), 30_000); // 각본 30초 시점의 값
```

**진입점.** 두 화면은 직접 쓸 수 있는 같은 부품으로 짰다. props 만 받아 그리고 콜백으로 알리는 화면 조각(L1),
host 포트와 편집 세션을 잇는 데이터 훅(L2), 그 둘을 잇는 다 짠 화면(L3)이다.

| 진입점                 | 내보내는 것                                                                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@cvprun/twin/core`    | 문서 · 스키마 · 바인딩 · 값 · 표시 계산 · 시뮬레이션 · 녹화 형식 · 파라메트릭 빌더 · 내장 카탈로그. React · three.js · DOM 없음                                                 |
| `@cvprun/twin/editor`  | `TwinSceneEditor` · 그 화면 훅과 본문(`useTwinSceneEditorScreen` · `TwinSceneEditorBody`) · 편집 세션(`useTwinEditor` · `useTwinEditorState`) · 편집기 훅과 조각(`SceneTree` …) |
| `@cvprun/twin/viewer`  | `TwinViewer` · 그 화면 훅과 본문(`useTwinViewerScreen` · `TwinViewerBody`) · 뷰어 훅(`useTwinViewerScene` · `useTwinValueControls` …)과 조각(`ValuesPanel` …)                   |
| `@cvprun/twin`         | 위 셋 전부와 `TwinCanvas` · 공용 틀 · host 포트 · 파일 검사 · `useControllableState` · `twinI18n`                                                                               |
| `@cvprun/twin/testing` | 받아 쓰는 쪽의 시험 · 스토리용: 메모리에 두는 가짜 host(`createFakeHost`)와 WebGL 캔버스의 대역(`createTwinCanvasDouble`). 시험 틀 · three.js 없음                              |

패키지는 모듈을 합치지 않고 낸다. 진입점의 일부만 가져오면 거기서 닿는 모듈만 남는다. `@cvprun/twin/core` 의 스키마와
한도만 가져온 묶음은 줄여서 3 kB 남짓이고, `twinI18n` 만 가져오면 React 가 따라오지 않는다.

조각은 Radix 와 같은 controlled 규약(`tab` · `defaultTab` · `onTabChange`)을 따르고, 콜백이나 데이터가 없으면 그 UI 를 그리지
않는다. 예를 들어 host 없는 편집기는 이렇게 짠다.

```tsx
import {TwinCanvas} from '@cvprun/twin';
import {
  SceneTree,
  useSceneTree,
  useTwinEditor,
  useTwinEditorState,
} from '@cvprun/twin/editor';

function MyEditor() {
  const editor = useTwinEditor();
  const {nodes, selectedIds} = useTwinEditorState(editor, s => ({
    nodes: s.nodes,
    selectedIds: s.selectedIds,
  }));
  const tree = useSceneTree(editor);
  return (
    <>
      <TwinCanvas
        nodes={nodes}
        selectedIds={selectedIds}
        onSelect={editor.actions.selectNode}
      />
      <SceneTree
        nodes={nodes}
        selectedIds={selectedIds}
        onSelect={editor.actions.selectNode}
        onToggleVisible={tree.toggleVisible}
      />
      <button onClick={editor.history.undo}>되돌리기</button>
    </>
  );
}
```

층 · 훅과 조각 전부 · 화면의 prop · 낮은 수준의 `TwinCanvas` · host 가 갖출 것은 [docs/guides/api.md](docs/guides/api.md) 를
본다.

**CSS** 는 두 가지다.

- Tailwind 를 쓰지 않으면 컴파일한 `@cvprun/twin/style.css` 를 가져온다.
- Tailwind v4 를 쓰면 자기 CSS 에서 `@cvprun/twin/theme.css` 를 가져오고
  `@source "../node_modules/@cvprun/twin/dist-lib";` 를 더해 클래스를 함께 만든다.

어두운 화면은 `<html class="dark">` 를 따른다. 화면이 three.js 를 바로 가져오므로 첫 화면을 가볍게 하려면 지연
로딩한다.

**CSP**: Meshopt 로 압축한 GLB 는 `script-src 'wasm-unsafe-eval'` 이, 그 텍스처는 `img-src` · `connect-src` 의
`blob:` 이 필요하다. 편집기가 그리는 카탈로그 썸네일도 `img-src` 의 `blob:` 을 쓴다. `'unsafe-eval'` 이 없으면
`zod` 의 `z.config({jitless: true})` 를 따로 둔 모듈에서 부르고, 시작 모듈이 그 모듈을 가장 먼저 가져온다. zod 는
스키마를 만들 때(라이브러리의 모듈을 읽을 때) eval 을 떠보므로 시작 모듈의 본문에서 부르면 늦다.
[`public/_headers`](public/_headers) 가 동작하는 예다.

## 저장소 구성

| 경로           | 내용                                                                                                                                                                                                                               |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/`         | npm 라이브러리. `npm run build:lib` 가 `dist-lib/` 로 빌드한다. `editor/` · `viewer/` 에 화면 · `hooks/` · `components/` 가 있고, `canvas/` · `scene/` · `host/` · `lib/` 는 함께 쓴다                                             |
| `demo/`        | 데모 앱. `npm run build` 가 `dist/` 로 빌드한다                                                                                                                                                                                    |
| `e2e-tests/`   | 빌드한 데모 앱에 도는 Playwright 시험(`files/` 가 준비물)                                                                                                                                                                          |
| `public/`      | 응답 헤더와 데모 견본(씬은 `scripts/twin-samples.mjs` 가 만든다)                                                                                                                                                                   |
| `docs/guides/` | [공개 API](docs/guides/api.md) · [host 포트](docs/guides/host-port.md) · [문서 형식](docs/guides/document-format.md) · [데모 앱](docs/guides/demo-app.md) · [게시](docs/guides/publishing.md) · [이식 기준](docs/guides/origin.md) |

## 스크립트

| 스크립트                | 내용                                                        |
| ----------------------- | ----------------------------------------------------------- |
| `npm run dev`           | 데모 앱 개발 서버(포트 48945)                               |
| `npm run build`         | 타입 검사 후 데모 앱을 `dist/` 로 빌드                      |
| `npm run build:lib`     | 라이브러리를 `dist-lib/` 로 빌드(ESM · 타입 선언 · CSS)     |
| `npm run preview`       | `dist/` 를 `wrangler pages dev` 로 띄운다(운영과 같은 헤더) |
| `npm test`              | 단위 시험(Vitest)                                           |
| `npm run e2e`           | `dist/` 에 도는 E2E 시험(Playwright · Chromium)             |
| `npm run pack:check`    | 라이브러리를 빌드하고 npm 묶음을 점검                       |
| `npm run storybook:dev` | 라이브러리 컴포넌트의 Storybook(포트 6035)                  |
| `./check-all.sh`        | 위의 모든 것을 CI 순서대로                                  |

`./node` · `./npm` · `./npx` 는 처음 쓸 때 고정한 Node.js 버전(`.node-version`)을 저장소 안에 설치한다.

## 데모 앱 배포

데모 앱은 정적 사이트다. Cloudflare Pages 에서 이 저장소를 `React (Vite)` 프리셋으로 잇는다.

| 설정           | 값              |
| -------------- | --------------- |
| 빌드 명령      | `npm run build` |
| 빌드 출력 폴더 | `dist`          |
| Node.js 버전   | `.node-version` |

응답 헤더(CSP 등)는 `public/_headers` 에서 온다. VR 은 HTTPS 에서만 된다.

## 게시

`package.json` 의 `version` 과 같은 태그(`0.1.0` 처럼 `v` 없이)를 민다. `.github/workflows/publish.yml` 이 모두 점검하고 Trusted
Publishing 으로 npm 에 낸다. [docs/guides/publishing.md](docs/guides/publishing.md) 를 본다. 버전마다 바뀐 것과 올릴 때 할
일은 [CHANGELOG.md](CHANGELOG.md)(영어)에 있다.

## 라이선스

[MIT](LICENSE). `public/samples/` 의 견본은 각자의 라이선스(CC0 1.0 · CC BY 4.0)를 따른다.
[public/samples/LICENSES.md](public/samples/LICENSES.md) 를 본다.
