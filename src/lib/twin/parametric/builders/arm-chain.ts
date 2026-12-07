/**
 * 관절 체인 공용 헬퍼.
 *
 * 행렬 스택 없이 관절 위치를 삼각함수로 누적하는 로봇팔 빌더들이 같은 계산을
 * 공유한다. 좌표 표현은 두 겹이다:
 *
 * - **팔 평면**(planeDir/planeNormal/planeLateral) — 선회(j1) 이후의 링크는
 *   "전방과 Y 가 만드는 수직면" 안의 2D 문제다. 어깨·팔꿈치까지는 이걸로 충분하다.
 * - **Basis**(정규직교 3축) — 손목부터는 롤이 끼어들어 평면을 벗어난다. 로컬 축
 *   회전(roll/pitch/spin)으로 자세를 누적하고, MeshBuilder 가 받는 오일러
 *   (Ry·Rx·Rz)로는 `eulerOf` 가 되돌린다.
 */
import type {Rotation} from '@/lib/twin/parametric/mesh';

/** 관절 좌표. MeshBuilder 의 `at`(Vec3) 과 모양이 같아 그대로 넘길 수 있다. */
export type P3 = [number, number, number];

export function step(from: P3, d: P3, t: number): P3 {
  return [from[0] + d[0] * t, from[1] + d[1] * t, from[2] + d[2] * t];
}

export function mid(a: P3, b: P3): P3 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
}

/** 선회 yaw 가 만드는 팔 평면 안에서, 수직에서 angle 만큼 앞으로 기운 방향. */
export function planeDir(yaw: number, angle: number): P3 {
  return [
    Math.cos(yaw) * Math.sin(angle),
    Math.cos(angle),
    -Math.sin(yaw) * Math.sin(angle),
  ];
}

/** 링크 축에 수직이면서 팔 평면 안에 있는 방향. 케이블 덕트를 등쪽에 붙일 때 쓴다. */
export function planeNormal(yaw: number, angle: number): P3 {
  return [
    Math.cos(yaw) * Math.cos(angle),
    -Math.sin(angle),
    -Math.sin(yaw) * Math.cos(angle),
  ];
}

/** 팔 평면의 관절 축(좌우) 방향. */
export function planeLateral(yaw: number): P3 {
  return [-Math.sin(yaw), 0, -Math.cos(yaw)];
}

/**
 * 정규직교 3축 자세. MeshBuilder 회전(Ry·Rx·Rz)의 세 열과 같은 뜻이다 —
 * `x`/`y`/`z` 가 그 회전을 먹인 로컬 +X/+Y/+Z 의 월드 방향.
 */
export interface Basis {
  x: P3;
  y: P3;
  z: P3;
}

function blend(a: P3, sa: number, b: P3, sb: number): P3 {
  return [a[0] * sa + b[0] * sb, a[1] * sa + b[1] * sb, a[2] * sa + b[2] * sb];
}

/** 로컬 +Y(링크 축) 둘레 회전 — 롤. 링크가 뻗는 방향은 그대로다. */
export function rollBasis(b: Basis, angle: number): Basis {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {x: blend(b.x, c, b.z, -s), y: b.y, z: blend(b.x, s, b.z, c)};
}

/** 로컬 +X(관절 축) 둘레 회전 — 굽힘. 오일러 `x` 와 같은 부호 규약이다. */
export function pitchBasis(b: Basis, angle: number): Basis {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {x: b.x, y: blend(b.y, c, b.z, s), z: blend(b.y, -s, b.z, c)};
}

/** 로컬 +Z 둘레 회전. */
export function spinBasis(b: Basis, angle: number): Basis {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return {x: blend(b.x, c, b.y, s), y: blend(b.x, -s, b.y, c), z: b.z};
}

/**
 * MeshBuilder 오일러 → Basis. 로컬 축 회전을 y → x → z 순으로 먹이는 것이
 * `rotationMatrix` 의 R = Ry·Rx·Rz 와 정확히 같은 합성이다.
 */
export function basisOf(rotation: Rotation): Basis {
  let b: Basis = {x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1]};
  b = rollBasis(b, rotation.y ?? 0);
  b = pitchBasis(b, rotation.x ?? 0);
  b = spinBasis(b, rotation.z ?? 0);
  return b;
}

export interface BendFloorOptions {
  /** 전완의 수직 기울기(라디안). */
  tilt: number;
  /** 전완 롤(라디안). */
  roll: number;
  /** 원하는 손목 굽힘각(라디안). */
  bend: number;
  /** 굽힘점(손목 중심)의 높이. */
  anchorY: number;
  /** 굽힘점에서 도구 끝까지의 길이. */
  span: number;
  /** 도구 끝이 지켜야 할 높이. */
  floor: number;
}

/**
 * 손목 굽힘의 바닥 리밋. 기울기 tilt·롤 roll 에서 굽힘 b 를 적용한 도구 방향의
 * y 성분은 cos(tilt)·cos(b) − cos(roll)·sin(tilt)·sin(b) = amp·cos(b − psi) 로
 * 접히므로, anchorY + span·y ≥ floor 는 허용 구간 [psi − delta, psi + delta] 가
 * 된다. 호출자가 굽힘점을 먼저 floor 위로 띄워 두면(1단 리밋) 구간이 비지 않는다.
 */
export function clampBendToFloor(options: BendFloorOptions): number {
  const {tilt, roll, span, anchorY, floor} = options;
  const dropLimit = (floor - anchorY) / span;
  const ampA = Math.cos(tilt);
  const ampB = -Math.cos(roll) * Math.sin(tilt);
  const amp = Math.hypot(ampA, ampB);
  const bend = Math.atan2(Math.sin(options.bend), Math.cos(options.bend));
  if (dropLimit <= -amp) {
    return bend;
  }
  const psi = Math.atan2(ampB, ampA);
  const delta = Math.acos(Math.max(-1, Math.min(1, amp > 1e-9 ? dropLimit / amp : -1)));
  // 구간 클램프는 감은 각(atan2) 차이로 잰다 — 경계가 ±180° 를 넘어가면
  // 산술 클램프가 반대편 경계로 붙인다.
  const off = Math.atan2(Math.sin(bend - psi), Math.cos(bend - psi));
  if (Math.abs(off) <= delta) {
    return bend;
  }
  return psi + Math.sign(off) * delta;
}

/**
 * Basis → MeshBuilder 오일러. 각도 자체는 입력과 다를 수 있어도 자세는 같다 —
 * 파트 배치는 자세만 본다.
 */
export function eulerOf(b: Basis): Rotation {
  const sx = -b.z[1];
  const x = Math.asin(Math.max(-1, Math.min(1, sx)));
  if (Math.abs(Math.cos(x)) < 1e-6) {
    // 짐벌 자세(로컬 Z 가 수직): y 와 z 가 한 자유도로 겹친다. z 를 0 으로
    // 고정하고 남은 각을 전부 y 에 실으면 같은 자세로 재조합된다.
    return {x, y: Math.atan2(-b.x[2], b.x[0]), z: 0};
  }
  return {x, y: Math.atan2(b.z[0], b.z[2]), z: Math.atan2(b.x[1], b.y[1])};
}
