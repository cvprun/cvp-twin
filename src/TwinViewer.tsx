import {useCallback, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';

import {
  Box,
  Circle,
  FlaskConical,
  History,
  Pencil,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import TwinCanvas, {
  type TwinImmersiveApi,
  type TwinViewApi,
  type TwinXrSession,
} from '@/components/TwinCanvas';
import TwinEnterSiteMenu from '@/components/TwinEnterSiteMenu';
import TwinImmersiveOverlay from '@/components/TwinImmersiveOverlay';
import TwinStatusOverlay, {type TwinNodeReading} from '@/components/TwinStatusOverlay';
import TwinViewMenu from '@/components/TwinViewMenu';
import ReplayBar from '@/components/viewer/ReplayBar';
import ScenarioDialog from '@/components/viewer/ScenarioDialog';
import ValuesPanel, {type ValueEntry} from '@/components/viewer/ValuesPanel';
import {useTwinLiveData} from '@/hooks/useTwinLiveData';
import {useTwinRecorder} from '@/hooks/useTwinRecorder';
import {useTwinReplay} from '@/hooks/useTwinReplay';
import {useTwinScreenMedia} from '@/hooks/useTwinScreenMedia';
import {useTwinSimulation} from '@/hooks/useTwinSimulation';
import {useTwinViewHotkeys} from '@/hooks/useTwinViewHotkeys';
import {
  useCreateRecording,
  useCreateScenario,
  useDeleteRecording,
  useDeleteScenario,
  useHostFeatures,
  useHostFunctions,
  useRecordings,
  useScenarios,
  useScene,
  useUpdateScenario,
  useWritable,
  useWriteValues,
} from '@/host/hooks';
import {twinNs} from '@/i18n/useTwinI18n';
import {
  flowSpeed,
  hasTravelInput,
  paramOverrides,
  travelOffset,
  type AnimInput,
} from '@/lib/twin/animation';
import {
  STATUS_COLORS,
  evaluateBinding,
  parseDisplayRules,
  worstStatus,
  type TwinStatus,
} from '@/lib/twin/binding';
import {parseTwinDocument} from '@/lib/twin/document';
import {
  avatarCandidates,
  hasTravelBinding,
  type TwinImmersiveState,
} from '@/lib/twin/immersive';
import {valueKey} from '@/lib/twin/provider';
import {isMediaBinding} from '@/lib/twin/screen-media';
import {nextCameraId} from '@/lib/twin/view-camera';
import type {PresetAxis} from '@/lib/twin/view-presets';
import {
  loadTwinVrSettings,
  saveTwinVrSettings,
  type TwinVrSettings,
} from '@/lib/twin/vr-settings';
import type {ImmersiveHud, TwinPanelLabels} from '@/lib/twin/xr-panel';
import {resolveQueryPhase} from '@/lib/view-phase';
import {isImmersiveVrSupported, requestImmersiveSession} from '@/lib/xr/session';
import type {TwinScenarioCreateInput} from '@/schemas/twin';
import BusyRegion from '@/ui/BusyRegion';
import {Button} from '@/ui/button';
import {cn} from '@/ui/cn';
import DeleteFileDialog from '@/ui/DeleteFileDialog';
import Hint from '@/ui/Hint';
import LoadErrorPanel from '@/ui/LoadErrorPanel';
import ShimmerBlock from '@/ui/ShimmerBlock';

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
}

/** 제목 줄. 앞 · 씬 이름 · 화면의 단추 · 끝의 순서다. 이름이 없으면(불러오는 중) 골격을 둔다. */
function ViewerHeader({
  start,
  title,
  actions,
  end,
}: {
  start?: ReactNode;
  title?: string;
  actions?: ReactNode;
  end?: ReactNode;
}) {
  return (
    <header className="flex min-h-12 items-center gap-3 border-b px-4 py-2">
      {start}
      <h1 className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold">
        <Box className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        {title === undefined ? (
          <ShimmerBlock className="h-4 w-40 rounded" />
        ) : (
          <span className="truncate">{title}</span>
        )}
      </h1>
      {actions}
      {end}
    </header>
  );
}

/** 상태색을 three 가 쓰는 정수 hex 로. 0 은 "발광 없음"이다. */
const EMISSIVE: Record<TwinStatus, number> = {
  ok: 0x16a34a,
  warn: 0xf59e0b,
  alarm: 0xef4444,
  unknown: 0x000000,
};

/**
 * 트윈 씬 뷰어 — 실시간(서버의 채널 값) · 되감기 · What-if.
 *
 * 에디터를 재사용하지 않는다. 현장에서 하루 종일 켜 두는 화면이 배치 도구
 * 전체를 내려받을 이유가 없고, 편집 짐벌이 붙어 있으면 지나가던 사람이 설비를
 * 끌어 옮길 수 있다.
 *
 * 데이터는 host 포트(`TwinHostProvider`)로 받는다. 시나리오 · 녹화 묶음이 없으면 그 단추를 그리지 않는다.
 */
export default function TwinViewer({
  sceneId,
  onOpenEditor,
  headerStart,
  headerEnd,
  className,
}: TwinViewerProps) {
  const {t} = useTranslation(twinNs);
  const features = useHostFeatures();
  const {assetModelUrl, modelContentUrl, errorText} = useHostFunctions();

  // 기록 · 각본 · 값 쓰기 · 편집은 쓸 수 있을 때만이다. 쓸 수 없으면 값 패널을 보기만 한다.
  const canAuthor = useWritable(sceneId);

  const sceneQuery = useScene(sceneId);
  const {data: scene} = sceneQuery;
  // 받기 전 · 실패는 "없는 씬" 이 아니다. 성공한 null 만 없음이다.
  const scenePhase = resolveQueryPhase({
    isLoading: sceneQuery.isLoading,
    isError: sceneQuery.isError,
    hasData: scene !== undefined,
  });
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);

  const nodes = useMemo(
    () => (scene ? parseTwinDocument(scene.document) : []),
    [scene]
  );
  const bindings = useMemo(() => scene?.bindings ?? [], [scene]);

  // 서버의 채널 값. 각본 · 되감기 중에도 계속 받는다 — 기록이 라이브 값을 올린다.
  const live = useTwinLiveData(sceneId, bindings);
  const writer = useWriteValues(sceneId);
  // 화면 노드에 거는 이미지. 값이 아니라 텍스처라 제공자 계약 밖에서 따로 푼다.
  const screenMedia = useTwinScreenMedia(bindings);

  // 되감기. 기록을 고르면 그 제공자가 라이브를 대신한다 — 뷰어의 나머지는
  // 값이 어디서 왔는지 모른 채 같은 방식으로 그린다.
  const {data: recordings} = useRecordings(sceneId);
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const selectedRecording =
    recordings?.find(recording => recording.id === recordingId) ?? null;
  const replay = useTwinReplay(selectedRecording);

  // What-if. 각본을 고르면 계산된 값이 라이브를 대신한다 — 되감기와 컨트롤이
  // 똑같은 이유는 둘 다 "시각 t 의 값"을 내놓는 타임라인이기 때문이다.
  const {data: scenarios} = useScenarios(sceneId);
  // 각본이 건드릴 수 있는 채널 — 값을 읽는 바인딩뿐이다(화면 이미지는 값이 없다).
  const scenarioKeys = useMemo(
    () =>
      bindings
        .filter(binding => !isMediaBinding(binding.kind))
        .map(binding => valueKey(binding.nodeId, binding.slot)),
    [bindings]
  );
  const [scenarioId, setScenarioId] = useState<string | null>(null);
  const selectedScenario =
    scenarios?.find(scenario => scenario.id === scenarioId) ?? null;
  const simulation = useTwinSimulation(selectedScenario);

  /** What-if 를 열 수 없는 이유. 없으면 열 수 있다. */
  const simulationBlocked =
    scenarioKeys.length === 0
      ? t('simulation.noBindings')
      : !canAuthor && (scenarios?.length ?? 0) === 0
        ? t('simulation.noScenarios')
        : undefined;
  const createScenario = useCreateScenario(sceneId);
  const deleteScenario = useDeleteScenario(sceneId);
  const updateScenario = useUpdateScenario(sceneId);
  const [scenarioDialog, setScenarioDialog] = useState<'new' | 'edit' | null>(null);

  // 한 번에 한 모드다. 라이브 값과 가상 값이 섞이면 화면이 무엇을 말하는지
  // 아무도 확신할 수 없게 된다.
  const provider = scenarioId ? simulation : recordingId ? replay : live;

  // 기록은 라이브 값만 적는다. 되감기나 가상 값을 적으면 기록이 무엇이었는지
  // 되짚을 수 없는 물건이 된다.
  const createRecording = useCreateRecording(sceneId);
  const deleteRecording = useDeleteRecording(sceneId);
  /** 지울 기록 · 각본. host 가 기록 수를 제한하면 비울 길이 필요하다. */
  const [deleting, setDeleting] = useState<{
    kind: 'recording' | 'scenario';
    id: string;
    name: string;
  } | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const confirmDelete = async () => {
    if (!deleting) {
      return;
    }
    setDeleteError(null);
    try {
      if (deleting.kind === 'recording') {
        await deleteRecording.mutateAsync(deleting.id);
        setRecordingId(null);
      } else {
        await deleteScenario.mutateAsync(deleting.id);
        setScenarioId(null);
      }
      setDeleting(null);
    } catch (error) {
      setDeleteError(errorText(error));
    }
  };
  const recorder = useTwinRecorder(live.values);
  const timeline = scenarioId ? simulation : replay;

  // 값 패널. 실시간에서만 연다 — 되감기 · What-if 의 값은 조작 대상이 아니다.
  const [valuesOpen, setValuesOpen] = useState(false);
  const valueEntries = useMemo<ValueEntry[]>(() => {
    const names = new Map(nodes.map(node => [node.id, node.name]));
    return bindings.flatMap(binding =>
      binding.kind === 'value'
        ? [
            {
              key: valueKey(binding.nodeId, binding.slot),
              channel: binding.key,
              nodeId: binding.nodeId,
              nodeName: names.get(binding.nodeId) ?? binding.nodeId,
              slot: binding.slot,
              target: binding.target,
            },
          ]
        : []
    );
  }, [bindings, nodes]);
  /** 받은 값이 있는 채널을 모두 처음 값으로 되돌린다. */
  const resetValues = () => {
    const touched = valueEntries.filter(entry => live.channels[entry.channel]?.at);
    if (touched.length > 0) {
      writer.write(Object.fromEntries(touched.map(entry => [entry.channel, null])));
    }
  };
  const writeProblem = writer.error
    ? t('values.writeFailed', {message: errorText(writer.error)})
    : writer.rejected.length > 0
      ? t('values.rejected', {keys: writer.rejected.map(item => item.key).join(', ')})
      : null;
  /**
   * 화면 위 알림 띠. 기록을 시작하지 못한 이유를 그 자리에 둔다(뷰어는 토스트를 띄우지 않는다). 기록 세그먼트를
   * 올리지 못한 것도 여기에 보인다. 값 쓰기의 실패는 쓰는 자리인 값 패널이 보인다.
   */
  const [notice, setNotice] = useState<string | null>(null);

  /** 바인딩마다 규칙을 적용한 읽기. 뷰어의 모든 표시가 여기서 갈린다. */
  const readings = useMemo<TwinNodeReading[]>(() => {
    const byId = new Map(nodes.map(node => [node.id, node]));
    // 화면 이미지 바인딩은 값이 없다. 읽기로 세면 '—' 가 상태 목록에 남는다.
    return bindings
      .filter(binding => !isMediaBinding(binding.kind))
      .map(binding => {
        const key = valueKey(binding.nodeId, binding.slot);
        const reading = evaluateBinding(
          provider.values[key],
          parseDisplayRules(binding.rules)
        );
        // 끊긴 채널은 마지막 값을 그리되 상태는 모름(회색)이다(D16). 되감기 · What-if 의 값은 끊기지 않는다.
        const stale = provider === live && live.staleKeys.has(key);
        return {
          nodeId: binding.nodeId,
          nodeName: byId.get(binding.nodeId)?.name ?? binding.nodeId,
          slot: binding.slot,
          status: stale ? ('unknown' as const) : reading.status,
          label: reading.label,
          ...(stale ? {stale} : {}),
        };
      });
  }, [bindings, nodes, provider, live]);

  /** 노드 하나의 상태는 그 노드가 문 채널 중 가장 나쁜 것이다. */
  const statusEmissive = useMemo(() => {
    const byNode = new Map<string, TwinStatus[]>();
    for (const reading of readings) {
      const list = byNode.get(reading.nodeId) ?? [];
      list.push(reading.status);
      byNode.set(reading.nodeId, list);
    }
    const out: Record<string, number> = {};
    for (const [nodeId, statuses] of byNode) {
      out[nodeId] = EMISSIVE[worstStatus(statuses)];
    }
    return out;
  }, [readings]);

  /**
   * 노드마다의 움직임. 값이 바뀔 때만 다시 계산하고, 시간이 굴리는 부분(흐름
   * 표시자)은 캔버스의 프레임 루프가 맡는다 — 여기서 프레임마다 상태를 갱신하면
   * React 가 초당 60번 씬 전체를 다시 조정한다.
   */
  const animation = useMemo(() => {
    const inputsByNode = new Map<string, AnimInput[]>();
    for (const binding of bindings) {
      const rules = parseDisplayRules(binding.rules);
      const list = inputsByNode.get(binding.nodeId) ?? [];
      list.push({
        slot: binding.slot,
        value: provider.values[valueKey(binding.nodeId, binding.slot)] ?? null,
        min: rules.min,
        max: rules.max,
      });
      inputsByNode.set(binding.nodeId, list);
    }

    const out: Record<
      string,
      {
        params?: Record<string, number | boolean | string>;
        flow?: number;
        travel?: number;
      }
    > = {};
    for (const node of nodes) {
      const inputs = inputsByNode.get(node.id) ?? [];
      if (inputs.length === 0) {
        continue;
      }
      const params = paramOverrides(node, inputs) ?? undefined;
      const flow = flowSpeed(inputs, node);
      const travel = travelOffset(inputs, node);
      // `travel` 을 물린 노드는 값이 0 이어도 기록을 남긴다. 캔버스는 "기록이 없다"
      // 를 순찰(`patrol`)을 돌려도 좋다는 뜻으로 읽으므로, 멈춰 선 AGV(값 0)와
      // 아직 아무것도 물리지 않은 AGV 가 갈려야 한다.
      const wired = hasTravelInput(inputs, node);
      if (params || flow !== 0 || travel !== 0 || wired) {
        out[node.id] = {params, flow, travel: wired ? travel : undefined};
      }
    }
    return out;
  }, [bindings, nodes, provider.values]);

  const handleSelect = useCallback((id: string | null) => {
    setFocusedNodeId(id);
  }, []);

  // View. 활성 카메라는 페이지 상태다 — 씬을 떠나면 사라지고, 캔버스는 따라가기만 한다.
  const [requestedCameraId, setActiveCameraId] = useState<string | null>(null);
  // 문서가 갈려 카메라가 사라지면 그 시점도 놓는다 — 파생값이라 효과 없이 즉시 null 이다.
  const activeCameraId =
    requestedCameraId && nodes.some(node => node.id === requestedCameraId)
      ? requestedCameraId
      : null;
  const viewApiRef = useRef<TwinViewApi | null>(null);
  const handleViewReady = useCallback((api: TwinViewApi | null) => {
    viewApiRef.current = api;
  }, []);
  const handlePreset = useCallback((view: PresetAxis, opposite: boolean) => {
    viewApiRef.current?.preset(view, opposite);
  }, []);
  const handleFit = useCallback(() => {
    viewApiRef.current?.fit();
  }, []);
  // 현장 몰입. 상태는 페이지가 들고 캔버스는 따라간다(카메라 뷰와 같은 모양).
  const [xrSupported, setXrSupported] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void isImmersiveVrSupported().then(supported => {
      if (!cancelled) {
        setXrSupported(supported);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const [immersive, setImmersive] = useState<TwinImmersiveState | null>(null);
  const [xrSession, setXrSession] = useState<TwinXrSession | null>(null);
  const [pointerLocked, setPointerLocked] = useState(false);
  /** 한 번이라도 락이 잡혔는가 — 오버레이가 "시작" 과 "일시정지" 를 가르는 기준. */
  const [lockedOnce, setLockedOnce] = useState(false);
  const [spawnRequest, setSpawnRequest] = useState<string | null | undefined>(
    undefined
  );
  const [follow, setFollow] = useState(false);
  const [vrSettings, setVrSettings] = useState(loadTwinVrSettings);
  const handleVrSettingsChange = useCallback((patch: Partial<TwinVrSettings>) => {
    setVrSettings(current => {
      const next = {...current, ...patch};
      saveTwinVrSettings(next);
      return next;
    });
  }, []);
  const handleFollowChange = useCallback((next: boolean) => {
    setFollow(next);
    setImmersive(current => (current ? {...current, follow: next} : current));
  }, []);
  const immersiveCanFollow =
    immersive?.avatarId !== null &&
    immersive?.avatarId !== undefined &&
    hasTravelBinding(bindings, immersive.avatarId);
  const hud = useMemo<ImmersiveHud>(
    () => ({mode: provider.mode, status: provider.status}),
    [provider.mode, provider.status]
  );
  const immersiveLabels = useMemo<TwinPanelLabels>(
    () => ({
      title: t('immersive.panel.title'),
      modes: {
        live: t('viewer.modes.live'),
        recorded: t('viewer.modes.recorded'),
        simulated: t('viewer.modes.simulated'),
      },
      status: {
        idle: t('viewer.status.idle'),
        connecting: t('viewer.status.connecting'),
        ready: t('viewer.status.ready'),
        degraded: t('viewer.status.degraded'),
        error: t('viewer.status.error'),
      },
      alarms: count => t('immersive.panel.alarms', {count}),
      noAlarms: t('immersive.panel.noAlarms'),
      smooth: t('immersive.panel.smooth'),
      teleport: t('immersive.panel.teleport'),
      follow: t('immersive.panel.follow'),
      shadows: t('immersive.panel.shadows'),
      exit: t('immersive.panel.exit'),
      noReadings: t('immersive.label.noReadings'),
      eyeLift: t('immersive.panel.eyeLift'),
      eyeLiftValue: meters =>
        meters === 0
          ? t('immersive.panel.eyeLiftAuto')
          : `${meters > 0 ? '+' : '−'}${Math.abs(meters).toFixed(2)} m`,
    }),
    [t]
  );
  const avatars = useMemo(() => avatarCandidates(nodes), [nodes]);
  // 아직 고르지 않았으면 첫 캐릭터, 고른 것이 사라졌으면 원점.
  const spawnChoice =
    spawnRequest === undefined
      ? (avatars[0]?.id ?? null)
      : spawnRequest !== null && avatars.some(node => node.id === spawnRequest)
        ? spawnRequest
        : null;
  const immersiveApiRef = useRef<TwinImmersiveApi | null>(null);
  const handleImmersiveReady = useCallback((api: TwinImmersiveApi | null) => {
    immersiveApiRef.current = api;
  }, []);
  const handleImmersiveExit = useCallback(() => {
    setImmersive(null);
    setXrSession(null);
    setPointerLocked(false);
    setLockedOnce(false);
  }, []);
  const handleLockChange = useCallback((locked: boolean) => {
    setPointerLocked(locked);
    if (locked) {
      setLockedOnce(true);
    }
  }, []);
  const enterSite = useCallback(
    (mode: TwinImmersiveState['mode']) => {
      setActiveCameraId(null);
      const next: TwinImmersiveState = {mode, avatarId: spawnChoice, follow};
      if (mode === 'vr') {
        // 세션 요청은 사용자 활성화 안에서만 성공한다 — `await` 앞에서 부른다.
        const pending = requestImmersiveSession();
        void pending.then(session => {
          if (session) {
            setImmersive(next);
            setXrSession(session);
          }
        });
        return;
      }
      setImmersive(next);
    },
    [spawnChoice, follow]
  );
  const leaveSite = useCallback(() => {
    if (immersiveApiRef.current) {
      immersiveApiRef.current.leave();
    } else {
      handleImmersiveExit();
    }
  }, [handleImmersiveExit]);

  useTwinViewHotkeys(immersive === null, {
    preset: handlePreset,
    fit: handleFit,
    nextCamera: () => setActiveCameraId(current => nextCameraId(nodes, current)),
    exitCamera: () => setActiveCameraId(null),
  });

  const focusedNode = nodes.find(node => node.id === focusedNodeId) ?? null;
  const focusedReadings = readings.filter(reading => reading.nodeId === focusedNodeId);

  const frame = cn('flex h-full min-h-0 flex-col bg-background', className);

  if (scenePhase === 'loading') {
    // 뷰어의 틀 — 캔버스 자리는 옅은 빛 상자 하나, 보기 메뉴 자리만 골격이다.
    // 가짜 씬을 그리지 않는다.
    return (
      <div className={frame}>
        <ViewerHeader start={headerStart} end={headerEnd} />
        <div className="flex min-h-0 flex-1 flex-col *:flex *:min-h-0 *:flex-1 *:flex-col">
          <BusyRegion label={t('common.loading')} className="relative min-h-0 flex-1">
            <div
              data-testid="twin-scene-skeleton"
              className="skeleton-shimmer-faint absolute inset-0"
            />
            <div className="absolute right-3 top-3 flex gap-2">
              <ShimmerBlock className="h-8 w-20 rounded-md" />
              <ShimmerBlock className="h-8 w-24 rounded-md" delayMs={100} />
            </div>
          </BusyRegion>
        </div>
      </div>
    );
  }

  if (scenePhase === 'failed') {
    return (
      <div className={frame}>
        <ViewerHeader start={headerStart} title="" end={headerEnd} />
        <div className="px-4 py-6">
          <LoadErrorPanel onRetry={() => void sceneQuery.refetch()} />
        </div>
      </div>
    );
  }

  if (!scene) {
    return (
      <div className={frame}>
        <ViewerHeader start={headerStart} title="" end={headerEnd} />
        <div className="p-10 text-center text-sm text-muted-foreground">
          {t('editor.notFound')}
        </div>
      </div>
    );
  }

  return (
    // 받은 영역을 채운다. 부모가 높이를 준다.
    <div className={frame}>
      <ViewerHeader
        start={headerStart}
        title={scene.name}
        end={headerEnd}
        actions={
          <div className="flex items-center gap-2">
            {features.recordings && canAuthor && !recordingId && !scenarioId && (
              <Button
                variant={recorder.recording ? 'destructive' : 'outline'}
                onClick={async () => {
                  if (recorder.recording) {
                    await recorder.stop();
                    return;
                  }
                  try {
                    const created = await createRecording.mutateAsync(
                      new Date().toLocaleString()
                    );
                    recorder.start(created);
                  } catch (error) {
                    // 기록을 시작하지 못한 이유를 알린다. host 의 기록 수 한도에
                    // 걸린 경우도 여기로 온다(문구는 host 의 `errorText`).
                    setNotice(errorText(error));
                  }
                }}
              >
                {recorder.recording ? (
                  <>
                    <Square className="mr-2 h-4 w-4" />
                    {t('record.stop', {count: recorder.sampleCount})}
                  </>
                ) : (
                  <>
                    <Circle className="mr-2 h-4 w-4" />
                    {t('record.start')}
                  </>
                )}
              </Button>
            )}
            {!recordingId && !scenarioId && valueEntries.length > 0 && (
              <Button
                variant={valuesOpen ? 'secondary' : 'outline'}
                aria-pressed={valuesOpen}
                onClick={() => setValuesOpen(open => !open)}
              >
                <SlidersHorizontal className="mr-2 h-4 w-4" />
                {t('values.toggle')}
              </Button>
            )}
            {(recordings?.length ?? 0) > 0 && !recordingId && !scenarioId && (
              <Button
                variant="outline"
                onClick={() => setRecordingId(recordings?.[0]?.id ?? null)}
              >
                <History className="mr-2 h-4 w-4" />
                {t('replay.enter')}
              </Button>
            )}
            {features.scenarios && !recordingId && !scenarioId && (
              // 비활성 단추는 포인터를 받지 않아 말풍선을 감싼 칸에 단다.
              <Hint label={simulationBlocked}>
                <span
                  tabIndex={simulationBlocked ? 0 : undefined}
                  className="inline-flex"
                >
                  <Button
                    variant="outline"
                    disabled={!!simulationBlocked}
                    onClick={() =>
                      (scenarios?.length ?? 0) > 0
                        ? setScenarioId(scenarios?.[0]?.id ?? null)
                        : setScenarioDialog('new')
                    }
                  >
                    <FlaskConical className="mr-2 h-4 w-4" />
                    {t('simulation.enter')}
                  </Button>
                </span>
              </Hint>
            )}
            {canAuthor && scenarioId && (
              <Button variant="outline" onClick={() => setScenarioDialog('edit')}>
                <Pencil className="mr-2 h-4 w-4" />
                {t('scenario.edit')}
              </Button>
            )}
            {canAuthor && onOpenEditor && (
              <Button variant="outline" onClick={onOpenEditor}>
                <Pencil className="mr-2 h-4 w-4" />
                {t('viewer.edit')}
              </Button>
            )}
          </div>
        }
      />

      {(notice ?? recorder.error) && (
        <div
          role="alert"
          className="flex items-center gap-2 border-b bg-destructive/10 px-4 py-2 text-sm text-destructive"
        >
          <span className="min-w-0 flex-1">{notice ?? recorder.error}</span>
          {notice && (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              aria-label={t('common.close')}
              onClick={() => setNotice(null)}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          <TwinCanvas
            className="h-full w-full"
            nodes={nodes}
            assetModelUrl={assetModelUrl}
            modelContentUrl={modelContentUrl}
            readOnly
            statusEmissive={statusEmissive}
            animation={animation}
            screenMedia={screenMedia}
            onSelect={handleSelect}
            activeCameraId={activeCameraId}
            onActiveCameraChange={setActiveCameraId}
            onViewReady={handleViewReady}
            xr
            immersive={immersive}
            xrSession={xrSession}
            vrSettings={vrSettings}
            onVrSettingsChange={handleVrSettingsChange}
            onImmersiveFollowChange={handleFollowChange}
            readings={readings}
            hud={hud}
            immersiveLabels={immersiveLabels}
            immersiveCanFollow={immersiveCanFollow}
            onImmersiveReady={handleImmersiveReady}
            onImmersiveExit={handleImmersiveExit}
            onImmersiveLockChange={handleLockChange}
          />

          {immersive?.mode === 'desktop' && !pointerLocked && (
            <TwinImmersiveOverlay
              phase={lockedOnce ? 'paused' : 'start'}
              onResume={() => immersiveApiRef.current?.requestPointerLock()}
              onLeave={leaveSite}
            />
          )}

          <div className="absolute right-3 top-3 flex items-start gap-2">
            {immersive === null && (
              <TwinViewMenu
                nodes={nodes}
                activeCameraId={activeCameraId}
                onActiveCameraChange={setActiveCameraId}
                onPreset={handlePreset}
                onFit={handleFit}
              />
            )}
            <TwinEnterSiteMenu
              nodes={nodes}
              bindings={bindings}
              xrSupported={xrSupported}
              active={immersive}
              spawnChoice={spawnChoice}
              onSpawnChoice={setSpawnRequest}
              follow={follow}
              onFollowChange={setFollow}
              onEnter={enterSite}
              onExit={leaveSite}
            />
          </div>

          {(recordingId || scenarioId) && (
            <ReplayBar
              className="absolute bottom-3 left-3 right-3"
              recordings={
                scenarioId
                  ? (scenarios ?? []).map(item => ({id: item.id, name: item.name}))
                  : (recordings ?? []).map(item => ({
                      id: item.id,
                      name: item.name,
                      // 닫히지 않은 기록 — 이 탭이 적는 중이거나, 탭이 닫혀 끝나지 못했다. 되감기는 올라간
                      // 세그먼트까지 된다.
                      note: item.ended_at
                        ? undefined
                        : recorder.recording?.id === item.id
                          ? t('replay.recordingNow')
                          : t('replay.unfinished'),
                    }))
              }
              recordingId={scenarioId ?? recordingId}
              durationMs={
                scenarioId
                  ? (simulation.spec?.durationMs ?? 0)
                  : (replay.timeline?.durationMs ?? 0)
              }
              positionMs={timeline.positionMs}
              playing={timeline.playing}
              speed={timeline.speed}
              loop={timeline.loop}
              onPick={id => (scenarioId ? setScenarioId(id) : setRecordingId(id))}
              onSeek={timeline.seek}
              onPlayingChange={timeline.setPlaying}
              onSpeedChange={timeline.setSpeed}
              onLoopChange={timeline.setLoop}
              onDelete={
                canAuthor
                  ? () => {
                      const items = scenarioId ? scenarios : recordings;
                      const id = scenarioId ?? recordingId;
                      const item = items?.find(entry => entry.id === id);
                      if (item) {
                        setDeleteError(null);
                        setDeleting({
                          kind: scenarioId ? 'scenario' : 'recording',
                          id: item.id,
                          name: item.name,
                        });
                      }
                    }
                  : undefined
              }
              deleteLabel={scenarioId ? t('scenario.delete') : t('replay.delete')}
              // 이 탭이 적는 중인 기록은 지우지 않는다 — 다음 세그먼트가 갈 곳을 잃는다.
              deleteDisabled={!scenarioId && recorder.recording?.id === recordingId}
            />
          )}

          <TwinStatusOverlay
            className="absolute left-3 top-3"
            mode={provider.mode}
            status={provider.status}
            readings={readings}
            updatedAt={recordingId || scenarioId ? null : provider.updatedAt}
            issues={provider.issues}
            onFocusNode={setFocusedNodeId}
          />
        </div>

        {((valuesOpen && provider === live) || focusedNode) && (
          <aside className="flex w-80 shrink-0 flex-col divide-y overflow-y-auto border-l">
            {valuesOpen && provider === live && (
              <ValuesPanel
                entries={valueEntries}
                channels={live.channels}
                staleKeys={live.staleKeys}
                readOnly={!canAuthor}
                onChange={(channel, value) => writer.write({[channel]: value})}
                onReset={resetValues}
                pending={writer.pending}
                error={writeProblem}
                onFocusNode={setFocusedNodeId}
              />
            )}
            {focusedNode && (
              <section aria-label={focusedNode.name}>
                <div className="flex items-center gap-2 border-b px-3 py-2">
                  <h2 className="min-w-0 flex-1 truncate text-sm font-medium">
                    {focusedNode.name}
                  </h2>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    aria-label={t('viewer.close')}
                    onClick={() => setFocusedNodeId(null)}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {focusedReadings.length === 0 ? (
                  <p className="p-4 text-center text-xs text-muted-foreground">
                    {t('viewer.noBindings')}
                  </p>
                ) : (
                  <ul className="divide-y">
                    {focusedReadings.map(reading => (
                      <li
                        key={reading.slot}
                        className="flex items-center gap-2 px-3 py-2 text-sm"
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{backgroundColor: STATUS_COLORS[reading.status]}}
                        />
                        <span className="min-w-0 flex-1 truncate text-muted-foreground">
                          {reading.slot}
                        </span>
                        <span className="shrink-0 font-medium">{reading.label}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </aside>
        )}
      </div>
      <DeleteFileDialog
        open={deleting !== null}
        onOpenChange={next => {
          if (!next) {
            setDeleting(null);
          }
        }}
        title={
          deleting?.kind === 'scenario'
            ? t('scenario.deleteTitle')
            : t('replay.deleteTitle')
        }
        description={
          deleting?.kind === 'scenario'
            ? t('scenario.deleteDescription')
            : t('replay.deleteDescription')
        }
        fileName={deleting?.name ?? ''}
        cancelLabel={t('common.cancel')}
        deleteLabel={t('common.delete')}
        deletingLabel={t('replay.deleting')}
        isDeleting={deleteRecording.isPending || deleteScenario.isPending}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
      />

      <ScenarioDialog
        open={scenarioDialog !== null}
        onOpenChange={open => {
          if (!open) {
            setScenarioDialog(null);
          }
        }}
        scenario={scenarioDialog === 'edit' ? selectedScenario : null}
        // 각본이 건드릴 수 있는 것은 씬이 실제로 읽는 채널뿐이다. 자유 입력이면
        // 오타 하나가 "아무 설비도 반응하지 않는 각본"이 되고, 실행해 보기 전까지
        // 그 사실이 드러나지 않는다.
        valueKeys={scenarioKeys}
        isSubmitting={createScenario.isPending || updateScenario.isPending}
        onSubmit={async ({name, spec}) => {
          // 화면의 각본 형식(`TwinScenarioSpec`)은 입력 스키마(`twinScenarioCreateSchema`)와 같은 모양이다.
          const input = {name, spec: spec as TwinScenarioCreateInput['spec']};
          if (scenarioDialog === 'edit' && selectedScenario) {
            await updateScenario.mutateAsync({scenarioId: selectedScenario.id, input});
          } else {
            const created = await createScenario.mutateAsync(input);
            setScenarioId(created.id);
          }
          setScenarioDialog(null);
        }}
      />
    </div>
  );
}
