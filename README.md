# cvp-twin

[한국어](README.ko.md)

A digital twin scene engine, viewer and scene editor for React and three.js, published as
[`@cvprun/twin`](https://www.npmjs.com/package/@cvprun/twin), and a server-less demo app built on it.
Lay out a factory floor from parametric equipment, GLB models and DXF floor plans, bind values to what
moves, and play what-if scenarios, all in your browser.

## Concepts

| Term     | Meaning                                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Scene    | One twin: a document of nodes ([document format](docs/guides/document-format.md)) and its bindings                                         |
| Node     | Something placed in the scene: a parametric builder (conveyor, turntable, tank, …), a primitive, a catalog asset or an uploaded GLB model  |
| Channel  | A named value (`belt-1.speed`) that the host stores: a number, a toggle, text or a choice                                                  |
| Binding  | Ties a channel to a node slot (speed, angle, level, …) with display rules (unit, warning and alarm limits), or hangs a picture on a screen |
| Scenario | A script of `set`, `ramp` and `noise` events that drives channels over time, to ask "what if" without touching the live values             |

Recordings capture channel values over time and replay them on the same scene.

## Demo app

```sh
./npm ci
./dev            # http://localhost:48945
```

- **Samples**: with nothing open, pick a bundled sample: a small production line, a workshop imported
  from a DXF floor plan, or public glTF models from Khronos.
- **Files**: drop files anywhere in the window (folders too) or use **Add files**. A scene file
  (`.twin.json`) opens the scene, a `.glb` opens the model import, a `.dxf` opens the floor plan import,
  and pictures (PNG, JPEG, WebP) become screen images.
- **View and edit**: the viewer shows the values panel, alarms, view presets, first person and VR (when
  the browser supports it), what-if scenarios, and recording with replay. **Edit layout** opens the
  scene editor: catalog, scene tree, inspector, transform gizmos, wall drawing and bindings.
- **Memory only**: everything lives in the tab. The browser asks before leaving while there are
  changes you have not exported.
- **Export**: **Export** downloads `<scene>.twin.json`. GLB and picture files are not inside; open
  the scene and drop the same GLB again, and the placeholder nodes fill in (models are matched by the
  SHA-256 of their content).

## Library

```sh
npm i @cvprun/twin react react-dom i18next react-i18next zod
```

The screens read and write nothing by themselves. You implement a **host port**, an object of
hooks that stays the same while mounted (a module constant, or one per project held with `useMemo`), and hand it
to `TwinHostProvider`. See [docs/guides/host-port.md](docs/guides/host-port.md)
for every item; [`demo/host/host.ts`](demo/host/host.ts) is a complete in-memory example.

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

// 1. Register the strings (namespace `cvpTwin`, ko and en).
void i18n.use(initReactI18next).init({
  lng: 'en',
  resources: {
    en: {[twinI18n.ns]: twinI18n.resources.en},
    ko: {[twinI18n.ns]: twinI18n.resources.ko},
  },
});

// 2. Implement the host port once: a module constant, or one per scope held with useMemo.
const HOST: TwinHost = createMyHost();

// 3. Render the viewer or the editor in a box with a height.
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

Everything without React, three.js or the DOM is in `@cvprun/twin/core`: the scene document, schemas,
binding rules, values, the scenario simulation, the recording format and the parametric builders. Use
it in a Worker, a CLI or Node:

```ts
import {parseScenario, parseTwinDocument, scenarioValuesAt} from '@cvprun/twin/core';

const nodes = parseTwinDocument(document);
const values = scenarioValuesAt(parseScenario(spec), 30_000); // values 30 s into the scenario
```

**Entry points.** The two screens are assembled from the same parts you can use yourself: L1
components that only take props and report through callbacks, L2 hooks that connect the host port and
the editing session, and the L3 screens that wire them together.

| Entry                  | Exports                                                                                                                                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@cvprun/twin/core`    | Document, schemas, bindings, values, display math, simulation, recording format, parametric builders, built-in catalog. No React, three.js or DOM                                                          |
| `@cvprun/twin/editor`  | `TwinSceneEditor`, its screen hook and body (`useTwinSceneEditorScreen`, `TwinSceneEditorBody`), the editing session (`useTwinEditor`, `useTwinEditorState`), editor hooks and components (`SceneTree`, …) |
| `@cvprun/twin/viewer`  | `TwinViewer`, its screen hook and body (`useTwinViewerScreen`, `TwinViewerBody`), viewer hooks (`useTwinViewerScene`, `useTwinValueControls`, …) and components (`ValuesPanel`, …)                         |
| `@cvprun/twin`         | All of the above, plus `TwinCanvas`, the shared scene frame, the host port, file inspection, `useControllableState` and `twinI18n`                                                                         |
| `@cvprun/twin/testing` | For your tests and stories: an in-memory host (`createFakeHost`) and a stand-in for the WebGL canvas (`createTwinCanvasDouble`). No test framework, no three.js                                            |

The package ships its modules unbundled, so importing part of an entry keeps only what that part
reaches: the schemas and limits from `@cvprun/twin/core` bundle to about 3 kB minified, and `twinI18n`
alone does not pull in React.

Components follow the controlled convention (`tab`, `defaultTab`, `onTabChange`, like Radix); a
missing callback or missing data means that part of the UI is not drawn. A host-less editor, for example:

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
      <button onClick={editor.history.undo}>Undo</button>
    </>
  );
}
```

See [docs/guides/api.md](docs/guides/api.md) for the layers, every hook and component, the screen props,
the low-level `TwinCanvas` and what the host has to provide.

**CSS**, two ways:

- Without Tailwind: import the compiled `@cvprun/twin/style.css`.
- With Tailwind v4: import `@cvprun/twin/theme.css` from your own CSS and add
  `@source "../node_modules/@cvprun/twin/dist-lib";` so the classes are generated together with yours.

Dark mode follows `<html class="dark">`. The screens import three.js directly; lazy-load them to keep
your first screen light.

**Content Security Policy**: GLB models compressed with Meshopt need `script-src 'wasm-unsafe-eval'`,
and their textures need `blob:` in `img-src` and `connect-src`. The catalog thumbnails the editor draws
also use `blob:` in `img-src`. Without `'unsafe-eval'`, call
`z.config({jitless: true})` from `zod` in a module of its own and import that module first in your
entry file: zod probes for `eval` while the schemas are built, which happens when the library's modules
load, so a call in the body of the entry file comes too late. [`public/_headers`](public/_headers) is a
working example.

## Repository layout

| Path           | What                                                                                                                                                                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/`         | The npm library, built to `dist-lib/` by `npm run build:lib`. `editor/` and `viewer/` hold the screen, `hooks/` and `components/`; `canvas/`, `scene/`, `host/` and `lib/` are shared                                                   |
| `demo/`        | The demo app. Built to `dist/` by `npm run build`                                                                                                                                                                                       |
| `e2e-tests/`   | Playwright tests against the built demo app (`files/` holds the test files)                                                                                                                                                             |
| `public/`      | Response headers and the demo samples (`scripts/twin-samples.mjs` makes the scenes)                                                                                                                                                     |
| `docs/guides/` | [API](docs/guides/api.md) · [Host port](docs/guides/host-port.md) · [Document format](docs/guides/document-format.md) · [Demo app](docs/guides/demo-app.md) · [Publishing](docs/guides/publishing.md) · [Origin](docs/guides/origin.md) |

## Scripts

| Script                  | What                                                                 |
| ----------------------- | -------------------------------------------------------------------- |
| `npm run dev`           | Demo app dev server (port 48945)                                     |
| `npm run build`         | Type check and build the demo app to `dist/`                         |
| `npm run build:lib`     | Build the library to `dist-lib/` (ESM, type declarations, CSS)       |
| `npm run preview`       | Serve `dist/` with `wrangler pages dev` (same headers as production) |
| `npm test`              | Unit tests (Vitest)                                                  |
| `npm run e2e`           | End-to-end tests (Playwright, Chromium) against `dist/`              |
| `npm run pack:check`    | Build the library and check the npm package                          |
| `npm run storybook:dev` | Storybook for the library components (port 6035)                     |
| `./check-all.sh`        | Everything above, in CI order                                        |

The `./node`, `./npm` and `./npx` wrappers install the pinned Node.js version (`.node-version`) into
the repository on first use.

## Deploying the demo app

The demo app is a static site. On Cloudflare Pages, connect this repository with the `React (Vite)`
preset:

| Setting                | Value           |
| ---------------------- | --------------- |
| Build command          | `npm run build` |
| Build output directory | `dist`          |
| Node.js version        | `.node-version` |

Response headers (Content Security Policy and others) come from `public/_headers`. VR needs HTTPS.

## Publishing

Push a version tag (`0.1.0`, no `v`) that matches `version` in `package.json`; `.github/workflows/publish.yml` checks
everything and publishes to npm with Trusted Publishing. See
[docs/guides/publishing.md](docs/guides/publishing.md). Changes by version, with upgrade notes, are in
[CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE). The samples in `public/samples/` keep their own licenses (CC0 1.0 and CC BY 4.0); see
[public/samples/LICENSES.md](public/samples/LICENSES.md).
