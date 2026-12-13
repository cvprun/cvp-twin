/**
 * 몰입 리그 — 카메라의 부모가 되어 사람을 씬 안에 세우는 상태 기계.
 *
 * 데스크톱(포인터 락 + WASD)과 VR(XR 세션)이 같은 리그를 쓴다. three 가 XR 카메라에
 * `camera.parent` 의 월드 행렬을 곱해 주므로, 리그를 옮기는 것이 곧 사람을 옮기는
 * 것이다 — 텔레포트·스틱·따라가기·WASD 가 전부 "리그 이동" 하나로 통일된다.
 *
 * 회전·텔레포트의 축은 언제나 **머리의 XZ** 다. 방 안에서 한 걸음 옆에 선 사람의
 * 머리는 리그 원점에서 떨어져 있어, 원점을 축으로 돌리면 몸이 휘둘리고 목표점 옆에
 * 내려선다.
 *
 * three 는 인자로 받는다(`TwinCanvas` 가 `await import('three')` 한 것을 넘긴다).
 * 그래서 스텁만으로 테스트된다.
 */

import {shouldIgnoreHotkey} from '@/editor/hooks/useTwinEditorHotkeys';
import {
  applyLook,
  IDLE_KEYS,
  keyToMove,
  stepWalk,
  type MoveKeys,
} from '@/lib/twin/first-person';
import type {
  SpawnPose,
  TwinImmersiveExitReason,
  TwinImmersiveState,
} from '@/lib/twin/immersive';
import type {TwinPick} from '@/lib/twin/scene-pick';
import {
  clampEyeLift,
  EYE_LIFT_STEP,
  TWIN_VR_DEFAULTS,
  type TwinVrSettings,
} from '@/lib/twin/vr-settings';
import {resolveTwinXrActions, type TwinXrAction} from '@/lib/twin/xr-bindings';
import {
  layoutTwinPanel,
  type ImmersiveHud,
  STATUS_TONE,
  TWIN_PANEL_PX,
  TWIN_PANEL_WIDTH_M,
  twinPanelCommand,
  type TwinPanelCommand,
  type TwinPanelLabels,
  type TwinPanelReading,
} from '@/lib/twin/xr-panel';
import {attachControllers, type XrControllers, type XrHand} from '@/lib/xr/controllers';
import {createLabelBoard, type LabelBoard, type LabelLine} from '@/lib/xr/label-board';
import {
  floorHit,
  rotateRigAround,
  smoothStep,
  teleportRig,
  type Vec3,
} from '@/lib/xr/locomotion';
import {drawPanel, hitWidget, PANEL_THEME, type PanelWidget} from '@/lib/xr/panel';
import {createPanelMesh, type PanelMesh} from '@/lib/xr/panel-mesh';

import type * as THREE from 'three';

export type ThreeModule = typeof import('three');

/** 리그가 필요한 캔버스 자원. `OrbitControls` 는 쓰는 멤버만 좁혔다(스텁 가능). */
export interface ImmersiveRigContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls?: {enabled: boolean; target: THREE.Vector3; update: () => void};
  /** 노드 id → 씬 그룹. 따라가기가 매 프레임 읽는다. */
  groupOf: (nodeId: string) => THREE.Object3D | undefined;
  /** 레이가 맞힌 노드(`lib/twin/scene-pick.ts`). 라벨 보드·핀이 쓴다. */
  pickNode?: (raycaster: THREE.Raycaster) => TwinPick | null;
  /** 노드 이름. 라벨 보드의 제목. */
  nameOf?: (nodeId: string) => string;
  /**
   * 씬에 이미 바닥이 깔려 있는가(`ground-plane` 환경 노드). 참이면 리그의 임시
   * 바닥을 넣지 않는다 — 같은 높이에 두 면이 겹치면 z-fight 로 깜빡인다.
   * 텔레포트는 y = 0 평면 수식으로 풀리므로(`lib/xr/locomotion.ts`) 어느 쪽이든 같다.
   */
  hasGround?: () => boolean;
}

export type {ImmersiveHud} from '@/lib/twin/xr-panel';

export interface ImmersiveRigCallbacks {
  /** 리그가 스스로 나갔다(나가기 버튼·세션 종료). 페이지는 상태를 비운다. */
  onExit: (reason: TwinImmersiveExitReason) => void;
  /** 포인터 락이 잡히거나 풀렸다. 페이지는 안내 오버레이를 표시하거나 치운다. */
  onLockChange?: (locked: boolean) => void;
  /** 손목 패널에서 이동 방식을 바꿨다. 페이지가 저장하고 `setSettings` 로 되돌려 준다. */
  onSettingsChange?: (patch: Partial<TwinVrSettings>) => void;
  /** 손목 패널에서 따라가기를 바꿨다. 페이지가 `immersive.follow` 를 바꾼다. */
  onFollowChange?: (follow: boolean) => void;
}

export interface ImmersiveRig {
  readonly active: boolean;
  /** 궤도 카메라를 저장하고 리그 아래로 카메라를 옮긴다. 이미 들어와 있으면 자리만 바꾼다. */
  enter: (state: TwinImmersiveState, spawn: SpawnPose) => void;
  /** 카메라를 원래 자리로 돌린다. 들어와 있지 않으면 아무 일도 없다. */
  exit: () => void;
  /** 사용자가 나가기를 골랐다 — `exit()` 후 `onExit('user')`. */
  leave: () => void;
  /**
   * XR 세션을 렌더러에 붙인다(`null` 이면 뗀다). `local-floor` 를 못 받으면 `local` 로
   * 재시도하고 눈높이만큼 리그를 올린다. 둘 다 안 되면 세션을 끝낸다.
   */
  setSession: (session: XRSession | null) => Promise<void>;
  setSettings: (settings: TwinVrSettings) => void;
  /** 읽기 값·제공자 상태. 손목 패널·라벨 보드가 그린다(내용이 같으면 다시 그리지 않는다). */
  setReadings: (readings: readonly TwinPanelReading[], hud: ImmersiveHud) => void;
  /** 패널·라벨 문구(i18n). 없으면 패널을 그리지 않는다. */
  setLabels: (labels: TwinPanelLabels) => void;
  /** 따라갈 캐릭터가 있는가 — 패널의 따라가기 토글을 켠다. */
  setCanFollow: (canFollow: boolean) => void;
  /** 데스크톱: 캔버스에 포인터 락을 청한다(사용자 제스처 안에서만 성공한다). */
  requestPointerLock: () => void;
  isPointerLocked: () => boolean;
  /** 매 프레임. `ThreeCanvas` 의 프레임 훅이 부른다. */
  tick: (dt: number) => void;
  /**
   * 몰입 중이면 사람이 서 있는 자리, 아니면 `null`. 그림자·먼지가 따라갈 초점이다 —
   * 씬 전체(수백 m)를 그림자 한 장에 담으면 다 흐릿하다.
   */
  position: () => Vec3 | null;
  dispose: () => void;
}

/** 몰입 중에만 까는 바닥면의 한 변(m). 그리드(80 m)보다 넓어 지평선까지 덮는다. */
const GROUND_SIZE = 400;
/** 그리드 선과 z-fight 하지 않게 약간 아래. */
const GROUND_Y = -0.01;
const GROUND_COLOR = 0x111827;
const RING_COLOR = 0x38bdf8;
const DEG2RAD = Math.PI / 180;
/** 손목 패널: 왼손 그립 공간에서의 자리(손등 위)와 기울기. */
const PANEL_OFFSET: Vec3 = [0, 0.06, -0.08];
const PANEL_TILT = -Math.PI / 3;
/** 라벨에 싣는 읽기 줄 수. 그 이상은 상태 오버레이가 보여 준다. */
const LABEL_MAX_LINES = 5;
/** 패널·라벨을 가리키는 손. 텔레포트는 양손 다 된다. */
const POINTER_HAND: XrHand = 'right';
/**
 * 이 아래의 실측 눈높이는 "아직 포즈가 없다"로 읽는다(m). 세션 첫 프레임들은 참조 공간
 * 원점(y = 0)을 그대로 주고, 그 값으로 맞추면 리그가 캐릭터 키만큼 통째로 솟는다.
 */
const MIN_TRACKED_EYE = 0.4;

interface SavedCamera {
  position: Vec3;
  up: Vec3;
  fov: number;
  order: string;
  target: Vec3 | null;
  controlsEnabled: boolean;
}

/** 쿼터니언의 수평 회전(yaw, rad). three `rotation.y` 규약(0 = −Z). */
function yawOf(q: {x: number; y: number; z: number; w: number}): number {
  const fx = -(2 * (q.x * q.z + q.w * q.y));
  const fz = -(1 - 2 * (q.x * q.x + q.y * q.y));
  return Math.atan2(-fx, -fz);
}

export function createImmersiveRig(
  three: ThreeModule,
  ctx: ImmersiveRigContext,
  callbacks: ImmersiveRigCallbacks
): ImmersiveRig {
  const {scene, camera, renderer, controls} = ctx;

  const rig = new three.Group();
  rig.name = 'immersive-rig';
  scene.add(rig);

  const groundGeometry = new three.PlaneGeometry(GROUND_SIZE, GROUND_SIZE);
  const groundMaterial = new three.MeshLambertMaterial({color: GROUND_COLOR});
  const ground = new three.Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = GROUND_Y;
  // 텔레포트는 수식(y = 0 평면)으로 풀고, 이 면은 눈에 보이는 바닥일 뿐이다 — 피킹·
  // 맞춤 경계에서 뺀다.
  ground.raycast = () => {};
  ground.userData.noBounds = true;

  // 텔레포트 목표 링. 트리거를 쥔 동안 바닥 교점에 선다.
  const ringGeometry = new three.RingGeometry(0.25, 0.32, 32);
  const ringMaterial = new three.MeshBasicMaterial({
    color: RING_COLOR,
    side: three.DoubleSide,
    transparent: true,
    opacity: 0.85,
  });
  const ring = new three.Mesh(ringGeometry, ringMaterial);
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  ring.raycast = () => {};
  ring.userData.noBounds = true;

  let active = false;
  let state: TwinImmersiveState | null = null;
  let settings: TwinVrSettings = TWIN_VR_DEFAULTS;
  let saved: SavedCamera | null = null;
  /** 리그의 기준 yaw. 시작 방향이고, 따라가기 중에는 캐릭터 yaw + 스냅 턴 누적이다. */
  let baseYaw = 0;
  /** 따라가기 중 스냅 턴이 쌓이는 곳. 캐릭터 yaw 를 매 프레임 덮어쓰므로 따로 든다. */
  let turnOffset = 0;
  let eyeHeight = 0;
  /** `local` 참조 공간 폴백일 때 리그를 올리는 높이. `local-floor` 면 0. */
  let floorLift = 0;
  /**
   * 시점 높이 맞춤(m) — 헤드셋 실측 눈높이가 캐릭터보다 **낮을 때만** 그 차이.
   *
   * 앉아서 쓰거나 바닥 기준이 어긋난 헤드셋에서는 실측이 1.2 m 언저리로 오고, 그러면
   * 현장이 실제보다 커 보이고 조작반 화면이 머리 위로 밀려난다. 반대쪽(키가 큰 사람)은
   * 건드리지 않는다 — 헤드셋이 아는 높이가 캐릭터 키보다 정확하다는 원칙은 그대로다.
   */
  let autoLift = 0;
  /** 실제로 리그에 더해 둔 보정(자동 + 설정). 증분으로만 고쳐 y 가 어긋나지 않게. */
  let eyeLift = 0;
  /** 자동 맞춤은 세션마다 한 번이다. 게임 중에 시점이 튀면 안 된다. */
  let eyeCalibrated = false;
  /** 데스크톱 시선 — 기준 yaw 에 상대적인 yaw 와 pitch. */
  let look = {yaw: 0, pitch: 0};
  let keys: MoveKeys = {...IDLE_KEYS};
  let locked = false;
  let disposers: (() => void)[] = [];

  // XR
  let xrSession: XRSession | null = null;
  let xrControllers: XrControllers | null = null;
  /** 트리거를 쥔 손. 놓는 순간 링 자리로 텔레포트한다. */
  let teleportHand: XrHand | null = null;
  let teleportTarget: Vec3 | null = null;
  /** 우리가 끝낸 세션의 `end` 는 나가기 사유가 아니다. */
  let endingSession = false;

  // 패널 · 라벨
  let readings: readonly TwinPanelReading[] = [];
  let hud: ImmersiveHud = {mode: 'live', status: 'idle'};
  let labels: TwinPanelLabels | null = null;
  let canFollow = false;
  let panel: PanelMesh | null = null;
  let panelVisible = false;
  let panelWidgets: PanelWidget[] = [];
  let panelDirty = true;
  let hoverWidgetId: string | null = null;
  /** 트리거가 패널 위에서 눌렸다 — 놓을 때 클릭이 된다(텔레포트 아님). */
  let panelPress = false;
  let label: LabelBoard | null = null;
  let hoverNode: TwinPick | null = null;
  let pinnedNode: string | null = null;
  let pinnedPoint: Vec3 | null = null;

  const element = renderer.domElement;
  const headPosition = new three.Vector3();
  const headQuaternion = new three.Quaternion();
  const raycaster = new three.Raycaster();
  const rayOrigin = new three.Vector3();
  const rayDirection = new three.Vector3();

  const isLocked = () =>
    typeof document !== 'undefined' && document.pointerLockElement === element;

  const placeRig = (x: number, y: number, z: number) => {
    rig.position.set(x, y + floorLift + eyeLift, z);
  };

  /** 설정과 자동 맞춤을 합친 보정. VR 밖에서는 0 이다(데스크톱은 캐릭터 눈높이를 쓴다). */
  const wantedEyeLift = () => (state?.mode === 'vr' ? autoLift + settings.eyeLift : 0);

  const applyEyeLift = (next: number) => {
    if (next === eyeLift) {
      return;
    }
    rig.position.y += next - eyeLift;
    eyeLift = next;
  };

  /** 머리의 월드 위치·yaw. 세션 중에는 XR 카메라, 아니면 뷰어 카메라. */
  const head = () => {
    const source = renderer.xr.isPresenting ? renderer.xr.getCamera() : camera;
    source.getWorldPosition(headPosition);
    source.getWorldQuaternion(headQuaternion);
    return {
      x: headPosition.x,
      y: headPosition.y,
      z: headPosition.z,
      yaw: yawOf(headQuaternion),
    };
  };

  // ── 데스크톱 입력 ──────────────────────────────────────────────────────

  const onPointerLockChange = () => {
    const next = isLocked();
    if (next === locked) {
      return;
    }
    locked = next;
    if (!locked) {
      keys = {...IDLE_KEYS};
    }
    callbacks.onLockChange?.(locked);
  };

  const onMouseMove = (event: MouseEvent) => {
    if (!locked || state?.mode !== 'desktop') {
      return;
    }
    look = applyLook(
      {position: [0, 0, 0], yaw: look.yaw, pitch: look.pitch},
      event.movementX,
      event.movementY
    );
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (shouldIgnoreHotkey(event.target)) {
      return;
    }
    const move = keyToMove(event.code);
    if (!move || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    keys = {...keys, [move]: true};
    if (locked) {
      // 화살표가 페이지를 스크롤하지 않게. 락 밖에서는 브라우저 몫이다.
      event.preventDefault();
    }
  };

  const onKeyUp = (event: KeyboardEvent) => {
    const move = keyToMove(event.code);
    if (move) {
      // 포커스가 어디 있든 놓은 키는 놓는다 — 아니면 입력 위젯으로 갔다 온 뒤 걷기가 멈추지 않는다.
      keys = {...keys, [move]: false};
    }
  };

  const attachDesktop = () => {
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('mousemove', onMouseMove);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    disposers.push(() => {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    });
  };

  const detachDesktop = () => {
    disposers.forEach(fn => fn());
    disposers = [];
  };

  // ── XR ────────────────────────────────────────────────────────────────

  const applyAction = (action: TwinXrAction, dt: number) => {
    if (action.type === 'exit') {
      leave();
      return;
    }
    const h = head();
    if (action.type === 'snapTurn') {
      const angle = action.dir * settings.snapDeg * DEG2RAD;
      if (state?.follow) {
        turnOffset += angle;
        return;
      }
      const turned = rotateRigAround(
        [rig.position.x, rig.position.y, rig.position.z],
        baseYaw,
        [h.x, h.z],
        angle
      );
      rig.position.set(turned.position[0], turned.position[1], turned.position[2]);
      baseYaw = turned.yaw;
      return;
    }
    const step = smoothStep(h.yaw, action.x, action.y, dt, settings.speed);
    rig.position.set(
      rig.position.x + step[0],
      rig.position.y + step[1],
      rig.position.z + step[2]
    );
  };

  const onSessionEnd = () => {
    detachXr();
    if (endingSession) {
      endingSession = false;
      return;
    }
    if (active) {
      exit();
      callbacks.onExit('session-end');
    }
  };

  const endSession = () => {
    const session = xrSession;
    if (!session) {
      return;
    }
    endingSession = true;
    void session.end().catch(() => {
      endingSession = false;
    });
  };

  const detachXr = () => {
    if (xrSession) {
      xrSession.removeEventListener('end', onSessionEnd);
    }
    xrControllers?.dispose();
    xrControllers = null;
    xrSession = null;
    teleportHand = null;
    teleportTarget = null;
    ring.visible = false;
    scene.remove(ring);
    panel?.dispose();
    panel = null;
    panelVisible = false;
    panelWidgets = [];
    hoverWidgetId = null;
    panelPress = false;
    label?.dispose();
    label = null;
    hoverNode = null;
    pinnedNode = null;
    pinnedPoint = null;
    applyEyeLift(0);
    autoLift = 0;
    eyeCalibrated = false;
    if (floorLift !== 0) {
      rig.position.y -= floorLift;
      floorLift = 0;
    }
  };

  /** 노드 하나의 라벨 줄 — 이름 + 읽기 최대 5줄(상태색). */
  const labelLines = (nodeId: string): LabelLine[] => {
    const own = readings.filter(reading => reading.nodeId === nodeId);
    const name = ctx.nameOf?.(nodeId) ?? own[0]?.nodeName ?? nodeId;
    const lines: LabelLine[] = [{text: name}];
    if (own.length === 0) {
      lines.push({text: labels?.noReadings ?? '', tone: 'muted'});
    }
    own.slice(0, LABEL_MAX_LINES).forEach(reading => {
      lines.push({
        text: `${reading.slot}  ${reading.label}`,
        tone: STATUS_TONE[reading.status],
      });
    });
    return lines;
  };

  /** 노드 그룹의 꼭대기 — 패널에서 핀한 라벨이 서는 자리. */
  const anchorOf = (nodeId: string): Vec3 | null => {
    const group = ctx.groupOf(nodeId);
    if (!group) {
      return null;
    }
    const box = new three.Box3().setFromObject(group);
    return [
      group.position.x,
      box.isEmpty() ? group.position.y : box.max.y,
      group.position.z,
    ];
  };

  const togglePin = (nodeId: string, point: Vec3) => {
    if (pinnedNode === nodeId) {
      pinnedNode = null;
      pinnedPoint = null;
      return;
    }
    pinnedNode = nodeId;
    pinnedPoint = point;
  };

  const applyCommand = (command: TwinPanelCommand) => {
    switch (command.type) {
      case 'exit':
        leave();
        return;
      case 'toggleSmooth':
        callbacks.onSettingsChange?.({smooth: !settings.smooth});
        return;
      case 'toggleFollow':
        callbacks.onFollowChange?.(!(state?.follow ?? false));
        return;
      case 'toggleShadows':
        callbacks.onSettingsChange?.({shadows: !settings.shadows});
        return;
      case 'nudgeEye':
        callbacks.onSettingsChange?.({
          eyeLift: clampEyeLift(settings.eyeLift + command.dir * EYE_LIFT_STEP),
        });
        return;
      case 'pin': {
        const point = anchorOf(command.nodeId);
        if (point) {
          pinnedNode = command.nodeId;
          pinnedPoint = point;
        }
      }
    }
  };

  const attachXr = (session: XRSession) => {
    xrSession = session;
    session.addEventListener('end', onSessionEnd);
    scene.add(ring);
    panel = createPanelMesh(three, {widthM: TWIN_PANEL_WIDTH_M, px: TWIN_PANEL_PX});
    panel.mesh.visible = false;
    panelDirty = true;
    label = createLabelBoard(three);
    scene.add(label.object);
    xrControllers = attachControllers(three, renderer, rig, {
      onSelectStart: hand => {
        // 우선순위: 손목 패널 > 라벨 핀 > 텔레포트.
        if (hand === POINTER_HAND && hoverWidgetId) {
          panelPress = true;
          return;
        }
        if (hand === POINTER_HAND && hoverNode) {
          togglePin(hoverNode.nodeId, hoverNode.point);
          return;
        }
        if (state?.follow) {
          return;
        }
        teleportHand = hand;
        teleportTarget = null;
      },
      onSqueezeStart: hand => {
        if (hand === 'left') {
          panelVisible = !panelVisible;
          panelDirty = true;
        }
      },
      onSelectEnd: hand => {
        if (hand === POINTER_HAND && panelPress) {
          panelPress = false;
          const widget = panelWidgets.find(item => item.id === hoverWidgetId);
          const command = widget ? twinPanelCommand(widget) : null;
          if (command) {
            applyCommand(command);
            panelDirty = true;
          }
          return;
        }
        if (teleportHand !== hand) {
          return;
        }
        if (teleportTarget) {
          const h = head();
          const next = teleportRig(teleportTarget, [
            h.x - rig.position.x,
            h.z - rig.position.z,
          ]);
          placeRig(next[0], next[1], next[2]);
        }
        teleportHand = null;
        teleportTarget = null;
        ring.visible = false;
        xrControllers?.setCursor(hand, null);
      },
      onPad: (hand, edges, axes, prevAxes, dt) => {
        const actions = resolveTwinXrActions(
          {hand, edges, axes, prevAxes},
          {smooth: settings.smooth},
          state?.follow ?? false
        );
        actions.forEach(action => applyAction(action, dt));
      },
    });
  };

  const setSession: ImmersiveRig['setSession'] = async session => {
    if (xrSession && xrSession !== session) {
      detachXr();
    }
    if (!session) {
      return;
    }
    try {
      // 지난 세션이 `local` 로 떨어졌으면 렌더러에 그 값이 남아 있다(three 는 세션마다
      // 되돌리지 않는다). 그대로 두면 다음 세션이 소리 없이 바닥 기준을 잃고, 머리가
      // 리그 원점에 붙어 시점이 바닥으로 내려앉는다.
      renderer.xr.setReferenceSpaceType('local-floor');
      await renderer.xr.setSession(session);
    } catch {
      // `local-floor` 거절. 바닥 기준 없이 머리 높이만 있는 참조 공간으로 재시도하고,
      // 캐릭터 눈높이만큼 리그를 올린다.
      try {
        renderer.xr.setReferenceSpaceType('local');
        await renderer.xr.setSession(session);
        floorLift = eyeHeight;
        rig.position.y += floorLift;
      } catch {
        void session.end().catch(() => {});
        if (active) {
          exit();
          callbacks.onExit('session-end');
        }
        return;
      }
    }
    attachXr(session);
  };

  /** 레이 위의 거리. 커서를 닿은 자리에 두는 데 쓴다. */
  const distanceTo = (origin: Vec3, point: Vec3) =>
    Math.hypot(point[0] - origin[0], point[1] - origin[1], point[2] - origin[2]);

  /** 손목 패널을 왼손 그립에 매달고, 내용이 바뀌었으면 다시 그린다. */
  const syncPanel = (controllers: XrControllers) => {
    if (!panel) {
      return;
    }
    const grip = controllers.grip('left');
    if (grip && panel.mesh.parent !== grip) {
      grip.add(panel.mesh);
      panel.mesh.position.set(PANEL_OFFSET[0], PANEL_OFFSET[1], PANEL_OFFSET[2]);
      panel.mesh.rotation.set(PANEL_TILT, 0, 0);
    }
    panel.mesh.visible = panelVisible && grip !== null;
    if (panelDirty && labels) {
      const current = panel;
      panelWidgets = layoutTwinPanel(
        {
          mode: hud.mode,
          status: hud.status,
          alarms: readings.filter(reading => reading.status === 'alarm'),
          smooth: settings.smooth,
          follow: state?.follow ?? false,
          shadows: settings.shadows,
          canFollow,
          eyeLift: settings.eyeLift,
        },
        labels
      );
      current.redraw((context, size) =>
        drawPanel(context, panelWidgets, size, PANEL_THEME, hoverWidgetId)
      );
      panelDirty = false;
    }
  };

  /** 라벨 보드 — 핀이 있으면 핀, 아니면 호버. */
  const syncLabel = () => {
    if (!label) {
      return;
    }
    const nodeId = pinnedNode ?? hoverNode?.nodeId ?? null;
    const point = pinnedNode ? pinnedPoint : (hoverNode?.point ?? null);
    if (!nodeId || !point) {
      label.setVisible(false);
      return;
    }
    const h = head();
    label.setLines(labelLines(nodeId));
    label.place(point, [h.x, h.y, h.z]);
    label.setVisible(true);
  };

  /**
   * 시점 높이 맞춤 — 세션이 서고 머리 포즈가 처음 잡히는 프레임에 한 번.
   *
   * `local` 폴백에서는 하지 않는다. 그쪽은 `floorLift` 가 이미 캐릭터 눈높이로
   * 정규화한 뒤라, 여기서 또 올리면 두 번 올라간다.
   */
  const calibrateEye = () => {
    if (eyeCalibrated || floorLift !== 0 || !renderer.xr.isPresenting) {
      return;
    }
    const measured = head().y - rig.position.y;
    if (!Number.isFinite(measured) || measured <= MIN_TRACKED_EYE) {
      // 아직 포즈가 없다(원점에 머무는 첫 프레임들). 다음 프레임에 다시 본다.
      return;
    }
    eyeCalibrated = true;
    autoLift = Math.max(0, eyeHeight - measured);
    applyEyeLift(wantedEyeLift());
  };

  const tickXr = (dt: number) => {
    const controllers = xrControllers;
    if (!controllers) {
      return;
    }
    calibrateEye();
    controllers.tick(dt);
    syncPanel(controllers);

    // 오른손 레이: 패널 > 설비 > 바닥 순으로 하나만 잡는다.
    const previousHover = hoverWidgetId;
    hoverWidgetId = null;
    hoverNode = null;
    const pointerRay = controllers.rayFrom(POINTER_HAND);
    let pointerCursor: number | null = null;
    if (pointerRay) {
      rayOrigin.set(pointerRay.origin[0], pointerRay.origin[1], pointerRay.origin[2]);
      rayDirection.set(
        pointerRay.direction[0],
        pointerRay.direction[1],
        pointerRay.direction[2]
      );
      raycaster.set(rayOrigin, rayDirection);
      const panelHit = panel?.mesh.visible ? panel.hitUv(raycaster) : null;
      if (panelHit && panel) {
        hoverWidgetId =
          hitWidget(panelWidgets, panelHit.u, panelHit.v, panel.size)?.id ?? null;
        pointerCursor = panelHit.distance;
      } else if (!panelPress) {
        const pick = ctx.pickNode?.(raycaster) ?? null;
        if (pick) {
          hoverNode = pick;
          pointerCursor = distanceTo(pointerRay.origin, pick.point);
        }
      }
    }
    if (hoverWidgetId !== previousHover) {
      panelDirty = true;
    }

    if (teleportHand) {
      const ray = controllers.rayFrom(teleportHand);
      const blocked =
        teleportHand === POINTER_HAND && (hoverWidgetId !== null || hoverNode !== null);
      const hit = ray && !blocked ? floorHit(ray.origin, ray.direction) : null;
      teleportTarget = hit;
      ring.visible = hit !== null;
      if (hit && ray) {
        ring.position.set(hit[0], hit[1] + 0.005, hit[2]);
        controllers.setCursor(teleportHand, distanceTo(ray.origin, hit));
      } else if (teleportHand !== POINTER_HAND) {
        controllers.setCursor(teleportHand, null);
      }
    }
    if (teleportHand !== POINTER_HAND || !teleportTarget) {
      controllers.setCursor(POINTER_HAND, pointerCursor);
    }
    syncLabel();
  };

  // ── 진입 · 해제 · 프레임 ──────────────────────────────────────────────

  const enter: ImmersiveRig['enter'] = (next, spawn) => {
    if (!active) {
      saved = {
        position: [camera.position.x, camera.position.y, camera.position.z],
        up: [camera.up.x, camera.up.y, camera.up.z],
        fov: camera.fov,
        order: camera.rotation.order,
        target: controls
          ? [controls.target.x, controls.target.y, controls.target.z]
          : null,
        controlsEnabled: controls?.enabled ?? false,
      };
      if (controls) {
        controls.enabled = false;
      }
      if (!ctx.hasGround?.()) {
        scene.add(ground);
      }
      rig.add(camera);
      camera.up.set(0, 1, 0);
      // yaw 먼저, pitch 다음 — 고개를 든 채로 돌아도 지평선이 기운 채 돌지 않는다.
      camera.rotation.order = 'YXZ';
      active = true;
      attachDesktop();
    }
    state = next;
    panelDirty = true;
    baseYaw = spawn.yaw;
    turnOffset = 0;
    eyeHeight = spawn.eyeHeight;
    // 새 자리·새 키다. 자동 맞춤은 다음 XR 프레임에 다시 잰다.
    autoLift = 0;
    eyeCalibrated = false;
    eyeLift = wantedEyeLift();
    placeRig(spawn.position[0], spawn.position[1], spawn.position[2]);
    rig.rotation.set(0, baseYaw, 0);
    look = {yaw: 0, pitch: 0};
    keys = {...IDLE_KEYS};
    camera.position.set(0, next.mode === 'desktop' ? eyeHeight : 0, 0);
    camera.rotation.set(0, 0, 0);
  };

  const leave = () => {
    exit();
    callbacks.onExit('user');
  };

  const exit: ImmersiveRig['exit'] = () => {
    if (!active || !saved) {
      return;
    }
    detachDesktop();
    if (xrSession) {
      endSession();
      detachXr();
    }
    if (isLocked() && typeof document.exitPointerLock === 'function') {
      document.exitPointerLock();
    }
    locked = false;
    rig.remove(camera);
    scene.remove(ground);
    camera.rotation.order = saved.order as THREE.Euler['order'];
    camera.rotation.set(0, 0, 0);
    camera.position.set(saved.position[0], saved.position[1], saved.position[2]);
    camera.up.set(saved.up[0], saved.up[1], saved.up[2]);
    if (camera.fov !== saved.fov) {
      camera.fov = saved.fov;
      camera.updateProjectionMatrix();
    }
    if (controls && saved.target) {
      controls.target.set(saved.target[0], saved.target[1], saved.target[2]);
      controls.enabled = saved.controlsEnabled;
      camera.lookAt(controls.target);
      controls.update();
    }
    active = false;
    state = null;
    saved = null;
  };

  const tick: ImmersiveRig['tick'] = dt => {
    if (!active || !state) {
      return;
    }
    if (state.mode === 'vr') {
      tickXr(dt);
      // 패널 '나가기'·B/Y 가 이 프레임에 리그를 내렸을 수 있다.
      if (!active || !state) {
        return;
      }
    }
    if (state.follow && state.avatarId) {
      const group = ctx.groupOf(state.avatarId);
      if (group) {
        // 그룹 위치에는 travel 이 이미 더해져 있다(`TwinCanvas` 노드 동기화).
        placeRig(group.position.x, group.position.y, group.position.z);
        baseYaw = group.rotation.y - Math.PI / 2 + turnOffset;
      }
    } else if (state.mode === 'desktop' && locked) {
      // 데스크톱은 `WALK_SPEED`(기본값)를 쓴다. `settings.speed` 는 헤드셋 안의 스틱
      // 이동 속도이고, 그쪽은 멀미 때문에 보행 속도에 머물러야 한다 — 화면에서 답답한
      // 것을 고치려고 그 값을 올리면 VR 이 대신 대가를 치른다.
      const pose = stepWalk(
        {
          position: [rig.position.x, rig.position.y, rig.position.z],
          yaw: baseYaw + look.yaw,
          pitch: look.pitch,
        },
        keys,
        dt
      );
      rig.position.set(pose.position[0], pose.position[1], pose.position[2]);
    }
    rig.rotation.set(0, baseYaw, 0);
    if (state.mode === 'desktop') {
      camera.rotation.set(look.pitch, look.yaw, 0);
    }
  };

  return {
    get active() {
      return active;
    },
    enter,
    exit,
    leave,
    setSession,
    setSettings: next => {
      if (
        next.smooth !== settings.smooth ||
        next.shadows !== settings.shadows ||
        next.eyeLift !== settings.eyeLift
      ) {
        panelDirty = true;
      }
      settings = next;
      applyEyeLift(wantedEyeLift());
    },
    setReadings: (next, nextHud) => {
      readings = next;
      hud = nextHud;
      // 알람 목록은 값이 바뀌면 달라진다 — 위젯 서명 비교는 그리기 비용과 비슷해 매번 다시 그린다.
      panelDirty = true;
    },
    setLabels: next => {
      labels = next;
      panelDirty = true;
    },
    setCanFollow: next => {
      if (next !== canFollow) {
        panelDirty = true;
      }
      canFollow = next;
    },
    requestPointerLock: () => {
      if (
        active &&
        state?.mode === 'desktop' &&
        typeof element.requestPointerLock === 'function'
      ) {
        element.requestPointerLock();
      }
    },
    isPointerLocked: () => locked,
    position: () => (active ? [rig.position.x, rig.position.y, rig.position.z] : null),
    tick,
    dispose: () => {
      exit();
      scene.remove(rig);
      groundGeometry.dispose();
      groundMaterial.dispose();
      ringGeometry.dispose();
      ringMaterial.dispose();
    },
  };
}
