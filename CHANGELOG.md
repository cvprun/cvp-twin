# Changelog

Changes to `@cvprun/twin` that a consumer of the package can see, newest first. Only published
versions are listed. Each version has the sections that apply: breaking changes, additions, fixes and
what to do when upgrading.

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
