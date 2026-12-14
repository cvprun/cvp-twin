/** `@cvprun/twin`: 캔버스 · 뷰어 · 씬 편집기 · host 포트(docs/guides/api.md). `core` 의 것을 다시 낸다. */
export * from '@/core';

// 낮은 수준의 3D 캔버스(문서의 노드를 그린다).
export {
  default as TwinCanvas,
  type TwinCanvasHandle,
  type TwinCanvasProps,
  type TwinImmersiveApi,
  type TwinViewApi,
  type TwinXrSession,
} from '@/canvas/TwinCanvas';

// 화면.
export {default as TwinViewer, type TwinViewerProps} from '@/viewer/TwinViewer';
export type {TwinVrSettings} from '@/lib/twin/vr-settings';
export {
  default as TwinSceneEditor,
  type TwinSceneEditorProps,
} from '@/editor/TwinSceneEditor';
export type {TwinSceneSaved} from '@/editor/hooks/useTwinSceneEditing';

// host 포트(docs/guides/host-port.md).
export {
  default as TwinHostProvider,
  type TwinHostProviderProps,
} from '@/host/HostProvider';
export type {
  HostMutation,
  HostQuery,
  TwinDateTimeFormat,
  TwinHost,
  TwinImportModelInput,
  TwinListQuery,
  TwinModelsFeature,
  TwinRecordingsFeature,
  TwinSaveDocumentInput,
  TwinScenariosFeature,
  TwinSceneQuery,
  TwinScreenImagesFeature,
  TwinThumbnailFeature,
  TwinUploadScreenImageInput,
  TwinValuesData,
  TwinValuesPatch,
  TwinValuesQuery,
  TwinValuesWriter,
} from '@/host/host';

// host 가 파일을 받을 때 쓰는 검사(가져오기 대화상자와 같은 판정).
export {
  inspectGlb,
  modelImportOf,
  type GlbInspection,
  type GlbRejectReason,
  type GlbWarning,
  type TwinModelImport,
} from '@/lib/twin/model-import';
export {
  inspectScreenImage,
  type ScreenImageInspection,
  type ScreenImageRejection,
} from '@/lib/twin/screen-image-file';

// 선택 묶음의 있고 없음(host 가 준 묶음).
export {type TwinHostFeatures} from '@/host/hooks';

// 편집 세션과 순수 훅.
export {
  createTwinEditor,
  useTwinEditor,
  useTwinEditorState,
  type TwinEditor,
} from '@/editor/hooks/useTwinEditor';
export type {
  TwinEditorActions,
  TwinEditorInit,
  TwinEditorSnapshot,
  TwinEditorStore,
} from '@/editor/state/store';
export {useTwinSimulation} from '@/viewer/hooks/useTwinSimulation';

// 문구 묶음(host 가 i18next 에 등록한다).
export {twinI18n} from '@/i18n/resources';
