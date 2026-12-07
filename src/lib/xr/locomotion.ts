/**
 * 헤드셋 안에서 몸을 옮기는 수학 — 텔레포트·스냅 턴·스무스 이동.
 *
 * 전부 "리그" 를 옮긴다. 리그는 카메라의 부모 `Group` 이고, XR 헤드 포즈는 그 위에
 * 더해진다. 그래서 방 안에서 한 걸음 옆에 선 사람의 머리는 리그 원점에서 떨어져
 * 있다 — 회전·텔레포트의 축을 리그 원점으로 잡으면 몸이 원을 그리며 휘둘리고
 * 목표점 옆에 내려선다. 축은 언제나 **머리의 XZ** 다.
 *
 * three 를 모른다. 벡터는 `[x, y, z]` 튜플이다.
 */

export type Vec3 = readonly [number, number, number];

/** 스냅 턴 한 번의 각도(도). Quest 기본 앱들의 관례. */
export const SNAP_TURN_DEG = 30;
/** 텔레포트 최대 수평 거리(m). 이보다 멀면 레이가 바닥에 닿아도 대상이 아니다. */
export const TELEPORT_MAX_M = 12;
/** 스무스 이동 속도(m/s). 성인 보행 속도. */
export const SMOOTH_SPEED = 1.4;
/** 스냅 턴 스틱 데드존. 넘는 순간에만 한 번 돈다. */
export const SNAP_DEADZONE = 0.5;
/** 스무스 이동 스틱 데드존. */
export const SMOOTH_DEADZONE = 0.15;
/** 한 프레임에 적용할 최대 시간(s). 탭이 숨었다 돌아온 긴 delta 가 순간이동이 되지 않게. */
const MAX_STEP_S = 0.1;

/**
 * 레이와 바닥(y = floorY)의 교점. 레이가 아래를 향하지 않거나, 교점이 수평으로
 * `maxHorizontal` 보다 멀면 null.
 */
export function floorHit(
  origin: Vec3,
  direction: Vec3,
  maxHorizontal = TELEPORT_MAX_M,
  floorY = 0
): Vec3 | null {
  const [ox, oy, oz] = origin;
  const [dx, dy, dz] = direction;
  if (dy >= -1e-6) {
    return null;
  }
  const t = (floorY - oy) / dy;
  if (t < 0) {
    return null;
  }
  const hit: Vec3 = [ox + dx * t, floorY, oz + dz * t];
  if (Math.hypot(hit[0] - ox, hit[2] - oz) > maxHorizontal) {
    return null;
  }
  return hit;
}

/**
 * 스냅 턴의 발화. 스틱이 데드존을 **넘는 순간**만 ±1 이고, 붙들고 있으면 0 이다 —
 * 붙든 채로 매 프레임 돌면 30° 가 아니라 팽이가 된다.
 */
export function snapTurnEdge(
  prevX: number,
  x: number,
  deadzone = SNAP_DEADZONE
): -1 | 0 | 1 {
  if (Math.abs(prevX) >= deadzone || Math.abs(x) < deadzone) {
    return 0;
  }
  return x > 0 ? 1 : -1;
}

/**
 * 스무스 이동 한 프레임의 변위(m). 스틱 앞(y 음수)이 머리가 보는 쪽이다.
 *
 * `headYaw` 는 리그 yaw 를 포함한 월드 yaw(rad, three 의 `rotation.y` 규약: 0 이면
 * −Z 를 본다). 데드존 안은 움직이지 않고, 대각선은 정규화해 곧게 걷는 것보다 빨라지지
 * 않게 한다.
 */
export function smoothStep(
  headYaw: number,
  x: number,
  y: number,
  dt: number,
  speed = SMOOTH_SPEED,
  deadzone = SMOOTH_DEADZONE
): Vec3 {
  const sx = Math.abs(x) < deadzone ? 0 : x;
  const sy = Math.abs(y) < deadzone ? 0 : y;
  const length = Math.hypot(sx, sy);
  if (length === 0) {
    return [0, 0, 0];
  }
  const scale = Math.min(1, length) / length;
  const step = speed * Math.min(dt, MAX_STEP_S);
  const forward = -sy * scale * step;
  const right = sx * scale * step;
  // yaw 0 → 앞 (0, 0, −1), 오른쪽 (1, 0, 0).
  const fx = -Math.sin(headYaw);
  const fz = -Math.cos(headYaw);
  const rx = Math.cos(headYaw);
  const rz = -Math.sin(headYaw);
  return [fx * forward + rx * right, 0, fz * forward + rz * right];
}

/**
 * 머리가 `target` 위에 서도록 하는 리그 위치. `headOffsetXZ` 는 리그 원점에서 머리까지의
 * 수평 오프셋(리그 좌표계가 아니라 **월드** 축 기준)이다.
 */
export function teleportRig(target: Vec3, headOffsetXZ: [number, number]): Vec3 {
  return [target[0] - headOffsetXZ[0], target[1], target[2] - headOffsetXZ[1]];
}

/**
 * 리그를 `pivotXZ`(월드) 를 축으로 `angle` 만큼 돌린다. 축점의 월드 위치는 그대로다 —
 * 머리를 축으로 돌면 사람은 제자리에서 몸만 돌린 것처럼 느낀다.
 */
export function rotateRigAround(
  rigPosition: Vec3,
  rigYaw: number,
  pivotXZ: [number, number],
  angle: number
): {position: Vec3; yaw: number} {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = rigPosition[0] - pivotXZ[0];
  const dz = rigPosition[2] - pivotXZ[1];
  // y 축 회전: x' = x·cos + z·sin, z' = −x·sin + z·cos (three `rotation.y` 와 같은 방향).
  const x = pivotXZ[0] + dx * cos + dz * sin;
  const z = pivotXZ[1] - dx * sin + dz * cos;
  return {position: [x, rigPosition[1], z], yaw: rigYaw + angle};
}
