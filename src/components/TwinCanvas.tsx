import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import ThreeCanvas, {type ThreeCanvasContext} from '@/components/ThreeCanvas';
import {buildGeometry} from '@/lib/modeler/primitives';
import type {NodeTransform, TransformMode, Vec3} from '@/lib/modeler/types';
import {advancePhase, patrolDistance, patrolOffset} from '@/lib/twin/animation';
import {loadTwinAsset, type LoadedAsset} from '@/lib/twin/asset-loader';
import {cloneScene} from '@/lib/twin/clone-scene';
import type {TwinNode, TwinNodeSource} from '@/lib/twin/document';
import {deriveEnvironment, isEnvironmentNode} from '@/lib/twin/environment';
import {
  createEnvironmentStage,
  type EnvironmentStage,
} from '@/lib/twin/environment/stage';
import {
  ORIGIN_SPAWN,
  spawnFromNode,
  type TwinImmersiveExitReason,
  type TwinImmersiveState,
} from '@/lib/twin/immersive';
import {createImmersiveRig, type ImmersiveRig} from '@/lib/twin/immersive-rig';
import {loadTwinModel} from '@/lib/twin/model-loader';
import {buildParametric, getParametricBuilder} from '@/lib/twin/parametric';
import {
  SCENE_CAMERA_EYE,
  cameraAspectFromParams,
  cameraAspectRatio,
} from '@/lib/twin/parametric/builders/scene-camera';
import {materialOrder, toBufferGeometry} from '@/lib/twin/parametric/geometry';
import {MATERIAL_COLORS, MATERIAL_SURFACE} from '@/lib/twin/parametric/materials';
import type {ScreenRect} from '@/lib/twin/parametric/types';
import type {TwinScreenMedia} from '@/lib/twin/screen-media';
import {loadScreenTexture, mediaKey} from '@/lib/twin/screen-texture';
import {pickNode} from '@/lib/twin/scene-pick';
import {
  cameraNodeView,
  frustumLines,
  isSceneCameraNode,
  type CameraView,
} from '@/lib/twin/view-camera';
import {
  TWIN_DEFAULT_FOV,
  TWIN_VIEW_TWEEN_MS,
  fitView,
  frameDistance,
  interpolateView,
  presetView,
  type PresetAxis,
} from '@/lib/twin/view-presets';
import {TWIN_VR_DEFAULTS, type TwinVrSettings} from '@/lib/twin/vr-settings';
import type {
  ImmersiveHud,
  TwinPanelLabels,
  TwinPanelReading,
} from '@/lib/twin/xr-panel';
import {TWIN_SNAP_STEPS} from '@/store/twin-editor';

import type * as TThree from 'three';
import type {TransformControls} from 'three/addons/controls/TransformControls.js';

/**
 * 열린 WebXR 세션(`XRSession`). 공개 선언이 전역 WebXR 타입(`@types/webxr`)을 요구하지 않도록 구조만 적는다.
 */
export type TwinXrSession = EventTarget & {end(): Promise<void>};

export interface TwinCanvasProps {
  nodes: readonly TwinNode[];
  /**
   * 카탈로그 에셋(`asset` 노드)의 GLB 주소. 없거나 `null` 이면 그 노드는 자리 표시로 남는다. host 포트의
   * `assetModelUrl` 을 넘긴다(twin.cvp.run 은 slug 로 Worker 경로를 직접 만들었다).
   */
  assetModelUrl?: (slug: string) => string | null;
  /**
   * 올린 GLB(`model` 노드)의 주소. 없거나 `null` 이면 그 노드는 자리 표시로 남는다. host 포트의
   * `modelContentUrl` 을 넘긴다(twin.cvp.run 의 `projectId` prop 을 대신한다). 주소가 바뀌면(모델이 새로
   * 생기면) 그 노드를 다시 그리므로, 모델 목록이 바뀔 때 함수도 새로 만들어 넘긴다.
   */
  modelContentUrl?: (model: {modelId: string; key: string}) => string | null;
  /** 선택된 노드들. 마지막 항목에 짐벌이 붙는다. */
  selectedIds?: readonly string[];
  transformMode?: TransformMode;
  snap?: boolean;
  /** 읽기 전용 뷰어 모드 — 짐벌·선택 하이라이트를 끈다. */
  readOnly?: boolean;
  onSelect?: (id: string | null, additive: boolean) => void;
  onTransformStart?: (id: string) => void;
  onTransformChange?: (id: string, transform: NodeTransform) => void;
  onTransformEnd?: (id: string, transform: NodeTransform) => void;
  /** 렌더러가 준비되면 스냅샷 함수를 넘긴다(썸네일 캡처용). */
  onCaptureReady?: (capture: (() => string | null) | null) => void;
  /**
   * 노드 id → 상태 발광색(0 이면 없음). 뷰어가 바인딩 해석 결과를 씬에 반영하는
   * 통로다. 색을 통째로 덮지 않고 발광만 얹는 이유는, 덮으면 벨트와 프레임의
   * 구분이 사라져 무엇이 가동 중인 설비인지 알 수 없게 되기 때문이다.
   */
  statusEmissive?: Readonly<Record<string, number>>;
  /**
   * 노드 id → 이 프레임의 움직임. 뷰어가 바인딩 값을 해석해 넘긴다.
   * 에디터는 넘기지 않으므로 배치 중에는 설비가 가만히 서 있다.
   */
  animation?: Readonly<Record<string, TwinNodeAnimation>>;
  /**
   * 노드 id → 그 노드의 화면(`MeshData.screens`)에 거는 이미지. 뷰어 · 편집기가 `screen_image` 바인딩을 풀어
   * 넘긴다(app.cvp.run 은 동영상이었다). 화면이 없는 노드에 넘겨도 아무 일이 없다.
   */
  screenMedia?: Readonly<Record<string, TwinScreenMedia>>;
  /**
   * 시점으로 쓰는 카메라 노드(`scene-camera`). 넘기면 그 노드의 광학 중심·시선·fov 로
   * 뷰어 카메라를 옮기고 본체는 숨긴다. 진입·추적·해제가 prop 하나에 모인다 —
   * 페이지가 상태를 들고 캔버스는 따라가기만 한다.
   */
  activeCameraId?: string | null;
  /** 사용자가 궤도를 돌려 카메라 뷰에서 빠져나오면 `null` 로 알린다. */
  onActiveCameraChange?: (id: string | null) => void;
  /** 카메라 노드에 프러스텀 선을 그린다. 에디터만 켠다. */
  showCameraHelpers?: boolean;
  /**
   * 벽 그리기 모드. 켜면 클릭이 **선택 대신 바닥 평면의 교점**을 알린다.
   * 상태(찍은 점·미리 보는 선)는 페이지가 들고, 캔버스는 따라가기만 한다 —
   * 카메라 뷰와 같은 규약이다.
   */
  drawMode?: boolean;
  /** 바닥(y=0) 교점. `shiftKey` 는 축 고정 신호다. */
  onDrawPick?: (point: Vec3, modifiers: {shiftKey: boolean}) => void;
  /** 그리는 중인 벽의 고스트. 선택·경계에 잡히지 않는다. */
  drawPreview?: {from: Vec3; to: Vec3; thickness: number} | null;
  /**
   * 바닥에 까는 평면도 이미지. 세션 한정이다(문서에 저장하지 않는다) —
   * 저장하려면 형식·스토리지 키·권한이 셋 다 늘어나는데, 그리기는 한 번 하는
   * 작업이라 그럴 값이 없다.
   */
  underlay?: {url: string; width: number; depth: number; opacity: number} | null;
  /** 렌더러가 준비되면 뷰 API 를 넘긴다(언마운트에 `null`). */
  onViewReady?: (api: TwinViewApi | null) => void;
  /**
   * WebXR 세션을 받을 준비(`renderer.xr.enabled`). 뷰어만 켠다 — 렌더러를 만들 때
   * 정해지므로 도중에 바꿀 수 없다.
   */
  xr?: boolean;
  /**
   * 현장 몰입 상태. 넘기면 그 캐릭터 자리에 리그를 세우고 본체를 숨긴다. 진입·이동·
   * 해제가 prop 하나에 모인다 — 카메라 뷰(`activeCameraId`)와 같은 모양이다.
   */
  immersive?: TwinImmersiveState | null;
  /**
   * 열린 WebXR 세션. 페이지가 사용자 제스처 안에서 열어 내려보낸다 — 캔버스가 effect
   * 에서 열면 three 지연 로딩이 활성화 창을 갉아먹는다. `null` 이면 뗀다. 공개 타입은 `TwinXrSession` 이다
   * (소비자에게 `@types/webxr` 를 요구하지 않는다). `requestImmersiveSession` 이 연 세션을 그대로 넘긴다.
   */
  xrSession?: TwinXrSession | null;
  vrSettings?: TwinVrSettings;
  /** 손목 패널이 이동 방식을 바꿨다. 페이지가 저장하고 `vrSettings` 로 되돌려 준다. */
  onVrSettingsChange?: (patch: Partial<TwinVrSettings>) => void;
  /** 손목 패널이 따라가기를 바꿨다. */
  onImmersiveFollowChange?: (follow: boolean) => void;
  /** 헤드셋 안 라벨·패널이 그리는 읽기 값. 뷰어가 넘긴다. */
  readings?: readonly TwinPanelReading[];
  /** 손목 패널 머리줄의 제공자 모드·상태. */
  hud?: ImmersiveHud;
  /** 패널·라벨 문구(i18n). 캔버스에 그리는 글이라 `t` 대신 값으로 받는다. */
  immersiveLabels?: TwinPanelLabels;
  /** 따라갈 캐릭터가 있는가(아바타 + travel 바인딩). 패널 토글을 켠다. */
  immersiveCanFollow?: boolean;
  /** 렌더러가 준비되면 몰입 API 를 넘긴다(언마운트에 `null`). */
  onImmersiveReady?: (api: TwinImmersiveApi | null) => void;
  /** 리그가 스스로 나갔다(나가기·세션 종료). 페이지는 `immersive` 를 비운다. */
  onImmersiveExit?: (reason: TwinImmersiveExitReason) => void;
  /** 데스크톱 포인터 락이 잡히거나 풀렸다. */
  onImmersiveLockChange?: (locked: boolean) => void;
  backgroundColor?: string;
  className?: string;
}

/** 페이지가 몰입 리그를 건드리는 통로. 진입은 여기 없고 `immersive` prop 이다. */
export interface TwinImmersiveApi {
  /** 데스크톱: 캔버스에 포인터 락을 청한다. 사용자 제스처 핸들러 안에서 부른다. */
  requestPointerLock: () => void;
  /** 사용자가 나가기를 골랐다. `onImmersiveExit('user')` 로 되돌아온다. */
  leave: () => void;
}

/** 페이지가 카메라를 움직이는 통로. 카메라 뷰 진입은 여기 없고 `activeCameraId` 다. */
export interface TwinViewApi {
  /** 축 프리셋. 씬 전체를 프레이밍하고 카메라 뷰를 나온다. */
  preset: (view: PresetAxis, opposite?: boolean) => void;
  /** `ids` 가 비어 있으면 전체. 보이는 노드만. 보는 방향은 유지한다. */
  fit: (ids?: readonly string[]) => void;
  /** 지금 뷰어 카메라. '시점을 카메라에 맞추기' 의 입력. */
  currentView: () => {
    position: Vec3;
    quaternion: [number, number, number, number];
    fov: number;
  };
}

/** 화면 하나의 텍스처. 노드가 아니라 이미지에 붙어, 지오메트리가 다시 만들어져도 살아남는다. */
interface ScreenTexture {
  key: string;
  texture: TThree.Texture;
}

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const HIGHLIGHT = 0x38bdf8;
const CLICK_THRESHOLD_PX = 5;
const GRID_EXTENT = 80;
/** 하늘돔이 없을 때의 반구광 세기. 지금까지의 씬이 이 값으로 서 있었다. */
const FALLBACK_HEMI_INTENSITY = 1.15;
/** 실내 셸을 여러 채 놓아도 화면이 과노출되지 않게. */
const FALLBACK_AMBIENT_CEILING = 2;

/** 흐름 표시자 간격(m). 촘촘하면 속도가 안 읽히고 성기면 멈춘 것처럼 보인다. */
const FLOW_SPACING = 0.7;
const FLOW_MARKERS = 8;

/** 프러스텀 선 색. 선택 하이라이트(하늘색)·상태색과 겹치지 않는 앰버. */
const FRUSTUM_COLOR = 0xfbbf24;
/** 빈 씬을 프레이밍할 때의 반지름(m). 0 이면 카메라가 원점에 겹친다. */
const EMPTY_SCENE_RADIUS = 10;

/** 고스트 벽 높이(m). 실제 높이를 쓰면 탑뷰에서 다음 클릭 자리를 가린다. */
const GHOST_HEIGHT = 0.6;

/** 뷰어가 프레임마다 넘기는 노드 하나의 움직임. */
export interface TwinNodeAnimation {
  /** 빌더 파라미터 덮어쓰기(관절각·행정). 지오메트리를 다시 만든다. */
  params?: Record<string, number | boolean | string>;
  /** 흐름 표시자 속도(m/s). 0 이면 표시자를 숨긴다. */
  flow?: number;
  /** 로컬 +X 방향 이동(m). */
  travel?: number;
}

/**
 * 노드의 지오메트리를 결정하는 값들. 이 문자열이 같으면 다시 만들지 않는다 —
 * 배치 중에는 변형만 바뀌는데, 매번 지오메트리를 다시 만들면 드래그가 끊긴다.
 */
/** GLB 노드의 주소를 정하는 host 의 함수(`TwinCanvasProps` 의 둘). */
interface GlbUrls {
  assetModelUrl?: (slug: string) => string | null;
  modelContentUrl?: (model: {modelId: string; key: string}) => string | null;
}

/** GLB 노드의 주소. 정할 수 없으면 null. */
function glbUrl(
  source: Extract<TwinNodeSource, {kind: 'asset' | 'model'}>,
  urls: GlbUrls
): string | null {
  return source.kind === 'asset'
    ? (urls.assetModelUrl?.(source.slug) ?? null)
    : (urls.modelContentUrl?.({modelId: source.modelId, key: source.key}) ?? null);
}

function geometrySignature(
  node: TwinNode,
  animation: TwinNodeAnimation | undefined,
  urls: GlbUrls
): string {
  const {source} = node;
  switch (source.kind) {
    case 'primitive':
      return `p|${source.primitive}|${JSON.stringify(source.params)}`;
    case 'asset':
      // 주소가 서명에 들어간다. 없던 주소가 생기면 자리 표시를 GLB 로 바꾼다.
      return `a|${source.slug}|${glbUrl(source, urls) ?? ''}`;
    case 'model':
      return `m|${source.key}|${glbUrl(source, urls) ?? ''}`;
    case 'parametric':
      // 관절각 덮어쓰기가 서명에 들어간다. 값이 같으면 지오메트리를 다시 만들지
      // 않으므로, 양자화(animation.ts)가 곧 재생성 빈도의 상한이 된다.
      return `b|${source.builderId}|${JSON.stringify({
        ...source.params,
        ...animation?.params,
      })}`;
  }
}

/**
 * 트윈 씬 뷰포트.
 *
 * 모델러 캔버스와 갈라지는 지점은 셋이다.
 * 1. 노드가 세 종류다 — 프리미티브·파라메트릭·카탈로그 GLB.
 * 2. GLB 는 비동기로 온다. 도착 전에도 나머지 씬은 그려져야 하므로, 자리만 잡아
 *    두고 도착하면 교체한다.
 * 3. 다중 선택. 짐벌은 마지막으로 고른 하나에만 붙는다 — 여럿을 한 짐벌로 끌면
 *    상대 위치가 뒤틀리고, 그것은 배치 작업에서 되돌리기 가장 어려운 실수다.
 */
export default function TwinCanvas({
  nodes,
  assetModelUrl,
  modelContentUrl,
  selectedIds = [],
  transformMode = 'translate',
  snap = true,
  readOnly = false,
  onSelect,
  onTransformStart,
  onTransformChange,
  onTransformEnd,
  onCaptureReady,
  statusEmissive,
  animation,
  screenMedia,
  activeCameraId = null,
  onActiveCameraChange,
  showCameraHelpers = false,
  drawMode = false,
  onDrawPick,
  drawPreview = null,
  underlay = null,
  onViewReady,
  xr = false,
  immersive = null,
  xrSession = null,
  vrSettings = TWIN_VR_DEFAULTS,
  onImmersiveReady,
  onImmersiveExit,
  onImmersiveLockChange,
  onVrSettingsChange,
  onImmersiveFollowChange,
  readings,
  hud,
  immersiveLabels,
  immersiveCanFollow = false,
  backgroundColor = '#0b1220',
  className,
}: TwinCanvasProps) {
  const threeRef = useRef<typeof TThree | null>(null);
  const sceneRef = useRef<TThree.Scene | null>(null);
  const cameraRef = useRef<TThree.PerspectiveCamera | null>(null);
  const rendererRef = useRef<TThree.WebGLRenderer | null>(null);
  const orbitRef = useRef<ThreeCanvasContext['controls'] | null>(null);
  /** 하늘돔이 없을 때 쓰는 조명. 하늘이 서면 통째로 끈다. */
  const fallbackLightsRef = useRef<TThree.Group | null>(null);
  /** 폴백 반구광. 하늘 없이 실내 셸만 놓았을 때 그 안을 밝히는 자리다. */
  const fallbackHemiRef = useRef<TThree.HemisphereLight | null>(null);
  /** 그리드·축. 편집 화면에만 선다. */
  const helpersRef = useRef<TThree.Group | null>(null);
  /** 그리기 보조(고스트 벽·언더레이). 씬 그래프에 살되 노드가 아니다. */
  const drawAidRef = useRef<TThree.Group | null>(null);
  /** 그리기 모드 여부를 이벤트 핸들러가 읽는다 — 핸들러는 한 번만 붙는다. */
  const drawModeRef = useRef(drawMode);
  /** 하늘·지면·먼지를 씬에 얹는 스테이지. 환경 노드가 없으면 아무것도 세우지 않는다. */
  const stageRef = useRef<EnvironmentStage | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  /** 노드 id → 씬에 붙은 그룹. 그룹인 이유는 GLB 가 여러 메시로 오기 때문이다. */
  const groupRef = useRef<Map<string, TThree.Group>>(new Map());
  /** 노드 id → 화면 이미지 텍스처. 그룹과 따로 사는 이유는 위 `ScreenTexture` 참조. */
  const playbackRef = useRef<Map<string, ScreenTexture>>(new Map());
  const [ready, setReady] = useState(false);
  /** 진행 중인 시점 전환. `to` 는 추적 중 갱신될 수 있다. */
  const tweenRef = useRef<{from: CameraView; to: CameraView; startedAt: number} | null>(
    null
  );
  /** ThreeCanvas 의 프레임 훅 등록 함수. 세션 안에서도 실행되는 유일한 루프다. */
  const onFrameRef = useRef<ThreeCanvasContext['onFrame'] | null>(null);
  /** 직전 렌더의 활성 카메라. 같은 카메라면 전환 없이 즉시 따라간다. */
  const prevActiveRef = useRef<string | null>(null);
  const activeCameraRef = useRef<string | null>(activeCameraId);
  const rigRef = useRef<ImmersiveRig | null>(null);
  /** 몰입 진입 시점의 노드·움직임. 효과 의존성에 넣지 않으려고 ref 로 든다. */
  const latestRef = useRef({nodes, animation});

  // 문서에서 뽑은 환경. 순수 함수라 노드가 바뀔 때만 다시 계산된다. 리그가 "바닥이 이미
  // 있는가" 를 물을 때도 이 값을 본다.
  const environment = useMemo(() => deriveEnvironment(nodes), [nodes]);
  const envRef = useRef(environment);
  const avatarId = immersive?.avatarId ?? null;

  const cbRef = useRef({
    onSelect,
    onDrawPick,
    onTransformStart,
    onTransformChange,
    onTransformEnd,
    onActiveCameraChange,
    onImmersiveExit,
    onImmersiveLockChange,
    onVrSettingsChange,
    onImmersiveFollowChange,
  });
  // 이벤트 처리기 · 효과가 읽는 최신 값. 렌더 중에 ref 를 쓰지 않고(React Compiler 규칙) 렌더 뒤 첫 레이아웃
  // 효과에서 맞춘다 — 아래의 다른 효과보다 먼저 선언해 그 효과들이 이번 렌더의 값을 읽는다.
  useLayoutEffect(() => {
    drawModeRef.current = drawMode;
    activeCameraRef.current = activeCameraId;
    latestRef.current = {nodes, animation};
    envRef.current = environment;
    cbRef.current = {
      onSelect,
      onDrawPick,
      onTransformStart,
      onTransformChange,
      onTransformEnd,
      onActiveCameraChange,
      onImmersiveExit,
      onImmersiveLockChange,
      onVrSettingsChange,
      onImmersiveFollowChange,
    };
  });

  const readPose = useCallback((): CameraView | null => {
    const camera = cameraRef.current;
    const controls = orbitRef.current;
    if (!camera || !controls) {
      return null;
    }
    return {
      eye: [camera.position.x, camera.position.y, camera.position.z],
      target: [controls.target.x, controls.target.y, controls.target.z],
      up: [camera.up.x, camera.up.y, camera.up.z],
      fov: camera.fov,
    };
  }, []);

  const applyPose = useCallback((view: CameraView) => {
    const camera = cameraRef.current;
    const controls = orbitRef.current;
    if (!camera || !controls) {
      return;
    }
    camera.position.set(view.eye[0], view.eye[1], view.eye[2]);
    camera.up.set(view.up[0], view.up[1], view.up[2]);
    if (camera.fov !== view.fov) {
      camera.fov = view.fov;
      camera.updateProjectionMatrix();
    }
    controls.target.set(view.target[0], view.target[1], view.target[2]);
    camera.lookAt(controls.target);
    controls.update();
  }, []);

  const cancelTween = useCallback(() => {
    tweenRef.current = null;
  }, []);

  /** 전환 한 프레임. ThreeCanvas 의 프레임 훅이 부른다(rAF 는 세션 안에서 멈춘다). */
  const stepTween = useCallback(() => {
    const state = tweenRef.current;
    if (!state) {
      return;
    }
    const t = Math.min(1, (performance.now() - state.startedAt) / TWIN_VIEW_TWEEN_MS);
    applyPose(interpolateView(state.from, state.to, t));
    if (t >= 1) {
      tweenRef.current = null;
    }
  }, [applyPose]);

  // 전환. 감속 애니메이션을 끄고 쓰는 사용자에게는 곧장 도착한다.
  const startTween = useCallback(
    (to: CameraView) => {
      cancelTween();
      const from = readPose();
      if (!from) {
        return;
      }
      const reduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        applyPose(to);
        return;
      }
      tweenRef.current = {from, to, startedAt: performance.now()};
    },
    [applyPose, cancelTween, readPose]
  );

  /** 보이는 노드들의 경계. 프러스텀 선(`noBounds`)은 뺀다 — `range` 가 씬을 부풀린다. */
  const sceneBounds = useCallback((ids?: readonly string[]) => {
    const THREE = threeRef.current;
    if (!THREE) {
      return null;
    }
    const wanted = ids && ids.length > 0 ? new Set(ids) : null;
    const box = new THREE.Box3();
    for (const [id, group] of groupRef.current) {
      if (!group.visible || (wanted && !wanted.has(id))) {
        continue;
      }
      group.updateWorldMatrix(true, true);
      group.traverse(child => {
        const mesh = child as TThree.Mesh;
        if (!mesh.isMesh || child.userData.noBounds) {
          return;
        }
        box.expandByObject(mesh);
      });
    }
    if (box.isEmpty()) {
      return {center: [0, 0, 0] as Vec3, radius: EMPTY_SCENE_RADIUS};
    }
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    return {
      center: [center.x, center.y, center.z] as Vec3,
      radius: Math.max(size.length() / 2, 1e-3),
    };
  }, []);

  const pickNodeAt = useCallback(
    (raycaster: TThree.Raycaster) => pickNode(raycaster, groupRef.current.values()),
    []
  );

  const readTransform = useCallback((object: TThree.Object3D): NodeTransform => {
    return {
      position: [object.position.x, object.position.y, object.position.z] as Vec3,
      rotation: [
        object.rotation.x * RAD2DEG,
        object.rotation.y * RAD2DEG,
        object.rotation.z * RAD2DEG,
      ] as Vec3,
      scale: [object.scale.x, object.scale.y, object.scale.z] as Vec3,
    };
  }, []);

  const onReady = useCallback(
    async ({scene, camera, renderer, controls, onFrame}: ThreeCanvasContext) => {
      const THREE = await import('three');
      const {TransformControls: TC} =
        await import('three/addons/controls/TransformControls.js');

      threeRef.current = THREE;
      sceneRef.current = scene;
      cameraRef.current = camera;
      rendererRef.current = renderer;
      orbitRef.current = controls ?? null;
      onFrameRef.current = onFrame;
      const offTween = onFrame(stepTween);

      // 공장 한 동이 대략 40~60 m 다. 기본 카메라가 그보다 가까우면 씬을 열자마자
      // 설비 하나만 화면을 채워, 어디에 무엇이 있는지 파악할 수 없다.
      camera.position.set(14, 11, 16);
      camera.far = 500;
      camera.updateProjectionMatrix();
      camera.lookAt(0, 0, 0);
      controls?.update();

      // 카메라 뷰 해제는 **궤도가 실제로 움직였을 때**다. 'start' 만 보면 노드를 고르는
      // 클릭에도 빠져나가고, 'change' 만 보면 우리 전환이 낸 변화에 빠져나간다.
      let interacting = false;
      const onOrbitStart = () => {
        interacting = true;
        cancelTween();
      };
      const onOrbitChange = () => {
        if (!interacting || tweenRef.current || activeCameraRef.current === null) {
          return;
        }
        // 카메라 노드의 롤을 물려받은 up 은 궤도 조작과 맞지 않는다.
        camera.up.set(0, 1, 0);
        cbRef.current.onActiveCameraChange?.(null);
      };
      const onOrbitEnd = () => {
        interacting = false;
      };
      controls?.addEventListener('start', onOrbitStart);
      controls?.addEventListener('change', onOrbitChange);
      controls?.addEventListener('end', onOrbitEnd);

      // 하늘돔 노드가 없는 씬의 조명이다. 하늘이 서면 태양·반구광을 그쪽이 가져가고
      // 이 그룹은 통째로 꺼진다 — 둘이 겹치면 과노출로 설비가 하얗게 보인다.
      const fallbackLights = new THREE.Group();
      fallbackLights.name = 'fallback-lights';
      fallbackLights.userData.noBounds = true;
      const fallbackHemi = new THREE.HemisphereLight(
        0xffffff,
        0x1e293b,
        FALLBACK_HEMI_INTENSITY
      );
      fallbackLights.add(fallbackHemi);
      fallbackHemiRef.current = fallbackHemi;
      const sun = new THREE.DirectionalLight(0xffffff, 1.5);
      sun.position.set(12, 20, 9);
      fallbackLights.add(sun);
      // 정면광만 두면 설비의 그늘진 면이 검게 묻혀 실루엣이 뭉개진다.
      const fill = new THREE.DirectionalLight(0xbfdbfe, 0.35);
      fill.position.set(-10, 6, -8);
      fallbackLights.add(fill);
      scene.add(fallbackLights);
      fallbackLightsRef.current = fallbackLights;

      // 그리드·축은 **편집 도구**다. 뷰어와 몰입 화면에서는 현장에 없는 물건이라
      // 숨긴다(가시성은 아래 효과가 정한다).
      const helpers = new THREE.Group();
      helpers.name = 'editor-helpers';
      helpers.userData.noBounds = true;
      const grid = new THREE.GridHelper(GRID_EXTENT, GRID_EXTENT, 0x475569, 0x1e293b);
      helpers.add(grid);
      helpers.add(new THREE.AxesHelper(2));
      scene.add(helpers);
      helpersRef.current = helpers;

      // 그리기 보조. 노드가 아니라 도구라 경계·선택 어디에도 잡히지 않는다.
      const drawAid = new THREE.Group();
      drawAid.userData.noBounds = true;
      drawAid.raycast = () => {};
      scene.add(drawAid);
      drawAidRef.current = drawAid;

      const tc = new TC(camera, renderer.domElement);
      transformRef.current = tc;
      const helper =
        typeof (tc as TransformControls & {getHelper?: () => TThree.Object3D})
          .getHelper === 'function'
          ? (tc as TransformControls & {getHelper: () => TThree.Object3D}).getHelper()
          : (tc as unknown as TThree.Object3D);
      scene.add(helper);

      const rig = createImmersiveRig(
        THREE,
        {
          scene,
          camera,
          renderer,
          controls,
          groupOf: id => groupRef.current.get(id),
          pickNode: pickNodeAt,
          nameOf: id =>
            latestRef.current.nodes.find(node => node.id === id)?.name ?? id,
          // 씬이 이미 바닥을 깔았으면(`ground-plane`) 리그의 임시 바닥을 넣지 않는다.
          hasGround: () => envRef.current.ground !== null,
        },
        {
          onExit: reason => cbRef.current.onImmersiveExit?.(reason),
          onLockChange: locked => cbRef.current.onImmersiveLockChange?.(locked),
          onSettingsChange: patch => cbRef.current.onVrSettingsChange?.(patch),
          onFollowChange: follow => cbRef.current.onImmersiveFollowChange?.(follow),
        }
      );
      rigRef.current = rig;
      const offRig = onFrame(dt => rig.tick(dt));

      const {Sky} = await import('three/addons/objects/Sky.js');
      const stage = createEnvironmentStage(THREE, {scene, renderer}, {Sky});
      stageRef.current = stage;
      const offStage = onFrame(dt => {
        // 그림자·먼지가 따라갈 지점. 몰입 중에는 사람이 서 있는 자리, 아니면 궤도의
        // 초점이다 — 씬 전체를 한 장에 담으면 그림자가 다 흐릿해진다.
        const walking = rig.position();
        const target = orbitRef.current?.target;
        stage.tick(
          dt,
          walking ?? (target ? [target.x, target.y, target.z] : [0, 0, 0])
        );
      });

      const onDraggingChanged = (event: {value: unknown}) => {
        const dragging = Boolean(event.value);
        if (orbitRef.current) {
          orbitRef.current.enabled = !dragging;
        }
        const object = tc.object as TThree.Object3D | undefined;
        const id = object?.userData.nodeId as string | undefined;
        if (!object || !id) {
          return;
        }
        if (dragging) {
          cbRef.current.onTransformStart?.(id);
        } else {
          cbRef.current.onTransformEnd?.(id, readTransform(object));
        }
      };
      const onObjectChange = () => {
        const object = tc.object as TThree.Object3D | undefined;
        const id = object?.userData.nodeId as string | undefined;
        if (object && id) {
          cbRef.current.onTransformChange?.(id, readTransform(object));
        }
      };
      tc.addEventListener('dragging-changed', onDraggingChanged);
      tc.addEventListener('objectChange', onObjectChange);

      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      /** 바닥. 그리기 클릭이 여기에 떨어진다. */
      const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      let downX = 0;
      let downY = 0;
      const element = renderer.domElement;

      const onPointerDown = (event: PointerEvent) => {
        downX = event.clientX;
        downY = event.clientY;
      };
      const onPointerUp = (event: PointerEvent) => {
        if (tc.dragging) {
          return;
        }
        // 포인터 락 중에는 `clientX/Y` 가 락 직전 값으로 굳는다 — 1인칭에서 쏘는
        // 클릭마다 그때 화면에 있던 엉뚱한 노드가 선택된다.
        if (document.pointerLockElement === element) {
          return;
        }
        // 궤도 회전과 클릭을 이동량으로 가른다. 임계값이 없으면 카메라를 돌릴
        // 때마다 선택이 바뀐다.
        if (
          Math.hypot(event.clientX - downX, event.clientY - downY) > CLICK_THRESHOLD_PX
        ) {
          return;
        }
        const rect = element.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);

        // 그리기 중에는 선택하지 않는다. 벽을 찍는 동안 설비가 골라지면 다음
        // Delete 가 엉뚱한 것을 지운다.
        if (drawModeRef.current) {
          const hit = new THREE.Vector3();
          // 바닥과 나란한 시선(위에서 거의 수평)에서는 교점이 없다 — 그때는
          // 아무 일도 일어나지 않는 것이 맞다.
          if (raycaster.ray.intersectPlane(GROUND_PLANE, hit)) {
            cbRef.current.onDrawPick?.([hit.x, 0, hit.z], {shiftKey: event.shiftKey});
          }
          return;
        }

        const id = pickNodeAt(raycaster)?.nodeId ?? null;
        cbRef.current.onSelect?.(id, event.shiftKey || event.ctrlKey || event.metaKey);
      };
      element.addEventListener('pointerdown', onPointerDown);
      element.addEventListener('pointerup', onPointerUp);

      setReady(true);

      return () => {
        cancelTween();
        offTween();
        offRig();
        offStage();
        stage.dispose();
        stageRef.current = null;
        rig.dispose();
        rigRef.current = null;
        onFrameRef.current = null;
        controls?.removeEventListener('start', onOrbitStart);
        controls?.removeEventListener('change', onOrbitChange);
        controls?.removeEventListener('end', onOrbitEnd);
        tc.removeEventListener('dragging-changed', onDraggingChanged);
        tc.removeEventListener('objectChange', onObjectChange);
        element.removeEventListener('pointerdown', onPointerDown);
        element.removeEventListener('pointerup', onPointerUp);
        tc.detach();
        tc.dispose();
        groupRef.current.clear();
        threeRef.current = null;
        sceneRef.current = null;
        cameraRef.current = null;
        rendererRef.current = null;
        orbitRef.current = null;
        transformRef.current = null;
        fallbackLightsRef.current = null;
        fallbackHemiRef.current = null;
        helpersRef.current = null;
        drawAidRef.current = null;
      };
    },
    [readTransform, cancelTween, stepTween, pickNodeAt]
  );

  // 언더레이 — 바닥에 까는 평면도 이미지.
  //
  // 노드가 아닌 이유: 세션 한정이라 문서에 남지 않고, 선택·경계에 잡히면 "전체
  // 맞춤" 이 수백 m 짜리 그림에 끌려간다. 그래서 보조 그룹에 산다.
  useEffect(() => {
    const THREE = threeRef.current;
    const aid = drawAidRef.current;
    if (!THREE || !aid || !ready) {
      return;
    }

    const previous = aid.userData.underlay as TThree.Mesh | undefined;
    if (previous) {
      aid.remove(previous);
      previous.geometry.dispose();
      const material = previous.material as TThree.MeshBasicMaterial;
      material.map?.dispose();
      material.dispose();
      aid.userData.underlay = undefined;
    }

    if (!underlay) {
      return;
    }

    let cancelled = false;
    const loader = new THREE.TextureLoader();
    loader.load(underlay.url, texture => {
      if (cancelled) {
        texture.dispose();
        return;
      }
      texture.colorSpace = THREE.SRGBColorSpace;
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(underlay.width, underlay.depth),
        new THREE.MeshBasicMaterial({
          map: texture,
          transparent: true,
          opacity: underlay.opacity,
          depthWrite: false,
        })
      );
      // 바닥에 눕히고 2 mm 띄운다 — 슬래브와 같은 높이면 서로를 이겨 얼룩진다.
      plane.rotation.x = -Math.PI / 2;
      plane.position.y = 0.002;
      plane.userData.noBounds = true;
      plane.raycast = () => {};
      aid.add(plane);
      aid.userData.underlay = plane;
    });

    return () => {
      cancelled = true;
    };
  }, [underlay, ready]);

  // 그리는 중인 벽의 고스트. 다음 클릭에서 어디에 벽이 설지 보여 준다.
  useEffect(() => {
    const THREE = threeRef.current;
    const aid = drawAidRef.current;
    if (!THREE || !aid || !ready) {
      return;
    }

    const previous = aid.userData.ghost as TThree.Mesh | undefined;
    if (previous) {
      aid.remove(previous);
      previous.geometry.dispose();
      (previous.material as TThree.Material).dispose();
      aid.userData.ghost = undefined;
    }

    if (!drawPreview) {
      return;
    }

    const dx = drawPreview.to[0] - drawPreview.from[0];
    const dz = drawPreview.to[2] - drawPreview.from[2];
    const span = Math.hypot(dx, dz);
    if (span < 1e-3) {
      return;
    }

    const ghost = new THREE.Mesh(
      new THREE.BoxGeometry(span, GHOST_HEIGHT, drawPreview.thickness),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      })
    );
    ghost.position.set(
      (drawPreview.from[0] + drawPreview.to[0]) / 2,
      GHOST_HEIGHT / 2,
      (drawPreview.from[2] + drawPreview.to[2]) / 2
    );
    // 빌더와 같은 규약 — 로컬 +X 가 길이 방향이다.
    ghost.rotation.y = -Math.atan2(dz, dx);
    ghost.userData.noBounds = true;
    ghost.raycast = () => {};
    aid.add(ghost);
    aid.userData.ghost = ghost;
  }, [drawPreview, ready]);

  // 뷰 API. 프리셋·맞춤은 카메라 뷰를 나온다 — 시점을 옮기면서 "카메라를 통해 보는
  // 중" 이라고 표시하면 배지가 거짓말이 된다.
  useEffect(() => {
    if (!onViewReady) {
      return;
    }
    if (!ready) {
      onViewReady(null);
      return;
    }
    const leaveCamera = () => {
      if (activeCameraRef.current !== null) {
        cbRef.current.onActiveCameraChange?.(null);
      }
    };
    const api: TwinViewApi = {
      preset: (view, opposite = false) => {
        const camera = cameraRef.current;
        const bounds = sceneBounds();
        if (!camera || !bounds) {
          return;
        }
        leaveCamera();
        const distance = frameDistance(bounds.radius, TWIN_DEFAULT_FOV, camera.aspect);
        startTween(presetView(view, opposite, bounds.center, distance));
      },
      fit: ids => {
        const camera = cameraRef.current;
        const pose = readPose();
        const bounds = sceneBounds(ids);
        if (!camera || !pose || !bounds) {
          return;
        }
        leaveCamera();
        const distance = frameDistance(bounds.radius, TWIN_DEFAULT_FOV, camera.aspect);
        const direction: Vec3 = [
          pose.target[0] - pose.eye[0],
          pose.target[1] - pose.eye[1],
          pose.target[2] - pose.eye[2],
        ];
        startTween(fitView(direction, bounds.center, distance));
      },
      currentView: () => {
        const camera = cameraRef.current;
        if (!camera) {
          return {position: [0, 0, 0], quaternion: [0, 0, 0, 1], fov: TWIN_DEFAULT_FOV};
        }
        const q = camera.quaternion;
        return {
          position: [camera.position.x, camera.position.y, camera.position.z],
          quaternion: [q.x, q.y, q.z, q.w],
          fov: camera.fov,
        };
      },
    };
    onViewReady(api);
    return () => onViewReady(null);
  }, [ready, onViewReady, sceneBounds, startTween, readPose]);

  // 몰입 진입·해제. 시작 자리는 진입 순간의 노드·travel 로 정한다 — 그 뒤 노드가
  // 움직여도(따라가기가 아니면) 사람은 제자리에 있어야 한다.
  useEffect(() => {
    const rig = rigRef.current;
    if (!ready || !rig) {
      return;
    }
    if (!immersive) {
      rig.exit();
      return;
    }
    const {nodes: currentNodes, animation: currentAnimation} = latestRef.current;
    const node = immersive.avatarId
      ? currentNodes.find(item => item.id === immersive.avatarId)
      : undefined;
    const spawn = node
      ? spawnFromNode(node, currentAnimation?.[node.id]?.travel ?? 0)
      : ORIGIN_SPAWN;
    rig.enter(immersive, spawn);
  }, [immersive, ready]);

  useEffect(() => {
    if (ready) {
      rigRef.current?.setSettings(vrSettings);
    }
  }, [vrSettings, ready]);

  useEffect(() => {
    if (ready) {
      rigRef.current?.setReadings(
        readings ?? [],
        hud ?? {mode: 'live', status: 'idle'}
      );
    }
  }, [readings, hud, ready]);

  useEffect(() => {
    if (ready && immersiveLabels) {
      rigRef.current?.setLabels(immersiveLabels);
    }
  }, [immersiveLabels, ready]);

  useEffect(() => {
    if (ready) {
      rigRef.current?.setCanFollow(immersiveCanFollow);
    }
  }, [immersiveCanFollow, ready]);

  // 세션은 리그가 선 뒤에 붙는다(`immersive` 효과가 먼저 실행된다 — 선언 순서).
  useEffect(() => {
    if (ready) {
      // 공개 타입은 구조만 적었다. 값은 `navigator.xr.requestSession` 이 낸 세션이다.
      void rigRef.current?.setSession(xrSession as XRSession | null);
    }
  }, [xrSession, ready]);

  useEffect(() => {
    if (!onImmersiveReady) {
      return;
    }
    if (!ready) {
      onImmersiveReady(null);
      return;
    }
    const api: TwinImmersiveApi = {
      requestPointerLock: () => rigRef.current?.requestPointerLock(),
      leave: () => rigRef.current?.leave(),
    };
    onImmersiveReady(api);
    return () => onImmersiveReady(null);
  }, [ready, onImmersiveReady]);

  // 썸네일 캡처. 렌더 루프가 실행 중인 캔버스라 곧바로 읽으면 지워진 버퍼가 나올 수
  // 있어, 읽기 직전에 한 프레임을 강제로 그린다.
  useEffect(() => {
    if (!onCaptureReady) {
      return;
    }
    if (!ready) {
      onCaptureReady(null);
      return;
    }
    onCaptureReady(() => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      if (!renderer || !scene || !camera) {
        return null;
      }
      const gizmo = transformRef.current;
      const attached = gizmo?.object ?? null;
      gizmo?.detach();
      renderer.render(scene, camera);
      const dataUrl = renderer.domElement.toDataURL('image/webp', 0.8);
      if (attached) {
        gizmo?.attach(attached);
      }
      return dataUrl;
    });
    return () => onCaptureReady(null);
  }, [ready, onCaptureReady]);

  // 노드 ↔ 씬 오브젝트 동기화.
  useEffect(() => {
    if (!ready) {
      return;
    }
    const THREE = threeRef.current;
    const scene = sceneRef.current;
    if (!THREE || !scene) {
      return;
    }

    let cancelled = false;
    const map = groupRef.current;
    const liveIds = new Set(nodes.map(node => node.id));

    for (const [id, group] of map) {
      if (liveIds.has(id)) {
        continue;
      }
      if (transformRef.current?.object === group) {
        transformRef.current.detach();
      }
      scene.remove(group);
      disposeChildren(group);
      map.delete(id);
    }

    for (const node of nodes) {
      let group = map.get(node.id);
      if (!group) {
        group = new THREE.Group();
        group.userData.nodeId = node.id;
        scene.add(group);
        map.set(node.id, group);
      }

      const nodeAnimation = animation?.[node.id];
      const urls: GlbUrls = {assetModelUrl, modelContentUrl};
      const signature = geometrySignature(node, nodeAnimation, urls);
      if (group.userData.signature !== signature) {
        group.userData.signature = signature;
        disposeChildren(group);
        group.clear();
        group.userData.cameraHelper = undefined;
        void populate(THREE, group, node, nodeAnimation, urls, () => cancelled);
        // 지오메트리를 다시 만들면 화면 평면도 같이 버려진다. 이미지 텍스처는 노드가 아니라
        // 화면 항목에 붙어 있으므로 텍스처만 다시 얹으면 된다.
        syncScreenPlanes(
          THREE,
          group,
          playbackRef.current.get(node.id)?.texture ?? null
        );
      }

      // 환경 노드 규약 — 지평선까지 덮는 바닥이 클릭을 잡으면 빈 곳 클릭이 전부
      // 바닥 선택이 되고, 수백 m 짜리 하늘이 경계에 들어가면 "맞춤" 이 설비가 아니라
      // 하늘에 맞춰진다.
      const environmental = isEnvironmentNode(node, getParametricBuilder);
      group.userData.environment = environmental;
      if (environmental) {
        group.userData.noBounds = true;
        group.traverse(child => {
          child.userData.noBounds = true;
          (child as TThree.Mesh).raycast = () => {};
        });
      }

      applyTint(group, node.color);
      // 이동은 로컬 +X 를 따른다 — 빌더 규약상 그쪽이 설비의 진행 방향이라,
      // 노드를 돌려 놓으면 이동 방향도 함께 돈다.
      const travel = nodeAnimation?.travel ?? 0;
      const yaw = node.rotation[1] * DEG2RAD;
      group.position.set(
        node.position[0] + Math.cos(yaw) * travel,
        node.position[1],
        node.position[2] - Math.sin(yaw) * travel
      );
      group.rotation.set(
        node.rotation[0] * DEG2RAD,
        node.rotation[1] * DEG2RAD,
        node.rotation[2] * DEG2RAD
      );
      group.scale.set(node.scale[0], node.scale[1], node.scale[2]);
      // 활성 카메라의 본체와 몰입 아바타는 숨긴다 — 시점이 그 안에 있어 렌즈 뒷면·
      // 머리 안쪽만 보인다.
      // 태양 방향 화살표 같은 기즈모는 편집 도구다 — 현장에 표시될 물건이 아니다.
      const gizmoHidden =
        group.userData.gizmo === true && (readOnly || immersive?.mode != null);
      group.visible =
        node.visible &&
        !gizmoHidden &&
        node.id !== activeCameraId &&
        node.id !== avatarId;
      setFlow(THREE, group, nodeAnimation?.flow ?? 0);
      syncCameraHelper(THREE, group, node, showCameraHelpers);
    }

    return () => {
      cancelled = true;
    };
  }, [
    nodes,
    assetModelUrl,
    modelContentUrl,
    ready,
    animation,
    activeCameraId,
    avatarId,
    showCameraHelpers,
    readOnly,
    immersive?.mode,
  ]);

  // 카메라 뷰. 진입은 전환, 같은 카메라의 변형·fov 변경은 즉시 추적, 해제는 fov 만
  // 기본값으로 되돌린다(위치는 두어 "카메라에서 약간 벗어나 둘러보기" 가 된다).
  useEffect(() => {
    if (!ready) {
      return;
    }
    const THREE = threeRef.current;
    const previous = prevActiveRef.current;
    prevActiveRef.current = activeCameraId;
    if (!THREE) {
      return;
    }

    if (activeCameraId === null) {
      // 프리셋·맞춤이 방금 전환을 시작했으면 그쪽이 fov 도 가져간다.
      if (previous !== null && !tweenRef.current) {
        const pose = readPose();
        if (pose && pose.fov !== TWIN_DEFAULT_FOV) {
          startTween({...pose, fov: TWIN_DEFAULT_FOV});
        }
      }
      return;
    }

    const node = nodes.find(item => item.id === activeCameraId);
    const group = groupRef.current.get(activeCameraId);
    if (!node || !group) {
      return;
    }
    group.updateWorldMatrix(true, false);
    const eye = group.localToWorld(new THREE.Vector3(...SCENE_CAMERA_EYE));
    const q = group.getWorldQuaternion(new THREE.Quaternion());
    const view = cameraNodeView(
      [eye.x, eye.y, eye.z],
      [q.x, q.y, q.z, q.w],
      cameraFov(node)
    );
    if (previous !== activeCameraId) {
      startTween(view);
    } else if (tweenRef.current) {
      tweenRef.current.to = view;
    } else {
      applyPose(view);
    }
  }, [ready, activeCameraId, nodes, readPose, startTween, applyPose]);

  // 화면 이미지. 노드별로 텍스처 하나를 들고, 이미지가 바뀌거나 빠질 때만 붙였다 뗀다. 같은 출처의 쿠키
  // 세션으로 읽으므로 CSP `img-src 'self'` 안이다. 못 읽으면 화면을 꺼진 채로 두고 경고를 한 번만 남긴다.
  useEffect(() => {
    if (!ready) {
      return;
    }
    const THREE = threeRef.current;
    if (!THREE) {
      return;
    }
    const playbacks = playbackRef.current;
    const wanted = screenMedia ?? {};

    for (const [id, playback] of playbacks) {
      const media = wanted[id];
      if (media && mediaKey(media) === playback.key) {
        continue;
      }
      playback.texture.dispose();
      playbacks.delete(id);
      const group = groupRef.current.get(id);
      if (group) {
        syncScreenPlanes(THREE, group, null);
      }
    }

    for (const [id, media] of Object.entries(wanted)) {
      if (playbacks.has(id)) {
        continue;
      }
      const texture = loadScreenTexture(THREE, media, {
        // 비율은 첫 화면 사각형으로 정한다(화면이 여럿인 노드도 같은 비율이다).
        aspect: () => {
          const rects = groupRef.current.get(id)?.userData.screenRects as
            readonly ScreenRect[] | undefined;
          const first = rects?.[0];
          return first ? first.width / first.height : undefined;
        },
        onFail: () => {
          const group = groupRef.current.get(id);
          if (group) {
            syncScreenPlanes(THREE, group, null);
          }
        },
      });
      playbacks.set(id, {key: mediaKey(media), texture});
      const group = groupRef.current.get(id);
      if (group) {
        syncScreenPlanes(THREE, group, texture);
      }
    }
  }, [ready, screenMedia, nodes]);

  // 언마운트 시 텍스처 전부 정리. 그룹은 onReady 의 정리 함수가 비운다.
  useEffect(() => {
    const playbacks = playbackRef.current;
    return () => {
      for (const playback of playbacks.values()) {
        playback.texture.dispose();
      }
      playbacks.clear();
    };
  }, []);

  // 흐름 표시자 프레임 루프. 값이 아니라 시간이 굴리는 애니메이션이라 프레임 훅을
  // 탄다 — 나머지는 값이 바뀔 때만 다시 그린다.
  useEffect(() => {
    const onFrame = onFrameRef.current;
    if (!ready || !animation || !onFrame) {
      return;
    }
    const tick = (delta: number) => {
      // 탭이 숨으면 루프가 멈추므로 별도 처리가 필요 없다. 돌아왔을 때의 긴
      // delta 는 advancePhase 가 잘라 낸다.
      for (const [id, group] of groupRef.current) {
        const speed = animation[id]?.flow ?? 0;
        const markers = group.userData.flowMarkers as TThree.Object3D | undefined;
        if (!markers || speed === 0) {
          continue;
        }
        const phase = advancePhase(
          (group.userData.flowPhase as number) ?? 0,
          speed,
          FLOW_SPACING,
          delta
        );
        group.userData.flowPhase = phase;
        const span = FLOW_SPACING * FLOW_MARKERS;
        markers.children.forEach((marker, index) => {
          const offset = ((index + phase) * FLOW_SPACING) % span;
          marker.position.x = offset - span / 2;
        });
      }
    };
    return onFrame(tick);
  }, [ready, animation]);

  // 순찰. 바인딩이 걸리기 전의 씬은 완전히 정지해 있어 설비가 늘어선 사진과 다를 바가
  // 없다. `travel` 기록이 **없는**(물린 적 없는) 노드만 스스로 오간다 — 값이 오면
  // 곧바로 물러난다. 값이 진실이고 순찰은 그 빈자리를 메우는 것이다.
  useEffect(() => {
    const onFrame = onFrameRef.current;
    if (!ready || !onFrame) {
      return;
    }
    let elapsed = 0;
    const tick = (delta: number) => {
      // 탭이 숨었다 돌아왔을 때의 긴 delta 를 그대로 더하면 순간이동한 것처럼 보인다.
      elapsed += Math.min(delta, 0.25);
      let moved = false;
      for (const node of latestRef.current.nodes) {
        if (latestRef.current.animation?.[node.id]?.travel !== undefined) {
          continue;
        }
        const distance = patrolDistance(node);
        if (distance === null) {
          continue;
        }
        const group = groupRef.current.get(node.id);
        if (!group) {
          continue;
        }
        // 이동 방향은 노드의 로컬 +X — 노드를 돌려 놓으면 순찰 경로도 함께 돈다.
        const offset = patrolOffset(distance, elapsed);
        const yaw = node.rotation[1] * DEG2RAD;
        group.position.set(
          node.position[0] + Math.cos(yaw) * offset,
          node.position[1],
          node.position[2] - Math.sin(yaw) * offset
        );
        moved = true;
      }
      if (!moved) {
        // 순찰하는 노드가 하나도 없으면 경과 시간을 쌓아 둘 이유가 없다.
        elapsed = 0;
      }
    };
    return onFrame(tick);
  }, [ready]);

  // 선택 하이라이트 + 짐벌.
  useEffect(() => {
    if (!ready) {
      return;
    }
    const map = groupRef.current;
    const selected = new Set(readOnly ? [] : selectedIds);

    for (const [id, group] of map) {
      // 선택이 상태보다 우선한다. 편집 중에는 "지금 무엇을 골랐는가"가 먼저고,
      // 뷰어에서는 선택이 없으니 자연히 상태색만 남는다.
      const hex = selected.has(id) ? HIGHLIGHT : (statusEmissive?.[id] ?? 0x000000);
      setEmissive(group, hex);
    }

    const tc = transformRef.current;
    if (!tc) {
      return;
    }
    // 짐벌은 마지막으로 고른 하나에만. 여럿을 한 짐벌로 끌면 상대 위치가 뒤틀린다.
    const anchorId = selectedIds[selectedIds.length - 1];
    const anchor = anchorId ? map.get(anchorId) : undefined;
    const node = nodes.find(item => item.id === anchorId);
    // 환경 노드는 원점 고정이다 — 하늘·지면은 씬 전체에 거는 것이라 옮길 자리가 없다.
    if (
      !readOnly &&
      anchor &&
      node &&
      !node.locked &&
      node.visible &&
      !isEnvironmentNode(node, getParametricBuilder)
    ) {
      tc.attach(anchor);
    } else {
      tc.detach();
    }
  }, [selectedIds, nodes, ready, readOnly, statusEmissive]);

  // 환경 적용. 하늘이 서면 조명·안개·배경을 그쪽이 가져가므로 폴백 조명을 끈다 —
  // 둘이 겹치면 과노출로 설비가 하얗게 보인다.
  useEffect(() => {
    const stage = stageRef.current;
    if (!ready || !stage) {
      return;
    }
    stage.apply(environment, {
      readOnly,
      xr: Boolean(xrSession),
      shadows: vrSettings?.shadows ?? TWIN_VR_DEFAULTS.shadows,
    });
    const fallback = fallbackLightsRef.current;
    if (fallback) {
      fallback.visible = !stage.ownsLighting();
    }
    // 하늘 없이 공장동만 놓은 씬. 스테이지가 조명을 안 가졌으니 실내 보정을 여기서
    // 얹지 않으면 지붕 아래가 검게 남는다.
    const hemi = fallbackHemiRef.current;
    if (hemi) {
      hemi.intensity = Math.min(
        FALLBACK_AMBIENT_CEILING,
        FALLBACK_HEMI_INTENSITY + environment.interiorAmbient
      );
    }
  }, [environment, ready, readOnly, xrSession, vrSettings?.shadows]);

  // 그리드·축은 편집 도구다. 뷰어(`readOnly`)와 현장 몰입에서는 현장에 없는 물건이라
  // 숨긴다 — 바닥에 격자가 깔려 있으면 그 순간 현장이 아니라 3D 편집기가 된다.
  useEffect(() => {
    const helpers = helpersRef.current;
    if (helpers) {
      helpers.visible = !readOnly && immersive?.mode == null;
    }
  }, [ready, readOnly, immersive?.mode]);

  useEffect(() => {
    if (ready) {
      transformRef.current?.setMode(transformMode);
    }
  }, [transformMode, ready]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    const tc = transformRef.current;
    if (!tc) {
      return;
    }
    tc.setTranslationSnap(snap ? TWIN_SNAP_STEPS.translate : null);
    tc.setRotationSnap(snap ? TWIN_SNAP_STEPS.rotateDeg * DEG2RAD : null);
    tc.setScaleSnap(snap ? TWIN_SNAP_STEPS.scale : null);
  }, [snap, ready]);

  return (
    <ThreeCanvas
      onReady={onReady}
      xr={xr}
      shadows
      toneMapping="aces"
      backgroundColor={backgroundColor}
      className={className}
    />
  );
}

// --- 씬 오브젝트 조립 -------------------------------------------------------

/** 카메라 노드의 수직 화각(도). 빌더 기본값과 같은 50 으로 되돌아간다. */
function cameraFov(node: TwinNode): number {
  const fov = node.source.kind === 'parametric' ? node.source.params.fov : undefined;
  return typeof fov === 'number' && Number.isFinite(fov) ? fov : 50;
}

/**
 * 카메라 노드에 프러스텀 선을 얹거나 뗀다.
 *
 * 선은 `MeshBuilder` 가 못 그린다(삼각형만). 레이캐스트에서 빼는 이유는 three 의
 * 선 판정 두께(`Line.threshold`)가 기본 1 m 라, 두면 프러스텀 근처를 누를 때마다
 * 카메라가 잡히기 때문이다. `noBounds` 는 맞춤 경계 계산이 건너뛴다.
 */
function syncCameraHelper(
  THREE: typeof TThree,
  group: TThree.Group,
  node: TwinNode,
  show: boolean
): void {
  const existing = group.userData.cameraHelper as TThree.LineSegments | undefined;
  const wanted = show && isSceneCameraNode(node);
  if (!wanted) {
    if (existing) {
      group.remove(existing);
      existing.geometry.dispose();
      (existing.material as TThree.Material).dispose();
      group.userData.cameraHelper = undefined;
    }
    return;
  }
  if (existing) {
    return;
  }
  const params = node.source.kind === 'parametric' ? node.source.params : {};
  const range =
    typeof params.range === 'number' && Number.isFinite(params.range)
      ? params.range
      : 6;
  const lines = frustumLines(
    cameraFov(node),
    cameraAspectRatio(cameraAspectFromParams(params)),
    range
  );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(lines, 3));
  const helper = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({color: FRUSTUM_COLOR})
  );
  helper.raycast = () => {};
  helper.userData.noBounds = true;
  group.add(helper);
  group.userData.cameraHelper = helper;
}

function disposeChildren(root: TThree.Object3D): void {
  root.traverse(child => {
    const mesh = child as TThree.Mesh;
    if (mesh === (root as TThree.Mesh)) {
      return;
    }
    mesh.geometry?.dispose?.();
    const material = mesh.material as TThree.Material | TThree.Material[] | undefined;
    if (Array.isArray(material)) {
      material.forEach(item => item.dispose());
    } else {
      material?.dispose?.();
    }
  });
}

/**
 * GLB 한 장을 받아 온다. 전역 카탈로그와 프로젝트 모델이 갈리는 유일한 자리다 —
 * 그 아래(자리 표시 교체·재질 clone)는 완전히 같아서 한 경로로 흐른다.
 */
function loadGlb(
  source: Extract<TwinNodeSource, {kind: 'asset' | 'model'}>,
  urls: GlbUrls
): Promise<LoadedAsset | null> {
  const url = glbUrl(source, urls);
  // 주소를 모르면 받을 수 없다 — 자리 표시가 남는다.
  if (!url) {
    return Promise.resolve(null);
  }
  return source.kind === 'asset' ? loadTwinAsset(url) : loadTwinModel(url);
}

async function populate(
  THREE: typeof TThree,
  group: TThree.Group,
  node: TwinNode,
  animation: TwinNodeAnimation | undefined,
  urls: GlbUrls,
  cancelled: () => boolean
): Promise<void> {
  const {source} = node;

  if (source.kind === 'primitive') {
    const geometry = buildGeometry(THREE, source.primitive, source.params);
    const material = new THREE.MeshStandardMaterial({
      color: node.color,
      metalness: 0.1,
      roughness: 0.7,
    });
    group.add(new THREE.Mesh(geometry, material));
    return;
  }

  if (source.kind === 'parametric') {
    const mesh = buildParametric(source.builderId, {
      ...source.params,
      ...animation?.params,
    });
    if (!mesh) {
      // 모르는 빌더 — 자리 표시 상자를 둔다. 아무것도 안 그리면 사용자는
      // 노드를 지운 줄 알고, 트리에 남은 항목과 어긋난다.
      group.add(placeholder(THREE));
      return;
    }
    const geometry = toBufferGeometry(THREE, mesh);
    const order = materialOrder(mesh);
    const materials = order.map(key => {
      const surface = MATERIAL_SURFACE[key];
      const material = new THREE.MeshStandardMaterial({
        color: MATERIAL_COLORS[key],
        metalness: surface.metalness,
        roughness: surface.roughness,
      });
      if (key === 'lamp') {
        // 켜진 등기구. 상태색(`setEmissive`)이 이 재질을 덮으면 실내 조명이 알람마다
        // 꺼졌다 켜지므로, 표시를 남겨 그쪽에서 건너뛴다.
        material.emissive.set(MATERIAL_COLORS.lamp);
        material.emissiveIntensity = 1.2;
        material.userData.lamp = true;
      }
      return material;
    });
    const built = new THREE.Mesh(geometry, materials);
    built.castShadow = true;
    built.receiveShadow = true;
    group.add(built);
    // 화면 사각형은 정점이 아니라 별도 기록이다 — 영상 평면이 얹힐 자리.
    group.userData.screenRects = mesh.screens ?? [];
    group.userData.gizmo = mesh.environment?.gizmo === true;
    return;
  }

  // GLB — 전역 카탈로그 에셋이든 프로젝트가 올린 모델이든 여기서 만난다. 둘 다
  // 도착 전까지 자리 표시로 버틴다.
  const holder = placeholder(THREE);
  group.add(holder);

  // 서명을 await 전에 잡아 둔다. 돌아왔을 때 그룹의 서명이 달라졌다면 그 사이
  // 노드가 다른 것으로 바뀐 것이라, 지금 받아 온 것을 붙이면 안 된다.
  const signature = group.userData.signature as string | undefined;
  const loaded = await loadGlb(source, urls);
  if (cancelled() || group.userData.signature !== signature) {
    return;
  }
  if (!loaded) {
    return; // 자리 표시를 남긴다 — 무엇이 안 왔는지는 보여야 한다.
  }
  const instance = await cloneScene(loaded.scene);
  if (cancelled() || group.userData.signature !== signature) {
    return;
  }
  group.remove(holder);
  holder.geometry.dispose();
  (holder.material as TThree.Material).dispose();

  // 재질은 공유하면 한 노드의 하이라이트가 같은 에셋 전부를 물들인다.
  instance.traverse(child => {
    const mesh = child as TThree.Mesh;
    if (!mesh.isMesh) {
      return;
    }
    const material = mesh.material as TThree.Material | TThree.Material[];
    mesh.material = Array.isArray(material)
      ? material.map(item => item.clone())
      : material.clone();
  });
  group.add(instance);
}

/**
 * 흐름 표시자를 붙이거나 뗀다.
 *
 * 벨트 표면 UV 를 굴리는 대신 표시자를 흘려보내는 이유는 둘이다 — 파라메트릭
 * 메시에는 UV 가 없고, "몇 m/s 로 도는가"는 표시자 간격으로 읽는 편이 정확하다.
 */
function setFlow(THREE: typeof TThree, group: TThree.Group, speed: number): void {
  const existing = group.userData.flowMarkers as TThree.Object3D | undefined;

  if (speed === 0) {
    if (existing) {
      group.remove(existing);
      disposeChildren(existing);
      group.userData.flowMarkers = undefined;
    }
    return;
  }

  if (existing) {
    return;
  }

  const markers = new THREE.Group();
  // 레이캐스트에서 빼야 표시자를 클릭했을 때 노드가 아니라 표시자가 잡히는
  // 일이 없다. 노드 id 를 심지 않는 것으로 충분하다(선택은 조상까지 거슬러 오른다).
  const geometry = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  const material = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 0.6,
    roughness: 0.4,
  });
  for (let i = 0; i < FLOW_MARKERS; i++) {
    const marker = new THREE.Mesh(geometry, material);
    // 벨트 위 약간. 정확한 높이는 설비마다 다르지만, 표시자가 하는 말은
    // "이 설비가 이 방향으로 이만큼 빠르게 흐른다"라서 높이는 부차적이다.
    marker.position.set(0, 1.0, 0);
    markers.add(marker);
  }
  group.add(markers);
  group.userData.flowMarkers = markers;
  group.userData.flowPhase = 0;
}

/**
 * 화면 사각형마다 이미지 평면을 얹거나(텍스처 있음) 전부 뗀다(없음).
 *
 * 평면을 화면 상자에 직접 입히지 않는 이유는 파라메트릭 메시에 UV 가 없기
 * 때문이고, 텍스처가 없을 때 평면을 두지 않는 이유는 검은 유리(screen 재질)가
 * 이미 꺼진 화면을 그리고 있기 때문이다. `toneMapped: false` — 발광체처럼 보여야
 * 어두운 씬에서 이미지가 회색으로 가라앉지 않는다.
 */
function syncScreenPlanes(
  THREE: typeof TThree,
  group: TThree.Group,
  texture: TThree.Texture | null
): void {
  const existing = (group.userData.screenPlanes as TThree.Mesh[] | undefined) ?? [];
  for (const plane of existing) {
    group.remove(plane);
    plane.geometry.dispose();
    (plane.material as TThree.Material).dispose();
  }
  group.userData.screenPlanes = undefined;

  const rects = group.userData.screenRects as readonly ScreenRect[] | undefined;
  if (!texture || !rects || rects.length === 0) {
    return;
  }

  const basis = new THREE.Matrix4();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const planes: TThree.Mesh[] = [];
  for (const rect of rects) {
    right.set(rect.right[0], rect.right[1], rect.right[2]);
    up.set(rect.up[0], rect.up[1], rect.up[2]);
    normal.crossVectors(right, up);
    basis.makeBasis(right, up, normal);

    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(rect.width, rect.height),
      new THREE.MeshBasicMaterial({map: texture, toneMapped: false})
    );
    plane.position.set(rect.center[0], rect.center[1], rect.center[2]);
    plane.quaternion.setFromRotationMatrix(basis);
    group.add(plane);
    planes.push(plane);
  }
  group.userData.screenPlanes = planes;
}

function placeholder(THREE: typeof TThree): TThree.Mesh {
  return new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({
      color: '#334155',
      transparent: true,
      opacity: 0.45,
      roughness: 0.9,
    })
  );
}

function forEachMaterial(
  root: TThree.Object3D,
  visit: (material: TThree.MeshStandardMaterial) => void
): void {
  root.traverse(child => {
    const mesh = child as TThree.Mesh;
    if (!mesh.isMesh) {
      return;
    }
    const material = mesh.material as
      TThree.MeshStandardMaterial | TThree.MeshStandardMaterial[];
    if (Array.isArray(material)) {
      material.forEach(visit);
    } else if (material) {
      visit(material);
    }
  });
}

function setEmissive(root: TThree.Object3D, hex: number): void {
  forEachMaterial(root, material => {
    // 켜진 등기구는 상태색이 아니다. 알람이 걸릴 때마다 실내 조명이 꺼졌다 켜지면
    // 무엇이 알람인지 읽히지 않는다.
    if (material.userData.lamp) {
      return;
    }
    material.emissive?.setHex(hex);
    material.emissiveIntensity = hex === 0 ? 0 : 0.35;
  });
}

/**
 * 프리미티브만 노드 색을 그대로 쓴다. 에셋·파라메트릭은 자체 재질이 있어서,
 * 노드 색으로 통째로 덮으면 벨트와 프레임의 구분이 사라진다.
 */
function applyTint(group: TThree.Group, color: string): void {
  const signature = group.userData.signature as string | undefined;
  if (!signature?.startsWith('p|')) {
    return;
  }
  forEachMaterial(group, material => {
    if (`#${material.color.getHexString()}` !== color.toLowerCase()) {
      material.color.set(color);
    }
  });
}
