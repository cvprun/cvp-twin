/**
 * 직렬 관절 체인의 순기구학(FK).
 *
 * 기종은 DH 표가 아니라 **URDF 관절 트리 그대로** 든다 — 관절마다 "부모 기준 원점"과
 * "회전축" 하나다. DH 는 표준·수정 규약과 오프셋 부호를 고를 자리가 있어 거기서
 * 실수하는데, URDF 값은 제조사 파일을 그대로 옮겨 적으면 끝난다(로드맵 D1).
 *
 * 단위는 **길이 m · 각 도(deg)** 다. 각을 도로 두는 이유는 데이터·빌더 파라미터·
 * 트윈 바인딩이 전부 도를 쓰기 때문이다. 라디안은 이 파일 안에서만 쓴다.
 *
 * 로봇 기준틀은 Z-up(URDF 관례)이다. 트윈(Y-up)으로 옮기는 일은 호출자의 몫이다.
 *
 * 이 파일은 `cli/src/robotics/chain.ts` 와 **글자 그대로 같다**(`mirror.sync.test.ts`).
 * import 를 두지 않는다 — 두 빌드가 같은 경로를 풀 수 없다.
 */

export type Vec3 = [number, number, number];

/** 행 우선 3×3 회전 행렬. */
export type Mat3 = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export type JointAxis = 'x' | 'y' | 'z';

export interface JointSpec {
  /** 부모 관절 틀 기준 원점(m). */
  origin: Vec3;
  axis: JointAxis;
  /** 데이터의 각 부호가 축의 오른손 회전과 반대면 -1. */
  sign: 1 | -1;
}

export interface ChainSpec {
  joints: JointSpec[];
  /** 마지막 관절 틀 기준 플랜지 원점(m). 자세는 마지막 관절 틀과 같다. */
  flange: Vec3;
}

/** 강체 틀 — 위치(m)와 자세. */
export interface Frame {
  p: Vec3;
  r: Mat3;
}

/** 플랜지 → TCP 고정 변환. 플랜지 틀 기준이다. */
export interface ToolSpec {
  offset: Vec3;
  rotation: Mat3;
}

export const IDENTITY_MAT3: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export const DEG_TO_RAD = Math.PI / 180;
export const RAD_TO_DEG = 180 / Math.PI;

export function identityFrame(): Frame {
  return {p: [0, 0, 0], r: [...IDENTITY_MAT3] as Mat3};
}

export function mat3Multiply(a: Mat3, b: Mat3): Mat3 {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

export function mat3Transpose(a: Mat3): Mat3 {
  return [a[0], a[3], a[6], a[1], a[4], a[7], a[2], a[5], a[8]];
}

export function mat3Apply(a: Mat3, v: Vec3): Vec3 {
  return [
    a[0] * v[0] + a[1] * v[1] + a[2] * v[2],
    a[3] * v[0] + a[4] * v[1] + a[5] * v[2],
    a[6] * v[0] + a[7] * v[1] + a[8] * v[2],
  ];
}

/** 주축 둘레 회전(라디안). */
export function axisRotation(axis: JointAxis, rad: number): Mat3 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  switch (axis) {
    case 'x':
      return [1, 0, 0, 0, c, -s, 0, s, c];
    case 'y':
      return [c, 0, s, 0, 1, 0, -s, 0, c];
    case 'z':
      return [c, -s, 0, s, c, 0, 0, 0, 1];
  }
}

/** 회전 벡터(라디안, 축×각) → 행렬. 로드리게스 공식. */
export function rotvecToMatrix(v: Vec3): Mat3 {
  const angle = Math.hypot(v[0], v[1], v[2]);
  if (angle < 1e-12) {
    return [...IDENTITY_MAT3] as Mat3;
  }
  const x = v[0] / angle;
  const y = v[1] / angle;
  const z = v[2] / angle;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  return [
    t * x * x + c,
    t * x * y - s * z,
    t * x * z + s * y,
    t * x * y + s * z,
    t * y * y + c,
    t * y * z - s * x,
    t * x * z - s * y,
    t * y * z + s * x,
    t * z * z + c,
  ];
}

/** 행렬 → 회전 벡터(라디안). 180° 근처도 안전하다. */
export function matrixToRotvec(r: Mat3): Vec3 {
  const trace = r[0] + r[4] + r[8];
  const cosAngle = Math.max(-1, Math.min(1, (trace - 1) / 2));
  const angle = Math.acos(cosAngle);
  if (angle < 1e-9) {
    return [0, 0, 0];
  }
  if (Math.PI - angle < 1e-6) {
    // 180° — 사인이 0 이라 비대칭 성분으로 축을 못 읽는다. 대각선에서 축을 복원한다.
    const x = Math.sqrt(Math.max(0, (r[0] + 1) / 2));
    const y = Math.sqrt(Math.max(0, (r[4] + 1) / 2));
    const z = Math.sqrt(Math.max(0, (r[8] + 1) / 2));
    // 부호는 비대각 성분의 부호를 따른다(축의 전체 부호는 180° 에서 뜻이 없다).
    const sy = r[1] + r[3] < 0 ? -1 : 1;
    const sz = r[2] + r[6] < 0 ? -1 : 1;
    return [x * angle, sy * y * angle, sz * z * angle];
  }
  const k = angle / (2 * Math.sin(angle));
  return [(r[7] - r[5]) * k, (r[2] - r[6]) * k, (r[3] - r[1]) * k];
}

/** 두 틀의 합성 a ∘ b (b 는 a 의 로컬). */
export function composeFrames(a: Frame, b: Frame): Frame {
  const p = mat3Apply(a.r, b.p);
  return {
    p: [a.p[0] + p[0], a.p[1] + p[1], a.p[2] + p[2]],
    r: mat3Multiply(a.r, b.r),
  };
}

/**
 * 관절각(도)으로 각 관절 틀을 낸다. 결과는 관절 수 + 1 개 — 마지막이 플랜지다.
 * i 번째 틀은 "i 번째 관절이 회전한 뒤" 의 틀이라, 그 관절에 붙은 링크가 이 틀을 따른다.
 */
export function forwardFrames(chain: ChainSpec, qDeg: readonly number[]): Frame[] {
  const frames: Frame[] = [];
  let current = identityFrame();
  chain.joints.forEach((joint, index) => {
    const angle = (qDeg[index] ?? 0) * joint.sign * DEG_TO_RAD;
    current = composeFrames(current, {
      p: joint.origin,
      r: axisRotation(joint.axis, angle),
    });
    frames.push(current);
  });
  frames.push(composeFrames(current, {p: chain.flange, r: [...IDENTITY_MAT3] as Mat3}));
  return frames;
}

/** 플랜지 틀. */
export function flangeOf(chain: ChainSpec, qDeg: readonly number[]): Frame {
  const frames = forwardFrames(chain, qDeg);
  return frames[frames.length - 1];
}

/** TCP 틀 = 플랜지 ∘ 도구. */
export function tcpOf(
  chain: ChainSpec,
  qDeg: readonly number[],
  tool: ToolSpec
): Frame {
  return composeFrames(flangeOf(chain, qDeg), {p: tool.offset, r: tool.rotation});
}

/**
 * 도구 변환의 길이를 바꾼다 — 방향은 그대로 두고 평행 이동을 비례 배율한다.
 * 평행 이동이 0 인 도구(기본 TCP = 플랜지)는 `direction`(플랜지 로컬) 으로 민다.
 */
export function toolWithLength(
  tool: ToolSpec,
  lengthM: number,
  direction: Vec3 = [0, 0, 1]
): ToolSpec {
  const current = Math.hypot(tool.offset[0], tool.offset[1], tool.offset[2]);
  if (current < 1e-9) {
    const d = Math.hypot(direction[0], direction[1], direction[2]) || 1;
    return {
      offset: [
        (direction[0] / d) * lengthM,
        (direction[1] / d) * lengthM,
        (direction[2] / d) * lengthM,
      ],
      rotation: tool.rotation,
    };
  }
  const k = lengthM / current;
  return {
    offset: [tool.offset[0] * k, tool.offset[1] * k, tool.offset[2] * k],
    rotation: tool.rotation,
  };
}
