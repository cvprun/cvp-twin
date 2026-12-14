import {useRef, useState, type ReactNode} from 'react';

import TwinCanvas, {type TwinCanvasHandle} from '@/canvas/TwinCanvas';
import TwinViewMenu from '@/canvas/TwinViewMenu';
import {useTwinModelUrls} from '@/canvas/useTwinModelUrls';
import {useTwinScreenMedia} from '@/canvas/useTwinScreenMedia';
import {useTwinViewHotkeys} from '@/canvas/useTwinViewHotkeys';
import type {TwinVrSettings} from '@/lib/twin/vr-settings';
import SceneHeader from '@/scene/SceneHeader';
import ScenePhaseFrame from '@/scene/ScenePhaseFrame';
import {cn} from '@/ui/cn';
import EntryDeleteDialog from '@/viewer/components/EntryDeleteDialog';
import ReplayBar from '@/viewer/components/ReplayBar';
import ScenarioDialog from '@/viewer/components/ScenarioDialog';
import TwinEnterSiteMenu from '@/viewer/components/TwinEnterSiteMenu';
import TwinImmersiveOverlay from '@/viewer/components/TwinImmersiveOverlay';
import TwinStatusOverlay from '@/viewer/components/TwinStatusOverlay';
import ValuesDrawer from '@/viewer/components/ValuesDrawer';
import ValuesPanel from '@/viewer/components/ValuesPanel';
import ViewerHeaderActions from '@/viewer/components/ViewerHeaderActions';
import ViewerNoticeBar from '@/viewer/components/ViewerNoticeBar';
import ViewerSkeleton from '@/viewer/components/ViewerSkeleton';
import {useTwinReadings} from '@/viewer/hooks/useTwinReadings';
import {useTwinRecordingSet} from '@/viewer/hooks/useTwinRecordingSet';
import {useTwinScenarioSet} from '@/viewer/hooks/useTwinScenarioSet';
import {useTwinSite} from '@/viewer/hooks/useTwinSite';
import {useTwinTimeline} from '@/viewer/hooks/useTwinTimeline';
import {useTwinValueControls} from '@/viewer/hooks/useTwinValueControls';
import {useTwinViewerCamera} from '@/viewer/hooks/useTwinViewerCamera';
import {useTwinViewerScene} from '@/viewer/hooks/useTwinViewerScene';
import {useViewerVrSettings} from '@/viewer/useViewerVrSettings';

export interface TwinViewerProps {
  /** 그릴 씬. host 의 `useScene` 이 읽는다. */
  sceneId: string;
  /** 편집기로 가는 단추. 없으면 그리지 않는다(쓰기 권한이 없을 때도 그리지 않는다). */
  onOpenEditor?(): void;
  /** 제목 줄의 앞(빵부스러기 · 뒤로 가기 등 host 의 것). */
  headerStart?: ReactNode;
  /** 제목 줄의 끝(설정 단추 등 host 의 것). */
  headerEnd?: ReactNode;
  className?: string;
  /**
   * 헤드셋의 이동 방식 설정(controlled). 주지 않으면 뷰어가 기기에 기억한다(`localStorage` 의 `cvp.twin.vr`,
   * 기본값과 다른 키만).
   */
  vrSettings?: TwinVrSettings;
  /** 손목 패널이 설정을 바꿀 때마다 바뀐 설정 전체로. */
  onVrSettingsChange?(settings: TwinVrSettings): void;
}

/**
 * 트윈 씬 뷰어 — 실시간(서버의 채널 값) · 되감기 · What-if.
 *
 * 에디터를 재사용하지 않는다. 현장에서 하루 종일 켜 두는 화면이 배치 도구
 * 전체를 내려받을 이유가 없고, 편집 짐벌이 붙어 있으면 지나가던 사람이 설비를
 * 끌어 옮길 수 있다.
 *
 * 데이터는 L2 훅이 host 포트(`TwinHostProvider`)와 잇고, 화면은 L1 조각의 조립이다. 시나리오 · 녹화 묶음이 없으면
 * 그 단추를 그리지 않는다.
 */
export default function TwinViewer({
  sceneId,
  onOpenEditor,
  headerStart,
  headerEnd,
  className,
  vrSettings,
  onVrSettingsChange,
}: TwinViewerProps) {
  const viewer = useTwinViewerScene(sceneId);
  const {scene, nodes, bindings, canAuthor, formatTime, toISOString} = viewer;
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

  if (viewer.phase !== 'ready' || !scene) {
    return (
      <ScenePhaseFrame
        phase={viewer.phase}
        skeleton={<ViewerSkeleton />}
        onRetry={viewer.retry}
        headerStart={headerStart}
        headerEnd={headerEnd}
        className={className}
      />
    );
  }

  return (
    // 받은 영역을 채운다. 부모가 높이를 준다.
    <div className={cn('flex h-full min-h-0 flex-col bg-background', className)}>
      <SceneHeader
        start={headerStart}
        title={scene.name}
        end={headerEnd}
        actions={
          <ViewerHeaderActions
            recording={recordings.recorder.recording !== null}
            sampleCount={recordings.recorder.sampleCount}
            onRecordToggle={
              recordings.enabled && canAuthor && live
                ? () => void recordings.toggle()
                : undefined
            }
            valuesOpen={valuesOpen}
            onValuesOpenChange={
              live && values.panel.entries.length > 0 ? setValuesOpen : undefined
            }
            onReplay={
              live && recordings.recordings.length > 0 ? recordings.enter : undefined
            }
            onSimulate={scenarios.enabled && live ? scenarios.enter : undefined}
            simulationBlocked={scenarios.blocked}
            onEditScenario={
              canAuthor && scenarios.selectedId ? scenarios.edit : undefined
            }
            onOpenEditor={canAuthor ? onOpenEditor : undefined}
          />
        }
      />
      <ViewerNoticeBar {...recordings.notice} />

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <TwinCanvas
            ref={canvasRef}
            className="h-full w-full"
            nodes={nodes}
            {...modelUrls}
            readOnly
            statusEmissive={statusEmissive}
            animation={animation}
            screenMedia={screenMedia}
            onSelect={setFocusedNodeId}
            activeCameraId={camera.activeCameraId}
            onActiveCameraChange={camera.setActiveCameraId}
            xr
            {...site.canvas}
            readings={readings}
            hud={timeline.hud}
          />
          {site.overlay && <TwinImmersiveOverlay {...site.overlay} />}

          {/* 1인칭 시작 · 일시정지 덮개(z-10) 위에 둔다. 포인터를 잠그기 전에도 나가기 칩을 누를 수 있다. */}
          <div className="absolute right-3 top-3 z-20 flex items-start gap-2">
            {site.immersive === null && (
              <TwinViewMenu
                nodes={nodes}
                activeCameraId={camera.activeCameraId}
                onActiveCameraChange={camera.setActiveCameraId}
                onPreset={camera.preset}
                onFit={camera.fit}
              />
            )}
            <TwinEnterSiteMenu nodes={nodes} bindings={bindings} {...site.menu} />
          </div>

          {timeline.bar && (
            <ReplayBar className="absolute bottom-3 left-3 right-3" {...timeline.bar} />
          )}

          <TwinStatusOverlay
            className="absolute left-3 top-3"
            mode={timeline.snapshot.mode}
            status={timeline.snapshot.status}
            readings={readings}
            updatedAt={timeline.updatedAt}
            issues={timeline.snapshot.issues}
            onFocusNode={setFocusedNodeId}
            formatTime={formatTime}
            toISOString={toISOString}
          />
        </div>

        <ValuesDrawer
          values={
            valuesOpen &&
            live && (
              <ValuesPanel
                {...values.panel}
                readOnly={!canAuthor}
                onFocusNode={setFocusedNodeId}
                formatTime={formatTime}
                toISOString={toISOString}
              />
            )
          }
          node={nodes.find(node => node.id === focusedNodeId)}
          readings={readings}
          onCloseNode={() => setFocusedNodeId(null)}
        />
      </div>

      <EntryDeleteDialog kind="recording" {...recordings.deletion} />
      <EntryDeleteDialog kind="scenario" {...scenarios.deletion} />
      <ScenarioDialog {...scenarios.dialog} />
    </div>
  );
}
