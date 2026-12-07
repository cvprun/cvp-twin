/**
 * 헤드셋 컨트롤러 — 레이·커서를 그리고, 어느 손이 무엇을 눌렀는지 알려 준다.
 *
 * 도메인을 모른다. "트리거가 무슨 뜻인가" 는 호출측이 정한다(트윈은 `immersive-rig.ts`).
 * 두 경로가 있다:
 *
 * - 트리거·그립은 three 가 컨트롤러 객체에 다시 쏘아 주는 `selectstart`/`selectend`/
 *   `squeezestart` 이벤트로 받는다. 손 추적의 핀치도 여기로 온다.
 * - 나머지 버튼·스틱은 매 프레임 `inputSource.gamepad` 를 읽어 edge·축으로 넘긴다
 *   (`lib/xr/input.ts`). 이벤트가 없는 입력이다.
 *
 * 컨트롤러 객체는 `parent`(리그) 아래에 둔다 — 카메라와 같은 부모여야 리그를 옮길 때
 * 손도 같이 간다. 모델은 그리지 않는다(`XRControllerModelFactory` 는 CDN 을 친다).
 */

import {hasGamepad, pressedEdges, readGamepad, type XrPadState} from '@/lib/xr/input';

import type * as THREE from 'three';

export type ThreeModule = typeof import('three');

export type XrHand = 'left' | 'right' | 'none';

export type Vec3 = readonly [number, number, number];

export interface XrRay {
  origin: Vec3;
  direction: Vec3;
}

export interface StickAxes {
  x: number;
  y: number;
}

export interface XrControllerHandlers {
  onSelectStart?: (hand: XrHand) => void;
  onSelectEnd?: (hand: XrHand) => void;
  onSqueezeStart?: (hand: XrHand) => void;
  /** 게임패드 폴링 한 프레임. `edges` 는 이번 프레임에 새로 눌린 버튼 인덱스. */
  onPad?: (
    hand: XrHand,
    edges: number[],
    axes: StickAxes,
    prevAxes: StickAxes,
    dt: number
  ) => void;
}

export interface XrControllers {
  /** 그 손의 레이(월드). 연결된 컨트롤러가 없으면 null. */
  rayFrom: (hand: XrHand) => XrRay | null;
  /** 커서를 레이 위 그 거리에 둔다. null 이면 레이 끝. */
  setCursor: (hand: XrHand, distance: number | null) => void;
  /** 그립 공간(손바닥). 손목 패널이 매달리는 자리. */
  grip: (hand: XrHand) => THREE.Object3D | null;
  /**
   * 짧은 진동. 액추에이터가 없는 기기·브라우저에서는 아무 일도 없다 —
   * 진동은 있으면 좋은 것이지, 없다고 동작이 갈리면 안 되는 것이다.
   */
  pulse: (hand: XrHand, strength: number, ms: number) => void;
  tick: (dt: number) => void;
  dispose: () => void;
}

/** 레이 길이(m). 텔레포트 최대 거리보다 길 필요는 없다 — 바닥 교점은 수식이 푼다. */
export const RAY_LENGTH = 3;
const CURSOR_RADIUS = 0.012;
const STICK_X = 2;
const STICK_Y = 3;

/** 쿼터니언으로 벡터를 돌린다(three 없이). */
function rotate(q: {x: number; y: number; z: number; w: number}, v: Vec3): Vec3 {
  const [vx, vy, vz] = v;
  const {x, y, z, w} = q;
  // t = 2 * cross(q.xyz, v); v' = v + w * t + cross(q.xyz, t)
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx),
  ];
}

export function attachControllers(
  three: ThreeModule,
  renderer: THREE.WebGLRenderer,
  parent: THREE.Object3D,
  handlers: XrControllerHandlers
): XrControllers {
  const disposers: (() => void)[] = [];
  const byIndex: {
    controller: THREE.Object3D;
    grip: THREE.Object3D;
    cursor: THREE.Object3D;
  }[] = [];
  const hands = new Map<number, XrHand>();
  const sourceOf = new Map<number, XRInputSource>();

  for (const index of [0, 1]) {
    const controller = renderer.xr.getController(index);
    const grip = renderer.xr.getControllerGrip(index);

    const rayGeometry = new three.BufferGeometry().setFromPoints([
      new three.Vector3(0, 0, 0),
      new three.Vector3(0, 0, -RAY_LENGTH),
    ]);
    const rayMaterial = new three.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.6,
    });
    const ray = new three.Line(rayGeometry, rayMaterial);
    const cursorGeometry = new three.SphereGeometry(CURSOR_RADIUS, 8, 8);
    const cursorMaterial = new three.MeshBasicMaterial({color: 0xffffff});
    const cursor = new three.Mesh(cursorGeometry, cursorMaterial);
    cursor.position.set(0, 0, -RAY_LENGTH);
    // 보조 오브젝트는 피킹·맞춤 경계에서 뺀다 — 안 그러면 레이를 가리켜 레이를 잡는다.
    ray.raycast = () => {};
    cursor.raycast = () => {};
    ray.userData.noBounds = true;
    cursor.userData.noBounds = true;
    controller.add(ray);
    controller.add(cursor);
    parent.add(controller);
    parent.add(grip);
    byIndex[index] = {controller, grip, cursor};

    const onConnected = (event: {data?: XRInputSource}) => {
      const source = event.data;
      if (source) {
        hands.set(index, source.handedness);
        sourceOf.set(index, source);
      }
    };
    const onDisconnected = () => {
      hands.delete(index);
      sourceOf.delete(index);
    };
    const onSelectStart = () => handlers.onSelectStart?.(hands.get(index) ?? 'none');
    const onSelectEnd = () => handlers.onSelectEnd?.(hands.get(index) ?? 'none');
    const onSqueezeStart = () => handlers.onSqueezeStart?.(hands.get(index) ?? 'none');
    controller.addEventListener('connected', onConnected as never);
    controller.addEventListener('disconnected', onDisconnected);
    controller.addEventListener('selectstart', onSelectStart);
    controller.addEventListener('selectend', onSelectEnd);
    controller.addEventListener('squeezestart', onSqueezeStart);

    disposers.push(() => {
      controller.removeEventListener('connected', onConnected as never);
      controller.removeEventListener('disconnected', onDisconnected);
      controller.removeEventListener('selectstart', onSelectStart);
      controller.removeEventListener('selectend', onSelectEnd);
      controller.removeEventListener('squeezestart', onSqueezeStart);
      controller.remove(ray);
      controller.remove(cursor);
      parent.remove(controller);
      parent.remove(grip);
      rayGeometry.dispose();
      rayMaterial.dispose();
      cursorGeometry.dispose();
      cursorMaterial.dispose();
    });
  }

  const indexOf = (hand: XrHand): number => {
    for (const [index, value] of hands) {
      if (value === hand) {
        return index;
      }
    }
    return -1;
  };

  // 게임패드 폴링. 입력 소스마다 이전 스냅샷을 따로 든다.
  const previous = new WeakMap<XRInputSource, XrPadState>();
  const position = new three.Vector3();
  const quaternion = new three.Quaternion();

  return {
    rayFrom: hand => {
      const index = indexOf(hand);
      const entry = byIndex[index];
      if (!entry) {
        return null;
      }
      entry.controller.updateMatrixWorld(true);
      entry.controller.getWorldPosition(position);
      entry.controller.getWorldQuaternion(quaternion);
      return {
        origin: [position.x, position.y, position.z],
        direction: rotate(quaternion, [0, 0, -1]),
      };
    },
    setCursor: (hand, distance) => {
      const entry = byIndex[indexOf(hand)];
      entry?.cursor.position.set(0, 0, -(distance ?? RAY_LENGTH));
    },
    grip: hand => byIndex[indexOf(hand)]?.grip ?? null,
    pulse: (hand, strength, ms) => {
      const index = indexOf(hand);
      const source = index < 0 ? undefined : sourceOf.get(index);
      const actuator = source?.gamepad?.hapticActuators?.[0];
      // 없는 기기가 흔하다(손 추적·일부 브라우저). 실패도 삼킨다 — 진동이 안 된다고
      // 게임이 멈출 이유가 없다.
      void actuator?.pulse?.(strength, ms)?.catch?.(() => {});
    },
    tick: dt => {
      if (!handlers.onPad) {
        return;
      }
      for (const [index, source] of sourceOf) {
        if (!hasGamepad(source)) {
          continue;
        }
        const pad = readGamepad(source.gamepad);
        const prev = previous.get(source) ?? null;
        previous.set(source, pad);
        const axes = {x: pad.axes[STICK_X] ?? 0, y: pad.axes[STICK_Y] ?? 0};
        const prevAxes = {x: prev?.axes[STICK_X] ?? 0, y: prev?.axes[STICK_Y] ?? 0};
        handlers.onPad(
          hands.get(index) ?? 'none',
          pressedEdges(prev, pad),
          axes,
          prevAxes,
          dt
        );
      }
    },
    dispose: () => {
      disposers.forEach(fn => fn());
      disposers.length = 0;
      hands.clear();
      sourceOf.clear();
    },
  };
}
