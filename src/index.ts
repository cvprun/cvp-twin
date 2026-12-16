/**
 * `@cvprun/twin`: `core` · `editor` · `viewer` 의 것을 모두 다시 내고, 둘이 함께 쓰는 캔버스 · 틀 · host 포트 · 파일
 * 검사 · 문구 묶음을 더한다(docs/guides/api.md).
 */
export * from '@/core';
export * from '@/editor';
export * from '@/viewer';

// 캔버스(문서의 노드를 그린다, L1)와 그 데이터 훅(L2).
export {
  default as TwinCanvas,
  type TwinCanvasComponent,
  type TwinCanvasHandle,
  type TwinCanvasProps,
  type TwinImmersiveApi,
  type TwinViewApi,
  type TwinXrSession,
} from '@/canvas/TwinCanvas';
export {default as TwinViewMenu, type TwinViewMenuProps} from '@/canvas/TwinViewMenu';
export type {PresetAxis} from '@/lib/twin/view-presets';
export type {TwinScreenMedia} from '@/lib/twin/screen-media';
export {useTwinModelUrls, type TwinModelUrls} from '@/canvas/useTwinModelUrls';
export {useTwinScreenMedia} from '@/canvas/useTwinScreenMedia';
export {
  useTwinViewHotkeys,
  type TwinViewHotkeyHandlers,
} from '@/canvas/useTwinViewHotkeys';

// 편집기 · 뷰어가 함께 쓰는 틀: 제목 줄 · 불러오는 중 · 실패 · 없음(L1)과 씬 받기(L2).
export {default as SceneHeader, type SceneHeaderProps} from '@/scene/SceneHeader';
export {
  default as ScenePhaseFrame,
  type ScenePhaseFrameProps,
} from '@/scene/ScenePhaseFrame';
export {useScenePhase, type ScenePhase} from '@/scene/useScenePhase';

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
  TwinHostLimits,
  TwinImportModelInput,
  TwinListOptions,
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
  TwinValuesWriteOutcome,
} from '@/host/host';
export {useFormatDateTime, useHostFeatures, type TwinHostFeatures} from '@/host/hooks';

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

// 카탈로그 썸네일 굽기(host 포트의 썸네일 1단을 구워 둘 때. three 를 `import()` 로 받는다).
export {
  createThumbnailSession,
  type ThumbnailSession,
} from '@/lib/twin/asset-thumbnail';

// controlled 와 uncontrolled 를 함께 받는 상태(L1 조각의 `x` · `defaultX` · `onXChange`).
export {
  useControllableState,
  type ControllableStateOptions,
} from '@/ui/useControllableState';

// 문구 묶음(host 가 i18next 에 등록한다).
export {twinI18n} from '@/i18n/resources';
