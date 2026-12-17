/**
 * `@cvprun/twin/editor`: 씬 편집기. 다 짠 화면(`TwinSceneEditor`, L3) · 그 화면 훅과 본문 · 편집 세션 · 데이터 훅(L2) ·
 * 화면 조각(L1)을 낸다. 캔버스 · host 포트 · 편집기와 뷰어가 함께 쓰는 틀은 루트(`@cvprun/twin`)에 있다(docs/guides/api.md).
 */

// L3: 다 짠 화면
export {
  default as TwinSceneEditor,
  type TwinSceneEditorProps,
} from '@/editor/TwinSceneEditor';

// 화면 훅과 본문: `TwinSceneEditor` 의 조립과 제목 줄 아래. 제목 줄 · 받기 전의 틀만 자기 것으로 그리는 화면이 쓴다.
export {
  useTwinSceneEditorScreen,
  type TwinSceneEditorScreen,
  type TwinSceneEditorScreenOptions,
} from '@/editor/useTwinSceneEditorScreen';
export {
  default as TwinSceneEditorBody,
  type TwinSceneEditorBodyProps,
} from '@/editor/components/TwinSceneEditorBody';

// L3 의 기본 동작: 조각으로 직접 짠 화면이 `TwinSceneEditor` 와 같은 사이드바 폭 기억 · 화면 그림 창을 쓸 때 쓴다.
export {
  useEditorSidebarWidth,
  type EditorSidebarWidthOptions,
} from '@/editor/useEditorSidebarWidth';
export {default as ManagedScreenImageLibrary} from '@/editor/ManagedScreenImageLibrary';

// 편집 세션
export {
  createTwinEditor,
  useTwinEditor,
  useTwinEditorState,
  type TwinEditor,
} from '@/editor/hooks/useTwinEditor';
export type {
  TwinEditorActions,
  TwinEditorInit,
  TwinEditorSaved,
  TwinEditorSnapshot,
  TwinEditorState,
  TwinEditorStore,
} from '@/editor/state/store';
export {TWIN_SNAP_STEPS} from '@/constants/snap';

// L2: 씬 · 저장 · 떠나기
export {
  useTwinSceneEditing,
  type TwinSceneEditing,
  type TwinSceneEditingOptions,
  type TwinSceneSaved,
} from '@/editor/hooks/useTwinSceneEditing';
export {
  useTwinLeaveGuard,
  type TwinLeaveGuard,
  type TwinLeaveGuardOptions,
} from '@/editor/hooks/useTwinLeaveGuard';
export {useTwinEditorDirty} from '@/editor/hooks/useTwinEditorDirty';
export {
  useTwinEditorHotkeys,
  type TwinEditorHotkeyOptions,
} from '@/editor/hooks/useTwinEditorHotkeys';

// L2: 놓기 · 카탈로그 · 모델
export {usePlacement, type TwinPlacement} from '@/editor/hooks/usePlacement';
export {
  useTwinAssetCatalog,
  type TwinAssetCatalog,
} from '@/editor/hooks/useTwinAssetCatalog';
export {
  useTwinModelLibrary,
  type TwinModelLibrary,
  type TwinModelLibraryOptions,
} from '@/editor/hooks/useTwinModelLibrary';

// L2: 가져오기
export {
  useEditorImports,
  type EditorImports,
  type EditorImportsOptions,
} from '@/editor/hooks/useEditorImports';
export {
  useModelImport,
  type ModelImportOptions,
  type TwinModelImportState,
} from '@/editor/hooks/useModelImport';
export {
  useFloorplanImport,
  type FloorplanConversionOptions,
  type FloorplanImportOptions,
  type TwinFloorplanImportState,
} from '@/editor/hooks/useFloorplanImport';

// L2: 화면 그림 · 데이터 연결
export {
  useScreenImageLibrary,
  type ScreenImageLibraryOptions,
  type TwinScreenImageLibrary,
} from '@/editor/hooks/useScreenImageLibrary';
export {
  useBindingScreenImages,
  type BindingScreenImageSource,
} from '@/editor/hooks/useBindingScreenImages';

// L2: 도구 · 보기 · 목록
export {
  useWallDrawingTool,
  type WallDrawingTool,
} from '@/editor/hooks/useWallDrawingTool';
export {
  useFloorplanUnderlay,
  type FloorplanUnderlay,
  type FloorplanUnderlayImage,
} from '@/editor/hooks/useFloorplanUnderlay';
export {
  useEditorCamera,
  type EditorCamera,
  type EditorCameraOptions,
} from '@/editor/hooks/useEditorCamera';
export {
  useSceneTree,
  type SceneTreeDetailsTab,
  type SceneTreeState,
} from '@/editor/hooks/useSceneTree';
export {
  useResizableSidebar,
  type ResizableSidebar,
  type ResizableSidebarOptions,
} from '@/ui/useResizableSidebar';

// L1: 목록 · 속성 · 데이터 연결
export {default as SceneTree, type SceneTreeProps} from '@/editor/components/SceneTree';
export {
  default as SceneNodeDetails,
  type SceneNodeDetailsProps,
} from '@/editor/components/SceneNodeDetails';
export {
  default as NodeDetails,
  type NodeDetailsProps,
  type NodeDetailsTab,
} from '@/editor/components/NodeDetails';
export {
  default as NodeInspector,
  type NodeInspectorProps,
} from '@/editor/components/NodeInspector';
export {
  default as BindingPanel,
  type BindingPanelProps,
} from '@/editor/components/BindingPanel';
export type {
  BindingScreenImages,
  ScreenImageLibrarySlotProps,
} from '@/editor/components/BindingTargets';

// L1: 카탈로그 · 모델 · 화면 그림 · 가져오기
export {
  default as AssetBrowser,
  type AssetBrowserProps,
  type AssetBrowserTab,
} from '@/editor/components/AssetBrowser';
export {
  default as ModelLibrary,
  type ModelLibraryProps,
} from '@/editor/components/ModelLibrary';
export {
  default as ScreenImageLibrary,
  type ScreenImageLibraryProps,
} from '@/editor/components/ScreenImageLibrary';
export {
  default as ModelImportDialog,
  type ModelImportDialogProps,
} from '@/editor/components/ModelImportDialog';
export {
  default as FloorplanImportDialog,
  type FloorplanDialogOptions,
  type FloorplanImportDialogProps,
} from '@/editor/components/FloorplanImportDialog';
export {
  default as FloorplanPreview,
  type FloorplanPreviewProps,
} from '@/editor/components/FloorplanPreview';

// L1: 머리 · 띠 · 툴바 · 틀
export {
  default as EditorHeaderActions,
  type EditorHeaderActionsProps,
} from '@/editor/components/EditorHeaderActions';
export {
  default as SaveStatusBar,
  type SaveStatusBarProps,
} from '@/editor/components/SaveStatusBar';
export {
  default as TransformToolbar,
  type TransformToolbarProps,
} from '@/editor/components/TransformToolbar';
export {
  default as SceneToolbar,
  type SceneToolbarProps,
} from '@/editor/components/SceneToolbar';
export {
  default as SelectionToolbar,
  type SelectionToolbarProps,
} from '@/editor/components/SelectionToolbar';
export {
  default as ToolButton,
  type ToolButtonProps,
} from '@/editor/components/ToolButton';
export {
  default as WallDrawingBar,
  type WallDrawingBarProps,
} from '@/editor/components/WallDrawingBar';
export {
  default as UnderlayFileInput,
  type UnderlayFileInputProps,
} from '@/editor/components/UnderlayFileInput';
export {
  default as LeaveConfirmDialog,
  type LeaveConfirmDialogProps,
} from '@/editor/components/LeaveConfirmDialog';
export {
  default as EditorSidebar,
  type EditorSidebarProps,
} from '@/editor/components/EditorSidebar';
export {
  default as EditorSkeleton,
  type EditorSkeletonProps,
} from '@/editor/components/EditorSkeleton';
