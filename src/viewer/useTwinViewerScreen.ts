import {useRef, useState} from 'react';

import type {TwinCanvasHandle} from '@/canvas/TwinCanvas';
import {useTwinModelUrls} from '@/canvas/useTwinModelUrls';
import {useTwinScreenMedia} from '@/canvas/useTwinScreenMedia';
import {useTwinViewHotkeys} from '@/canvas/useTwinViewHotkeys';
import type {TwinVrSettings} from '@/lib/twin/vr-settings';
import type {QueryViewPhase} from '@/lib/view-phase';
import type {TwinViewerBodyProps} from '@/viewer/components/TwinViewerBody';
import type {ViewerHeaderActionsProps} from '@/viewer/components/ViewerHeaderActions';
import {useTwinReadings} from '@/viewer/hooks/useTwinReadings';
import {useTwinRecordingSet} from '@/viewer/hooks/useTwinRecordingSet';
import {useTwinScenarioSet} from '@/viewer/hooks/useTwinScenarioSet';
import {useTwinSite} from '@/viewer/hooks/useTwinSite';
import {useTwinTimeline} from '@/viewer/hooks/useTwinTimeline';
import {useTwinValueControls} from '@/viewer/hooks/useTwinValueControls';
import {useTwinViewerCamera} from '@/viewer/hooks/useTwinViewerCamera';
import {useTwinViewerScene} from '@/viewer/hooks/useTwinViewerScene';
import {useViewerVrSettings} from '@/viewer/useViewerVrSettings';
import type {TwinSceneDetail} from '@/types/twin';

export interface TwinViewerScreenOptions {
  /** 편집기로 가는 단추. 없으면 그리지 않는다(쓰기 권한이 없을 때도 그리지 않는다). */
  onOpenEditor?(): void;
  /**
   * 헤드셋의 이동 방식 설정(controlled). 주지 않으면 뷰어가 기기에 기억한다(`localStorage` 의 `cvp.twin.vr`,
   * 기본값과 다른 키만).
   */
  vrSettings?: TwinVrSettings;
  /** 손목 패널이 설정을 바꿀 때마다 바뀐 설정 전체로. */
  onVrSettingsChange?(settings: TwinVrSettings): void;
}

/** 뷰어 화면 하나의 상태. 틀(제목 줄 · 받기 전의 화면)은 부르는 쪽이 그리고 나머지는 펼쳐 넘긴다. */
export interface TwinViewerScreen {
  /** 씬 받기의 단계. `ready` 가 아니면 본문을 그리지 않는다. */
  phase: QueryViewPhase;
  /** 받은 씬. `null` 이면 조회는 끝났는데 씬이 없다. */
  scene: TwinSceneDetail | null | undefined;
  /** 씬을 다시 받는다(받기 실패 뒤). */
  retry: () => void;
  /** 쓸 수 있는가(host 의 `useWritable`). */
  canAuthor: boolean;
  /** 제목 줄의 단추. `<ViewerHeaderActions {...screen.header} />`. */
  header: ViewerHeaderActionsProps;
  /** 본문. `<TwinViewerBody {...screen.body} />`. */
  body: TwinViewerBodyProps;
}

/**
 * 뷰어 화면의 조립 — `TwinViewer` 가 하는 일에서 그리기를 뺀 것이다. L2 훅을 차례로 잇고 조각마다 넘길 값을
 * 계산해 돌려준다. 자기 제목 줄과 틀을 쓰는 화면은 이 훅과 `TwinViewerBody` 로 `TwinViewer` 와 같은 화면을 낸다.
 *
 * ```tsx
 * const screen = useTwinViewerScreen(sceneId, {onOpenEditor});
 * if (screen.phase !== 'ready' || !screen.scene) {
 *   return <MyFrame phase={screen.phase} onRetry={screen.retry} />;
 * }
 * return (
 *   <div className="flex h-full min-h-0 flex-col">
 *     <MyHeader title={screen.scene.name} actions={<ViewerHeaderActions {...screen.header} />} />
 *     <TwinViewerBody {...screen.body} />
 *   </div>
 * );
 * ```
 *
 * 씬을 받기 전에도 훅은 모두 불린다(빈 씬으로 돈다). `TwinHostProvider` 안에서 부른다.
 */
export function useTwinViewerScreen(
  sceneId: string,
  {onOpenEditor, vrSettings, onVrSettingsChange}: TwinViewerScreenOptions = {}
): TwinViewerScreen {
  const viewer = useTwinViewerScene(sceneId);
  const {nodes, bindings, canAuthor, formatTime, toISOString} = viewer;
  // 서버의 채널 값. 각본 · 되감기 중에도 계속 받는다 — 기록이 라이브 값을 적는다.
  const values = useTwinValueControls(sceneId, {nodes, bindings});
  const recordings = useTwinRecordingSet(sceneId, {
    values: values.live.values,
    canAuthor,
  });
  const scenarios = useTwinScenarioSet(sceneId, {bindings, canAuthor});
  // 기록 · 각본을 고르면 그 제공자가 라이브를 대신한다 — 나머지는 값이 어디서 왔는지 모른 채 같은 방식으로 그린다.
  const timeline = useTwinTimeline({live: values.live, recordings, scenarios});
  const {readings, statusEmissive, animation} = useTwinReadings(nodes, bindings, {
    values: timeline.snapshot.values,
    staleKeys: timeline.staleKeys,
  });
  // 화면 노드에 거는 이미지. 값이 아니라 텍스처라 제공자 계약 밖에서 따로 푼다.
  const screenMedia = useTwinScreenMedia(bindings);
  const modelUrls = useTwinModelUrls();
  // 캔버스의 핸들. 보기가 시점을 옮기고 현장 몰입이 리그를 부른다.
  const canvasRef = useRef<TwinCanvasHandle | null>(null);
  const camera = useTwinViewerCamera(nodes, canvasRef);
  // 헤드셋 설정을 받지 않으면 기기에 기억한다(D9).
  const vr = useViewerVrSettings({vrSettings, onVrSettingsChange});
  // 현장에 들어가면 카메라 뷰를 놓는다. 보기 단축키는 몰입 중에 끈다.
  const site = useTwinSite({
    nodes,
    bindings,
    canvasRef,
    onEnter: () => camera.setActiveCameraId(null),
    ...vr,
  });
  useTwinViewHotkeys(site.immersive === null, camera.hotkeys);

  // 값 패널은 실시간에서만 연다 — 되감기 · What-if 의 값은 조작 대상이 아니다.
  const [valuesOpen, setValuesOpen] = useState(false);
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const live = timeline.source === 'live';

  return {
    phase: viewer.phase,
    scene: viewer.scene,
    retry: viewer.retry,
    canAuthor,
    header: {
      recording: recordings.recorder.recording !== null,
      sampleCount: recordings.recorder.sampleCount,
      onRecordToggle:
        recordings.enabled && canAuthor && live
          ? () => void recordings.toggle()
          : undefined,
      valuesOpen,
      onValuesOpenChange:
        live && values.panel.entries.length > 0 ? setValuesOpen : undefined,
      onReplay: live && recordings.recordings.length > 0 ? recordings.enter : undefined,
      onSimulate: scenarios.enabled && live ? scenarios.enter : undefined,
      simulationBlocked: scenarios.blocked,
      onEditScenario: canAuthor && scenarios.selectedId ? scenarios.edit : undefined,
      onOpenEditor: canAuthor ? onOpenEditor : undefined,
    },
    body: {
      notice: recordings.notice,
      canvasRef,
      // 뒤의 값이 앞의 값을 덮는다. `TwinViewer` 가 캔버스에 넘기던 차례 그대로다.
      canvas: {
        nodes,
        ...modelUrls,
        readOnly: true,
        statusEmissive,
        animation,
        screenMedia,
        onSelect: setFocusedNodeId,
        activeCameraId: camera.activeCameraId,
        onActiveCameraChange: camera.setActiveCameraId,
        xr: true,
        ...site.canvas,
        readings,
        hud: timeline.hud,
      },
      immersiveOverlay: site.overlay,
      viewMenu:
        site.immersive === null
          ? {
              nodes,
              activeCameraId: camera.activeCameraId,
              onActiveCameraChange: camera.setActiveCameraId,
              onPreset: camera.preset,
              onFit: camera.fit,
            }
          : null,
      enterSiteMenu: {nodes, bindings, ...site.menu},
      replayBar: timeline.bar,
      statusOverlay: {
        mode: timeline.snapshot.mode,
        status: timeline.snapshot.status,
        readings,
        updatedAt: timeline.updatedAt,
        issues: timeline.snapshot.issues,
        onFocusNode: setFocusedNodeId,
        formatTime,
        toISOString,
      },
      valuesPanel:
        valuesOpen && live
          ? {
              ...values.panel,
              readOnly: !canAuthor,
              onFocusNode: setFocusedNodeId,
              formatTime,
              toISOString,
            }
          : null,
      drawer: {
        node: nodes.find(node => node.id === focusedNodeId),
        readings,
        onCloseNode: () => setFocusedNodeId(null),
      },
      recordingDeletion: recordings.deletion,
      scenarioDeletion: scenarios.deletion,
      scenarioDialog: scenarios.dialog,
    },
  };
}
