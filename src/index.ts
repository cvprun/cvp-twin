/** `@cvprun/twin`: 캔버스 · 뷰어 · 씬 편집기 · host 포트(docs/guides/api.md). `core` 의 것을 다시 낸다. */
export * from '@/core';

// 낮은 수준의 3D 캔버스(문서의 노드를 그린다).
export {
  default as TwinCanvas,
  type TwinCanvasProps,
  type TwinImmersiveApi,
  type TwinNodeAnimation,
  type TwinViewApi,
  type TwinXrSession,
} from '@/components/TwinCanvas';

// 화면.
export {default as TwinViewer, type TwinViewerProps} from '@/TwinViewer';
export {default as TwinSceneEditor, type TwinSceneEditorProps} from '@/TwinSceneEditor';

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

// 선택 묶음의 있고 없음(host 가 준 묶음).
export {type TwinHostFeatures} from '@/host/hooks';

// 편집기 상태와 순수 훅.
export {useTwinEditorStore} from '@/store/twin-editor';
export {useTwinSimulation} from '@/hooks/useTwinSimulation';

// 문구 묶음(host 가 i18next 에 등록한다).
export {twinI18n} from '@/i18n/resources';
