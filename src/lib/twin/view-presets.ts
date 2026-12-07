/**
 * View 메뉴의 축 프리셋·맞춤·전환 보간 — 순수 수학.
 *
 * 캔버스는 씬 경계(중심·반지름)와 지금 카메라 자세만 넘긴다. 어디에 서서 어디를
 * 볼지는 여기서 정하므로 렌더러 없이 검증된다.
 */
import type {Vec3} from '@/lib/modeler/types';

import type {CameraView} from '@/lib/twin/view-camera';

export type PresetAxis = 'top' | 'front' | 'side';

/** `ThreeCanvas` 가 만드는 카메라의 화각. 카메라 뷰를 나오면 이 값으로 돌아온다. */
export const TWIN_DEFAULT_FOV = 45;

/** 전환 시간. 더 길면 프리셋을 연달아 누를 때 답답하고, 더 짧으면 어디로 갔는지 놓친다. */
export const TWIN_VIEW_TWEEN_MS = 300;

/** 화면 가장자리 여백 비율(`thumbnailCamera` 와 같은 값). */
const FIT_MARGIN = 0.08;

/** 위·아래 뷰에서 시선과 up 이 평행해지지 않게 비끼는 비율(점군 캔버스와 같다). */
const TOP_TILT = 0.12;

const WORLD_UP: Vec3 = [0, 1, 0];
const DEG2RAD = Math.PI / 180;

/**
 * 반지름 `radius` 의 구가 화면에 꽉 차는 거리.
 *
 * 세로 화각과 가로 화각 중 **좁은 쪽**에 맞춘다 — 세로로 긴 뷰포트에서는 가로
 * 화각이 더 좁아, 세로만 맞추면 좌우가 잘린다.
 */
export function frameDistance(
  radius: number,
  vFovDeg: number,
  aspect: number,
  margin = FIT_MARGIN
): number {
  const vFov = vFovDeg * DEG2RAD;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(aspect, 1e-6));
  const fov = Math.min(vFov, hFov);
  return (Math.max(radius, 1e-3) / Math.sin(fov / 2)) * (1 + margin);
}

/** 축 프리셋의 자세. `opposite` 는 반대면(Bottom·Back·Left). */
export function presetView(
  view: PresetAxis,
  opposite: boolean,
  center: Vec3,
  distance: number,
  fov = TWIN_DEFAULT_FOV
): CameraView {
  const s = opposite ? -1 : 1;
  const [cx, cy, cz] = center;
  let eye: Vec3;
  if (view === 'top') {
    eye = [cx, cy + s * distance, cz + distance * TOP_TILT];
  } else if (view === 'front') {
    eye = [cx, cy, cz + s * distance];
  } else {
    eye = [cx + s * distance, cy, cz];
  }
  return {eye, target: center, up: WORLD_UP, fov};
}

/**
 * 지금 보는 방향을 유지한 채 `center` 를 `distance` 에서 본다(맞춤).
 * 방향이 없으면(시선 길이 0) 기본 3/4 뷰 방향을 쓴다.
 */
export function fitView(
  direction: Vec3,
  center: Vec3,
  distance: number,
  fov = TWIN_DEFAULT_FOV
): CameraView {
  const length = Math.hypot(direction[0], direction[1], direction[2]);
  const dir: Vec3 =
    length > 1e-6
      ? [direction[0] / length, direction[1] / length, direction[2] / length]
      : normalize([-14, -11, -16]);
  return {
    eye: [
      center[0] - dir[0] * distance,
      center[1] - dir[1] * distance,
      center[2] - dir[2] * distance,
    ],
    target: center,
    up: WORLD_UP,
    fov,
  };
}

function normalize(v: Vec3): Vec3 {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec(a: Vec3, b: Vec3, t: number): Vec3 {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/** smoothstep. 출발·도착이 부드러워야 화면이 "던져지는" 느낌이 없다. */
export function easeInOut(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

/** 두 자세 사이의 보간. `t` 는 0~1 의 시간 비율이고 완화는 여기서 건다. */
export function interpolateView(a: CameraView, b: CameraView, t: number): CameraView {
  const k = easeInOut(t);
  const up = lerpVec(a.up, b.up, k);
  return {
    eye: lerpVec(a.eye, b.eye, k),
    target: lerpVec(a.target, b.target, k),
    // 서로 반대인 up 을 섞으면 길이가 0 이 될 수 있다 — 그때는 도착 up 을 쓴다.
    up: Math.hypot(up[0], up[1], up[2]) < 1e-6 ? b.up : normalize(up),
    fov: lerp(a.fov, b.fov, k),
  };
}
