/**
 * `@cvprun/twin/viewer`: 뷰어. 다 짠 화면(`TwinViewer`, L3) · 그 조립을 가른 화면 훅과 본문 · 데이터 훅(L2) · 화면
 * 조각(L1)을 낸다. 캔버스 · host 포트 · 편집기와 뷰어가 함께 쓰는 틀은 루트(`@cvprun/twin`)에 있다
 * (docs/guides/api.md).
 */

// L3: 다 짠 화면
export {default as TwinViewer, type TwinViewerProps} from '@/viewer/TwinViewer';
export {TWIN_VR_DEFAULTS, type TwinVrSettings} from '@/lib/twin/vr-settings';

// L3 를 가른 것: 제목 줄과 씬을 받기 전의 틀만 자기 것으로 그리는 화면이 쓴다. 화면 훅이 조립하고 본문이 그린다.
export {
  useTwinViewerScreen,
  type TwinViewerScreen,
  type TwinViewerScreenOptions,
} from '@/viewer/useTwinViewerScreen';
export {
  default as TwinViewerBody,
  type TwinViewerBodyProps,
} from '@/viewer/components/TwinViewerBody';

// L3 의 기본 동작: 조각으로 직접 짠 화면이 `TwinViewer` 와 같이 기기에 설정을 남길 때 쓴다.
export {
  useViewerVrSettings,
  type ViewerVrSettings,
  type ViewerVrSettingsOptions,
} from '@/viewer/useViewerVrSettings';

// L2: 씬 · 값
export {
  useTwinViewerScene,
  type TwinViewerScene,
} from '@/viewer/hooks/useTwinViewerScene';
export {
  useTwinValueControls,
  type TwinValueControls,
  type TwinValueControlsOptions,
  type TwinValuesPanelState,
} from '@/viewer/hooks/useTwinValueControls';
export {useTwinLiveData, type TwinLiveData} from '@/viewer/hooks/useTwinLiveData';
export {
  useTwinTimeline,
  type TwinTimelineInput,
  type TwinTimelineSet,
  type TwinTimelineSource,
  type TwinTimelineState,
} from '@/viewer/hooks/useTwinTimeline';
export {
  useTwinReadings,
  type TwinReadings,
  type TwinReadingsSource,
} from '@/viewer/hooks/useTwinReadings';

// L2: 각본 · 녹화 · 지우기
export {
  useTwinScenarioSet,
  type TwinScenarioDialogState,
  type TwinScenarioSet,
  type TwinScenarioSetOptions,
} from '@/viewer/hooks/useTwinScenarioSet';
export {
  useTwinRecordingSet,
  type TwinNoticeState,
  type TwinRecordingSet,
  type TwinRecordingSetOptions,
} from '@/viewer/hooks/useTwinRecordingSet';
export {
  useEntryDeletion,
  type TwinEntry,
  type TwinEntryDeletion,
  type TwinEntryDeletionFlow,
} from '@/viewer/hooks/useEntryDeletion';
export type {TwinPlaybackBar, TwinPlaybackItem} from '@/viewer/hooks/playback-bar';
export {
  useTwinSimulation,
  type TwinSimulationControls,
} from '@/viewer/hooks/useTwinSimulation';
export {useTwinReplay, type TwinReplayControls} from '@/viewer/hooks/useTwinReplay';
export {useTwinRecorder, type TwinRecorderState} from '@/viewer/hooks/useTwinRecorder';

// L2: 보기 · 현장 몰입
export {
  useTwinViewerCamera,
  type TwinViewerCamera,
} from '@/viewer/hooks/useTwinViewerCamera';
export {
  useTwinSite,
  type TwinSite,
  type TwinSiteCanvasState,
  type TwinSiteMenuState,
  type TwinSiteOptions,
  type TwinSiteOverlayState,
} from '@/viewer/hooks/useTwinSite';

// L1: 값 · 상태
export {
  default as ValuesPanel,
  type ValuesPanelProps,
} from '@/viewer/components/ValuesPanel';
export {
  default as ValuesDrawer,
  type ValuesDrawerProps,
} from '@/viewer/components/ValuesDrawer';
export {
  default as TwinStatusOverlay,
  type TwinStatusOverlayProps,
} from '@/viewer/components/TwinStatusOverlay';

// L1: 각본 · 녹화
export {
  default as ReplayBar,
  type ReplayBarProps,
  type ReplayItem,
} from '@/viewer/components/ReplayBar';
export {
  default as ScenarioDialog,
  type ScenarioDialogProps,
} from '@/viewer/components/ScenarioDialog';
export {
  default as EntryDeleteDialog,
  type EntryDeleteDialogProps,
} from '@/viewer/components/EntryDeleteDialog';

// L1: 현장 몰입
export {
  default as TwinEnterSiteMenu,
  type TwinEnterSiteMenuProps,
} from '@/viewer/components/TwinEnterSiteMenu';
export {
  default as TwinImmersiveOverlay,
  type TwinImmersiveOverlayProps,
} from '@/viewer/components/TwinImmersiveOverlay';

// L1: 머리 · 띠 · 틀
export {
  default as ViewerHeaderActions,
  type ViewerHeaderActionsProps,
} from '@/viewer/components/ViewerHeaderActions';
export {
  default as ViewerNoticeBar,
  type ViewerNoticeBarProps,
} from '@/viewer/components/ViewerNoticeBar';
export {default as ViewerSkeleton} from '@/viewer/components/ViewerSkeleton';
