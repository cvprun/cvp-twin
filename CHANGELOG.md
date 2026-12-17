# Changelog

Changes to `@cvprun/twin` that a consumer of the package can see, newest first. Only published
versions are listed. Each version has the sections that apply: breaking changes, additions, fixes and
what to do when upgrading.

## 0.8.0 (2026-12-17)

This release follows up a code review of 0.7.0. It fixes how the editor saves (edits made while a
save runs are kept, and saves no longer overlap), makes the thumbnail fingerprint follow what is
actually drawn, splits the scene tools from the selection bar, and drops two catalog columns no
screen read. The fake host can now hold requests and reject writes like a server, and a set of
conformance cases checks your own host against the port.

### Breaking changes

- **Saving reports what was sent.** The editor store's `markSaved` takes the snapshot that was sent,
  `markSaved({nodes, bindings, savedBindings?})` (`TwinEditorSaved`). It clears the dirty flag of
  the nodes and of the bindings only when the session still holds the very arrays that were sent, so
  an edit made while the request ran stays unsaved. `useTwinSceneEditing` does this for you.
- **`TwinAsset` drops `params_schema` and `anim_slots`, and the type `TwinAssetAnimSlot` is gone.**
  No screen read them: the parameters come from the builder registry and the animation channels from
  the builder. `builtinTwinAssets()` shrinks from 62,815 B to 19,082 B.

  | Type        | Columns now                                                                                    | Removed                       |
  | ----------- | ---------------------------------------------------------------------------------------------- | ----------------------------- |
  | `TwinAsset` | `slug`, `name`, `category`, `tags`, `author`, `license`, `is_parametric`, `builder_id`, `bbox` | `params_schema`, `anim_slots` |

- **The scene tools have their own toolbar.** `SelectionToolbar` keeps only the tools for the
  selection (`onDuplicate`, `onDropToFloor`, `onAlign`, `onDelete`). DXF import, wall drawing and
  the floorplan picture move to the new `SceneToolbar`, which shows on an empty scene too. Neither
  bar positions itself any more: `TwinSceneEditorBody` takes `sceneToolbar` next to
  `selectionToolbar` and lays both out in one row at the bottom of the canvas.
- **`maxBytes` is required** on `ModelImportDialog` and `ScreenImageLibrary`. The value must be the
  limit the check used, so there is no default; `useModelImport()` and `useScreenImageLibrary()`
  return it.
- **`resolveTwinLimits` throws a `RangeError`** for a limit that is not a finite positive number
  (`TwinHost.limits.<name> must be a finite positive number`). A missing limit still falls back to
  the default.
- **`model.reject.tooManyTriangles` interpolates `{{max}}`**, the triangle limit written with
  `countLimitText`. With the default limit the text reads as before.
- **Every `builtinAssetLook` value changed.** The fingerprint now hashes the built mesh, the three.js
  materials, the thumbnail settings (renderer, camera, lighting) and the three.js revision. The
  `roof-canopy` builder also changed shape (see the fixes), which changes its `bbox.h` from 5.298 to
  5.511.
- **The fake host behaves more like a server.** `createFakeHost` assigns UUID-shaped ids, and its
  `useReplaceBindings` validates the request with `twinBindingsReplaceSchema`, so a binding with
  unknown columns (a server row with `id`) is rejected.

### Added

- **`SceneToolbar`** and `SceneToolbarProps` from `@cvprun/twin/editor`. `useTwinSceneEditorScreen`
  returns `sceneToolbar` for the body. New messages `editor.sceneTools` and
  `editor.selectionTools` name the two toolbars for assistive technology.
- **`twinHostContract({create, harness})`** from `@cvprun/twin/testing`: conformance cases for the
  host port (reading a scene, saving with versions, stale saves and conflicts, replacing bindings,
  writing values, a stable asset list). Run them against your own host with your test framework; a
  failing case throws an `Error` that names the case and the value it saw.
- **The fake host can hold and reject.** `hold()` keeps the following mutations pending until
  `release()`, so a test can see `isPending` and what the screen does meanwhile. The seed option
  `rejectValueKeys` makes value writes to those keys come back in `rejected`.
- `countLimitText(count, locale?)` and `TWIN_MODEL_NAME_MAX` from `@cvprun/twin/core`.
- `useTwinSceneEditing` returns `saving`, and `useTwinScenarioSet().dialog` carries `error`.

### Fixes

- Edits and bindings added while a save runs are no longer marked saved or overwritten by the
  bindings the server returned. A second `save()` while one runs does nothing, and the expected
  version follows the version the session last read or saved, so two saves in a row no longer
  conflict with each other.
- Lookups by builder id, primitive kind, choice value and binding target kind ignore prototype keys
  (`toString`, `constructor`, `__proto__`): a node or binding that names one is treated as unknown
  instead of reaching `Object.prototype`. A document with two nodes that share an id gives the second
  one a new id.
- The model import dialog keeps the result of the file chosen last when an earlier inspection
  finishes later, and drops a pending inspection when it closes.
- Limits in messages round down (`byteLimitText`, `countLimitText`), so the text never promises
  more than the check allows.
- `roof-canopy` raised its deck by too little for its pitch: a deep, steep roof sank below the floor
  and its front columns turned inside out. `sensor-post` kept its head above the floor only when it
  was level, so a large head tilted down on a short post went through the floor.
- `useTwinScenarioSet` caught no error when saving a scenario failed: the reason never showed and
  the rejection went unhandled. The dialog now shows the reason and stays open.
- The progress bar in the model import dialog reports its value to assistive technology
  (`aria-valuenow`); it read as indeterminate.

### Upgrade notes

1. **Saving.** If you call `markSaved` yourself, pass the `nodes` and `bindings` arrays you sent (and
   the bindings the server returned as `savedBindings`). With `useTwinSceneEditing` there is nothing
   to do.
2. **Toolbars.** If you render `TwinSceneEditorBody` yourself, pass `sceneToolbar` from
   `useTwinSceneEditorScreen`. If you render `SelectionToolbar` yourself, move `onImportDxf`,
   `drawing`, `onDrawingChange`, `underlayActive` and `onUnderlayToggle` to a `SceneToolbar`, and
   place both bars, since they no longer position themselves.
3. **Limits.** Pass `maxBytes` where you render `ModelImportDialog` or `ScreenImageLibrary` yourself
   (spreading the hook's value does it). Make sure every value in `TwinHost.limits` is a finite
   positive number, or leave it out.
4. **Messages.** If you override `model.reject.tooManyTriangles`, put `{{max}}` where the number was.
   Add `editor.sceneTools` and `editor.selectionTools` if you ship your own bundles.
5. **Catalog rows.** Remove `params_schema` and `anim_slots` from your row types and your wire format
   if you filled them from `TwinAsset`, and drop uses of `TwinAssetAnimSlot`.
6. **Baked thumbnails.** Every stored fingerprint is now stale. Rebake the built-in thumbnails and
   store the new `builtinAssetLook(slug)` values.
7. **Tests.** Do not hard-code ids the fake host assigns; read them from what it returns. Send
   bindings in the session shape (no `id`). Use `hold()` and `release()` to test pending states, and
   run `twinHostContract` against your own host.
8. **CSP without `'unsafe-eval'`.** Call `z.config({jitless: true})` in a module of its own and
   import it first in your entry file. zod probes for `eval` while the schemas are built, which
   happens when the library's modules load, so a call in the body of the entry file comes too late.

## 0.7.0 (2026-12-16)

This release settles who owns what. Things that belong to the host's storage (upload limits, the
catalog columns of one server) leave the library, and things every consumer had to rebuild (test
doubles, the promise that stored data keeps its meaning, a way to tell a stale thumbnail) move in.
The viewer and the editor behave as in 0.6.0.

### Breaking changes

- **`zod` is a peer dependency.** It was a dependency, so a consumer that also used `zod` could end
  up with two copies and schemas that did not compose. Install `zod` `^4.6.7` next to the package.
- **`TwinAsset` carries only the columns the screens read.** `source_url`, `has_model`,
  `thumbnail_version` and `updated_at` are removed. They described one server's catalog table.
  Whether an asset has a model or a thumbnail is answered by the host's `assetModelUrl(slug)` and
  `assetThumbnailUrl(asset)`. A host may still return wider rows, and `assetThumbnailUrl` receives
  the very object that `useAssets` returned.

  | Type        | Columns now                                                                                                                   | Removed                                                      |
  | ----------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
  | `TwinAsset` | `slug`, `name`, `category`, `tags`, `author`, `license`, `is_parametric`, `builder_id`, `params_schema`, `bbox`, `anim_slots` | `source_url`, `has_model`, `thumbnail_version`, `updated_at` |

- **Upload limits are no longer constants of the library.** `TWIN_SCREEN_IMAGE_MAX_BYTES` and
  `TWIN_SCREEN_IMAGE_MAX_SIDE` are removed from `@cvprun/twin/core`, and `MODEL_LIMITS` no longer has
  `maxBytes`. The limits belong to whoever stores the files; see `TwinHost.limits` below. The
  defaults are the former numbers (model 200 MiB, screen image 10 MiB and 16384 px).
- **Four messages interpolate the limit.** `model.reject.tooLarge`, `screenImage.limits` and
  `screenImage.rejected.tooLarge` take `{{size}}`, and `screenImage.rejected.tooWide` takes
  `{{side}}`. With the default limits the rendered text is the same as before.

### Added

- **`TwinHost.limits`**, an optional member of the host port: `{modelMaxBytes?, screenImageMaxBytes?,
screenImageMaxSide?}` (`TwinHostLimits`). The checks before an upload, the rejection messages and
  the hint in the image drawer use the host's values, so changing a server limit no longer needs a
  new release of the library. `inspectGlb(file, limits?)` and `inspectScreenImage(file, limits?)`
  take the same values, and `@cvprun/twin/core` exports `TWIN_DEFAULT_LIMITS`, `resolveTwinLimits`,
  `byteLimitText` and the type `TwinLimits`. `useModelImport` and `useScreenImageLibrary` return
  `maxBytes`, and `ModelImportDialog` and `ScreenImageLibrary` take it as an optional prop.
- **`@cvprun/twin/testing`**, an entry point for the tests and stories of a consumer. It exports the
  in-memory host (`createFakeHost`, `fakeScene`, `FakeHostError`) and a stand-in for the WebGL canvas
  (`createTwinCanvasDouble`), which records the props it received and exposes the handle you give
  it. The entry imports no test framework and no three.js, and nothing in the other entries reaches
  it.
- **`builtinAssetLook(slug)`** from `@cvprun/twin/core`: a 16-character fingerprint of what a built-in
  asset looks like. It changes when the builder, the materials it uses or the thumbnail settings
  change, and stays the same otherwise. Store it next to a baked thumbnail to tell later whether the
  image is stale. It reads generated data and runs no builder; it returns `null` for a slug that is
  not built in.
- The stored-format contract tests now live in this repository (`src/test/contract`): the verdicts
  of the eleven schemas, the builder catalog with parameter clamping and migration, and the default
  scene. A consumer no longer needs to keep its own copy of these snapshots.

### Upgrade notes

1. **Install `zod`.** Add `zod` (`^4.6.7`) to your dependencies if it is not there already. A server
   or a CLI that imports only `@cvprun/twin/core` needs `zod` and nothing else.
2. **Limits.** Pass your server's limits as `limits` on the host object, from the same constants your
   server enforces. Keep those constants in your own code; the library no longer exports them. If
   you call `inspectGlb` or `inspectScreenImage` yourself, pass the limits as the second argument.
3. **Overridden messages.** If you replaced any of the four messages above with your own
   translation, put `{{size}}` or `{{side}}` where the number was.
4. **Catalog rows.** Declare the columns your server adds on your own row type, for example
   `interface MyAsset extends TwinAsset {thumbnail_version: string | null}`, return those rows from
   `useAssets`, and read your columns in `assetThumbnailUrl`. Built-in rows from
   `builtinTwinAssets()` no longer carry the four removed columns, so fill them where your wire
   format still needs them.
5. **Baked thumbnails.** When you bake a thumbnail, store `builtinAssetLook(slug)` next to the
   image, and rebake when the stored value differs from the current one. The images themselves did
   not change in this release: no builder, material or thumbnail setting changed since 0.6.0.
   Thumbnails baked before this release have no fingerprint, so bake them once more to record it.
6. **Tests.** Replace a hand-written host stub and canvas stand-in with `createFakeHost` and
   `createTwinCanvasDouble` from `@cvprun/twin/testing`. If you kept snapshot tests of the schemas,
   the builder catalog or the default scene, you can delete them; keep the tests that read data
   taken from your own storage.

## 0.6.0 (2026-12-16)

This release moves the seam between the library and its host. The host keeps its wire format and
does less work per call; the library keeps the screen behavior that every host would otherwise copy.

### Breaking changes

- **Channel value reads carry only what the screens read.** The data of `TwinHost.useValues` is
  `{values, offsetMs}` (`TwinValuesData`). The transport fields `cursor`, `full` and `now` are no
  longer part of the type. A host may still return a wider object.
- **The value wire format left the library.** `TwinValuesSnapshot`, `TwinValuesWriteResult`,
  `TWIN_VALUE_REJECT_REASONS`, `TwinValueRejectReason` and `mergeSnapshot` are removed from
  `@cvprun/twin/core`. Delta reads, cursors and rejection reasons describe one server's responses, so
  they belong to the host. `TwinValueReading` (`{value, at}`) stays.
- **Channel value writes are one function.** `TwinHost.useWriteValues(sceneId)`, a hook that
  returned a `TwinValuesWriter`, is replaced by `TwinHost.writeValues(sceneId, values)`. It sends the
  patch once and resolves to `{rejected}` (`TwinValuesWriteOutcome`), or throws when the write fails.
  The `TwinValuesWriter` type is removed.

### Added

- **The library batches and previews value writes.** `useTwinValueControls` collects writes for
  150 ms into one `writeValues` call, draws a written value before the host confirms it, and takes
  it back when the write fails or the key is rejected. Leaving the screen sends what is still
  waiting. A host no longer implements any of this.
- **Screen hooks and bodies**, for a screen that draws its own header and its own loading, error and
  not-found frames. `useTwinViewerScreen` and `TwinViewerBody` from `@cvprun/twin/viewer`, and
  `useTwinSceneEditorScreen` and `TwinSceneEditorBody` from `@cvprun/twin/editor`. The hook does the
  assembly that `TwinViewer` and `TwinSceneEditor` do and returns `phase`, `scene`, `retry`,
  `header` and `body`; the body draws everything below the header. `TwinViewer` and
  `TwinSceneEditor` are now these two plus `SceneHeader` and `ScenePhaseFrame`, and behave as
  before.
- A `Canvas` prop on both bodies, typed `TwinCanvasComponent` (exported from `@cvprun/twin`). Use it
  to put a test double in place of the WebGL canvas, or to load the canvas lazily.
- **The built-in catalog is static data.** `builtinTwinAssets()` reads rows generated ahead of time
  and no longer runs the parametric builders, so a server or a CLI can call it. Importing it alone
  takes about 60 kB minified (344 kB before). The rows are the same as in 0.5.0.

### Upgrade notes

1. **Value reads.** Return `{values, offsetMs}` from the host's `useValues`. Declare
   `TwinValuesSnapshot`, `TwinValuesWriteResult` and the rejection reasons in your own application if
   your server speaks that format, and keep your own copy of `mergeSnapshot` if you merge delta
   reads. Keep `values` the same object while nothing changed, and keep the reading object of a
   channel whose value and time did not change, as `mergeSnapshot` did.
2. **Value writes.** Replace `useWriteValues` with `writeValues(sceneId, values)`: send one request,
   throw on failure, and return `{rejected}`. Delete your batching, optimistic cache updates and
   rollback. Two things remain the host's: an applied value must show up in `useValues` (the next
   poll, a refetch, or writing the response into the cache), and a read that started before the
   write must not land after it (with React Query, cancel the values query when you send).
3. **Screens with your own frame.** If you copied the assembly of `TwinViewer` or `TwinSceneEditor`
   to draw your own header, replace the copy with the screen hook and the body:

   ```tsx
   const viewer = useTwinViewerScreen(sceneId, {onOpenEditor});
   if (viewer.phase !== 'ready' || !viewer.scene) {
     return <MyFrame phase={viewer.phase} onRetry={viewer.retry} />;
   }
   return (
     <div className="flex h-full min-h-0 flex-col">
       <MyHeader
         title={viewer.scene.name}
         actions={<ViewerHeaderActions {...viewer.header} />}
       />
       <TwinViewerBody {...viewer.body} />
     </div>
   );
   ```

   The body renders several siblings, so its parent must be a column flex box with a height. The
   editor hook also returns `skeleton` (props for `EditorSkeleton`) and `editor` (the session), and
   `header.onExit` and `header.onOpenViewer` ask before leaving with unsaved changes.

4. **Canvas doubles in tests.** A test that replaced the canvas by mocking a module can pass the
   double as `Canvas` instead.
5. **Catalog.** Stop copying `builtinTwinAssets()` into your own table. Answer the catalog from
   `builtinTwinAssets()` and add only what your server knows: fill `thumbnail_version` for rows you
   baked a thumbnail for, and append your own GLB assets. Remove the seed step from your release
   procedure. `builtinTwinAsset(builder)` still builds a row for a builder outside the registry.

## 0.5.0 (2026-12-15)

### Breaking changes

- **Port row types carry only the columns the library reads.** `TwinScene`, `TwinSceneDetail`,
  `TwinDocumentSaved`, `TwinScenario`, `TwinRecording`, `TwinModel` and `TwinScreenImage` lost the
  columns that came from one application's tables.

  | Type                | Columns now                                                      | Removed                                                                                                                                        |
  | ------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
  | `TwinScene`         | `id`, `name`, `version`                                          | `project_id`, `slug`, `description`, `doc_bytes`, `node_count`, `binding_count`, `thumbnail_version`, `created_by`, `created_at`, `updated_at` |
  | `TwinSceneDetail`   | the above plus `document`, `bindings`                            | the same as `TwinScene`                                                                                                                        |
  | `TwinDocumentSaved` | `version`                                                        | `updated_at`, `node_count`                                                                                                                     |
  | `TwinScenario`      | `id`, `name`, `description`, `spec`                              | `scene_id`, `project_id`, `created_by`, `created_at`, `updated_at`                                                                             |
  | `TwinRecording`     | `id`, `name`, `ended_at`, `segment_count`                        | `scene_id`, `project_id`, `started_at`, `byte_size`, `sample_count`, `created_by`, `created_at`, `updated_at`                                  |
  | `TwinModel`         | `id`, `name`, `file_name`, `byte_size`, `triangle_count`, `bbox` | `project_id`, `created_by`, `created_at`, `updated_at`                                                                                         |
  | `TwinScreenImage`   | `id`, `name`, `width`, `height`                                  | `project_id`, `content_type`, `byte_size`, `created_by`, `created_at`                                                                          |

  A host may still return wider rows; the library reads only the listed columns. `TwinAsset` is
  unchanged.

### Added

- `models.stableContentUrl` on the host port. When a model's URL depends only on `modelId` and `key`,
  set it to `true`: `useTwinModelUrls()` then stops reading the model list, so a viewer no longer
  fetches a list it never draws. Without it the behavior is the same as in 0.4.0.
- `screenImages.useScreenImages(options?)` takes `TwinListOptions` (`{enabled?: boolean}`).
  `TwinSceneEditor` reads the screen image list when a node is first unfolded instead of when the
  editor opens. A host that ignores the argument behaves as in 0.4.0.
- `useScreenImageLibrary(options?)` and `useBindingScreenImages(renderLibrary, options?)` take
  `{enabled?: boolean}` (`ScreenImageLibraryOptions`) for screens assembled from parts.
- Assembly helpers, so a screen built from parts keeps the same defaults as the ready-made screens:
  `useViewerVrSettings` (with `ViewerVrSettings` and `ViewerVrSettingsOptions`) from
  `@cvprun/twin/viewer`, and `useEditorSidebarWidth` (with `EditorSidebarWidthOptions`) and
  `ManagedScreenImageLibrary` from `@cvprun/twin/editor`.

### Fixed

- Importing part of an entry no longer keeps the whole library in the consumer's bundle. The package
  now ships one file per module, so a bundler keeps only what the imported names reach. Minified, the
  schemas and limits from `@cvprun/twin/core` take about 3 kB (345 kB before), `defaultTwinNodes` about
  13 kB (347 kB), and `twinI18n` alone about 40 kB (392 kB) without pulling in React.
- A scene whose sky casts shadows no longer logs the three.js `PCFSoftShadowMap` deprecation warning.
  The picture is the same.
- Documentation: the porting notes said the catalog footprints were unchanged from the original
  catalog. 76 of the 113 differ, most by 0.05 m or less. They also said the original editor asked
  before in-page navigation; it only guarded closing or reloading the window.

### Upgrade notes

1. **Row types.** Code that read a removed column from one of the row types declares it on its own
   type, for example `interface SceneRow extends TwinScene {project_id: string}`. The host can keep
   returning the wider rows as they are.
2. **Model URLs.** If your model URL is a function of `modelId` and `key` alone, add
   `stableContentUrl: true` to the host's `models`. A viewer assembled from parts that passed the
   host's URL functions straight to the canvas can go back to `useTwinModelUrls()`.
3. **Screen image list.** Make the host's `useScreenImages(options)` honor `options.enabled` (with
   React Query, pass it on as `enabled`). An editor assembled from parts passes `{enabled}` to
   `useBindingScreenImages`.
4. **Assembly helpers.** Import `useViewerVrSettings`, `useEditorSidebarWidth` and
   `ManagedScreenImageLibrary` from the entry points and delete any copies.
5. **Shadow warning.** Remove test allowances for the `PCFSoftShadowMap` console warning.
6. **Build output.** `dist-lib/chunks/` is gone and every module has its own file. The `exports` map
   is unchanged, so imports keep working; fix any check that relied on file names inside `dist-lib`.
   A Tailwind `@source` that points at `dist-lib` needs no change.

## 0.4.0 (2026-12-15)

### Breaking changes

- `@cvprun/twin/core` no longer exports the REST contract of one application: list paging and
  sorting, create and update inputs, upload signatures, server limits, the admin thumbnail target
  picker and the seed SQL renderer (`renderParametricSeedSql`). These belong to the host.
- The loose stored document type is now `TwinDocumentJson`. `TwinDocument` always means the strict
  parsed document, and `EMPTY_TWIN_DOCUMENT` and `TwinScenarioSpec` are the strict ones only.

### Added

- `defaultTwinNodes()` from `@cvprun/twin/core`: the nodes a new scene starts with (sky and ground).
- `createThumbnailSession()` from `@cvprun/twin`: bakes catalog thumbnails for a host that stores
  them.
- `twinChannelValueSchema` from `@cvprun/twin/core`.
- The host port guide defines the host's lifetime: the host object stays the same while mounted, one
  per scope.

### Upgrade notes

- Declare the REST contract types and schemas in your own application.
- Replace uses of the loose `TwinDocument` with `TwinDocumentJson`.
- Build your catalog seed from `builtinTwinAssets()` instead of `renderParametricSeedSql`.

## 0.3.1 (2026-12-14)

### Breaking changes

- `TwinCanvas` exposes a ref handle (`TwinCanvasHandle`: `view`, `capture()`, `immersive`) in place
  of the `onViewReady`, `onCaptureReady` and `onImmersiveReady` callbacks.
- The module-level editor store (`useTwinEditorStore`) is removed. An editor is a session:
  `createTwinEditor`, `useTwinEditor` and `useTwinEditorState`.
- Public types were renamed: `ValueEntry` is `TwinValueBindingEntry`, and the hook state and option
  types are `TwinModelImportState`, `TwinFloorplanImportState`, `SceneTreeState`, `TwinTimelineState`,
  `FloorplanImportOptions` and `FloorplanConversionOptions`.

### Added

- Entry points `@cvprun/twin/editor` and `@cvprun/twin/viewer`. Each exports its ready-made screen,
  the data hooks and the components the screen is assembled from, so a consumer can assemble a custom
  editor or viewer. The root re-exports `core`, `editor` and `viewer`.
- Components follow the controlled convention (`x`, `defaultX`, `onXChange`), with
  `useControllableState` exported from the root.
- `TwinSceneEditor` takes an `editor` session and a `hotkeys` prop, so one page can hold several
  editors.
- Pure derivations moved into `@cvprun/twin/core`: readings, status colors, node animations, value
  entries, binding summaries and placement sources.

### Upgrade notes

- Pass a `ref` to `TwinCanvas` and read `ref.current` when you act, instead of keeping the callbacks'
  values.
- Create a session with `useTwinEditor()` where you used the module store.
- If your application also uses Radix, keep every `@radix-ui/*` package on the same release so the
  internal packages install once. Two copies make menus and dialogs disagree about open layers.

## 0.2.1 (2026-12-11)

No change to the published package. The release workflow installs the browser its checks need.

## 0.2.0 (2026-12-10)

No change to the published package. First version published by the tag workflow.

## 0.1.0 (2026-12-10)

Initial release: `@cvprun/twin/core` (scene document, schemas, bindings, values, simulation,
recording format and the 113 parametric builders) and `@cvprun/twin` (`TwinViewer`, `TwinSceneEditor`,
`TwinCanvas`, the host port and the i18n bundle), with `style.css` and `theme.css`.
