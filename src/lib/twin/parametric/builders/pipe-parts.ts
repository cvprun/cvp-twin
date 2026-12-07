/**
 * 배관 계열(배관 런 · 헤더 · 랙 · 스풀 · 펌프 · 밸브 · 굴뚝)이 함께 쓰는 파트.
 *
 * 플랜지와 핸드휠은 배관이 배관으로 읽히게 하는 거의 전부다. 빌더마다 따로 그리면 같은 150A 플랜지가 설비마다
 * 다른 두께 · 다른 볼트 수로 생겨 나란히 놓았을 때 어긋나 보인다. 그래서 모양을 한곳에서 정한다.
 *
 * 방향은 여섯 축(`'x' | '-x' | 'y' | '-y' | 'z' | '-z'`)만 받는다. 배관은 직교로만 꺾이고, 축을 이름으로
 * 받으면 회전을 손으로 합성하다 생기는 실수(볼트 원이 플랜지 면에서 벗어나는 것)가 없다.
 */
import type {MeshBuilder, Rotation} from '@/lib/twin/parametric/mesh';
import type {MaterialKey, Vec3} from '@/lib/twin/parametric/types';

export type Axis = 'x' | '-x' | 'y' | '-y' | 'z' | '-z';

interface AxisFrame {
  /** 축 방향 단위 벡터. */
  dir: Vec3;
  /** 축과 직교하는 두 단위 벡터 — 볼트 원 · 스포크를 펼치는 평면. */
  u: Vec3;
  v: Vec3;
  /** 로컬 +Y 를 축으로 보내고, 그 축을 제자리에서 `spin` 만큼 돌리는 회전. */
  rotation: (spin?: number) => Rotation;
}

/**
 * 회전 순서가 Ry·Rx·Rz 라, 축 둘레로 제자리 회전을 넣으려면 "먼저 X 로 눕히고(Rz) X 둘레로 돌린 뒤(Rx) Y 로
 * 방위를 바꾼다(Ry)" 는 경로를 탄다. Y 축만은 Ry 가 곧 제자리 회전이다.
 */
const FRAMES: Record<Axis, AxisFrame> = {
  x: {
    dir: [1, 0, 0],
    u: [0, 1, 0],
    v: [0, 0, 1],
    rotation: s => ({z: -Math.PI / 2, x: s ?? 0}),
  },
  '-x': {
    dir: [-1, 0, 0],
    u: [0, 1, 0],
    v: [0, 0, 1],
    rotation: s => ({z: Math.PI / 2, x: s ?? 0}),
  },
  y: {dir: [0, 1, 0], u: [1, 0, 0], v: [0, 0, 1], rotation: s => ({y: s ?? 0})},
  '-y': {
    dir: [0, -1, 0],
    u: [1, 0, 0],
    v: [0, 0, 1],
    rotation: s => ({z: Math.PI, y: s ?? 0}),
  },
  z: {
    dir: [0, 0, 1],
    u: [1, 0, 0],
    v: [0, 1, 0],
    rotation: s => ({z: -Math.PI / 2, x: s ?? 0, y: -Math.PI / 2}),
  },
  '-z': {
    dir: [0, 0, -1],
    u: [1, 0, 0],
    v: [0, 1, 0],
    rotation: s => ({z: -Math.PI / 2, x: s ?? 0, y: Math.PI / 2}),
  },
};

export function axisFrame(axis: Axis): AxisFrame {
  return FRAMES[axis];
}

/** `at` 에서 축 방향으로 t, 축과 직교하는 평면에서 (cos a, sin a)·radial 만큼 옮긴 점. */
export function around(at: Vec3, axis: Axis, t: number, radial = 0, angle = 0): Vec3 {
  const {dir, u, v} = FRAMES[axis];
  const [c, s] = [Math.cos(angle) * radial, Math.sin(angle) * radial];
  return [
    at[0] + dir[0] * t + u[0] * c + v[0] * s,
    at[1] + dir[1] * t + u[1] * c + v[1] * s,
    at[2] + dir[2] * t + u[2] * c + v[2] * s,
  ];
}

/** 축 반지름에 맞춘 원주 분할. 배관 몸통은 16~24 에서 고른다 — 그 이상은 이 축척에서 보이지 않는다. */
export function pipeSegments(radius: number): number {
  return Math.max(16, Math.min(24, Math.round(radius * 40) + 14));
}

export interface FlangeOptions {
  /** 맞대는 면(가스켓 면)의 중심. 이웃 배관의 플랜지가 정확히 여기 맞닿는다. */
  at: Vec3;
  /** 면이 바라보는 방향. 플랜지 몸통과 허브는 그 반대쪽(관 쪽)으로 자란다. */
  axis: Axis;
  /** 붙는 관의 바깥 반지름. */
  pipeR: number;
  /** 플랜지 바깥 반지름. */
  faceR: number;
  /** 플랜지 판 두께(허브 제외). */
  thick: number;
  /** 허브(웰드넥) 길이. 0 이면 슬립온처럼 판만 남는다. */
  hub?: number;
  /**
   * 보어 깊이. 0 보다 크면 면 가운데가 그만큼 파여 관 끝이 뚫려 보이고, 0 이면 막힌 면(블라인드 플랜지)이다.
   */
  bore?: number;
  /** 돋운 면(가스켓이 앉는 턱). 작은 관 · 반복이 많은 런에서는 꺼서 정점을 아낀다. */
  raisedFace?: boolean;
  segments?: number;
  material?: MaterialKey;
}

/**
 * 웰드넥 플랜지 — 허브 · 판 · 돋운 면(raised face) · 보어를 한 번의 회전체로 만든다.
 *
 * 원기둥 원판으로 그리면 관 끝에 동전을 붙인 것처럼 읽힌다. 허브의 원뿔과 판 모서리의 턱이 빛을 끊어 주어야
 * 플랜지로 보인다.
 */
export function flange(mesh: MeshBuilder, options: FlangeOptions): void {
  const {at, axis, pipeR, faceR, thick} = options;
  const hub = options.hub ?? thick * 1.2;
  const bore = options.bore ?? 0;
  const hubR = pipeR + (faceR - pipeR) * 0.32;
  const raisedR = pipeR + (faceR - pipeR) * 0.5;
  const raised = Math.min(thick * 0.18, 0.006);
  const boreR = Math.max(pipeR * 0.86, pipeR - 0.012);
  const profile: [number, number][] = [];
  if (hub > 1e-4) {
    profile.push([pipeR, -thick - hub]);
  }
  profile.push([hubR, -thick], [faceR, -thick]);
  if (options.raisedFace ?? true) {
    profile.push([faceR, -raised], [raisedR, -raised], [raisedR, 0]);
  } else {
    profile.push([faceR, 0]);
  }
  if (bore > 1e-4) {
    profile.push([boreR, 0], [boreR, -bore], [0, -bore]);
  } else {
    profile.push([0, 0]);
  }
  mesh.lathe(profile, {
    at,
    rotation: FRAMES[axis].rotation(),
    segments: options.segments ?? pipeSegments(faceR),
    crease: 30,
    material: options.material,
  });
}

export interface BoltCircleOptions {
  /** 플랜지 면의 중심. */
  at: Vec3;
  axis: Axis;
  /** 볼트 원 반지름. */
  radius: number;
  count: number;
  /** 너트 대변 폭. */
  size: number;
  /** 너트가 앉는 깊이 — 면에서 관 쪽으로(플랜지 판 뒷면). */
  seat: number;
  /** 스터드가 너트 밖으로 나온 길이. 0 이면 너트만 그린다. */
  stud?: number;
  material?: MaterialKey;
}

/**
 * 플랜지 뒷면의 너트 원. 너트는 상자 하나로 근사한다 — 육각을 원기둥으로 그리면 볼트 원 하나가 플랜지보다
 * 무거워진다. 상자를 축 둘레로 돌려 한 면이 늘 바깥을 보게 해, 멀리서 보면 육각처럼 빛이 끊긴다.
 */
export function boltCircle(mesh: MeshBuilder, options: BoltCircleOptions): void {
  const {at, axis, radius, count, size, seat} = options;
  const nut = size * 0.9;
  const stud = options.stud ?? 0;
  const frame = FRAMES[axis];
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count) * Math.PI * 2;
    mesh.box(size, nut + stud, size, {
      at: around(at, axis, -seat - (nut + stud) / 2, radius, a),
      rotation: frame.rotation(-a),
      material: options.material,
    });
  }
}

export interface HandwheelOptions {
  /** 바퀴 중심. */
  at: Vec3;
  /** 스템 방향(바퀴 면의 법선). */
  axis: Axis;
  radius: number;
  /** 림 굵기(반지름). */
  rim: number;
  spokes?: number;
  /** 림 둘레 분할. 생략하면 반지름으로 정한다 — 작은 가지 밸브는 낮춰 정점을 아낀다. */
  segments?: number;
  material?: MaterialKey;
  /** 허브 · 스포크 재질. 생략하면 림과 같다. */
  hubMaterial?: MaterialKey;
}

/**
 * 핸드휠 — 둥근 림(torus) · 스포크 · 허브. 스포크는 허브 쪽으로 조금 내려앉게(접시꼴) 그어, 실물처럼 림이
 * 손가락이 걸리는 높이에 떠 있게 한다.
 */
export function handwheel(mesh: MeshBuilder, options: HandwheelOptions): void {
  const {at, axis, radius, rim} = options;
  const spokes = options.spokes ?? 3;
  const frame = FRAMES[axis];
  const dish = rim * 1.6;
  mesh.torus(radius, rim, {
    at,
    rotation: frame.rotation(),
    segments: options.segments ?? (radius > 0.4 ? 24 : 18),
    tubeSegments: (options.segments ?? 18) < 14 ? 4 : 6,
    material: options.material,
  });
  const hubMaterial = options.hubMaterial ?? options.material;
  const hubR = Math.max(rim * 1.6, radius * 0.14);
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2 + Math.PI / 2;
    mesh.beam(
      around(at, axis, -dish, hubR * 0.8, a),
      around(at, axis, 0, radius - rim * 0.5, a),
      rim * 1.15,
      {
        depth: rim * 0.8,
        material: hubMaterial,
      }
    );
  }
  mesh.cylinder(hubR, hubR, rim * 3, {
    at: around(at, axis, -dish),
    rotation: frame.rotation(),
    segments: (options.segments ?? 18) < 14 ? 8 : 10,
    material: hubMaterial,
  });
}

/**
 * 맞대기 용접 비드 — 관 둘레의 가는 띠. 관과 피팅이 한 덩어리가 아니라 이어 붙인 것임을 보여 주는 가장 싼
 * 표시다. 관 표면에서 살짝 띄워 같은 면에 겹치지 않게 한다.
 */
export function weldBead(
  mesh: MeshBuilder,
  at: Vec3,
  axis: Axis,
  pipeR: number,
  options: {segments?: number; material?: MaterialKey} = {}
): void {
  const bead = Math.max(0.0025, pipeR * 0.04);
  mesh.cylinder(pipeR + bead, pipeR + bead, Math.max(0.008, pipeR * 0.12), {
    at,
    rotation: FRAMES[axis].rotation(),
    segments: options.segments ?? pipeSegments(pipeR),
    caps: false,
    material: options.material,
  });
}
