/**
 * 배관·용기 계열 공용 파트.
 *
 * 관·안장·노즐·접시형 헤드는 스풀에도, 열교환기에도, 드럼에도, 탑에도 똑같이
 * 나온다. 빌더마다 다시 그리면 같은 배관이 설비마다 조금씩 다르게 생기고, 관을
 * 중공으로 바꾸는 것 같은 개선이 빌더 수만큼의 수정이 된다.
 *
 * **중공관의 핵심 관용구**: `arcBand(r_in, r_out, length, 360, {rotation: {z: π/2}})`.
 * `{z: π/2}` 가 링의 축(로컬 +Y)을 -X 로 보내므로 링 평면이 세계 YZ 가 되고,
 * 띠의 두께가 그대로 관 길이가 된다. 내벽·외벽·양 끝 링이 한 번에 나와서 관 끝이
 * 실제로 뚫려 보인다 — 원기둥 두 개로는 낼 수 없는 모습이다.
 */
import type {MeshBuilder, Rotation} from '@/lib/twin/parametric/mesh';
import type {MaterialKey, Vec3} from '@/lib/twin/parametric/types';

/** 지름에 맞춘 원주 분할 수. 작은 배관에 32 분할을 쓰면 정점만 낭비한다. */
export function ringSegments(radius: number): number {
  return Math.max(12, Math.min(32, Math.round(radius * 26) + 12));
}

export interface TubeOptions {
  /** 관 중심(길이 방향 중앙). */
  at: Vec3;
  /** 길이 방향은 +X 로 고정이다 — 배관 계열 전체의 규약. */
  length: number;
  radius: number;
  /** 관벽 두께. 반지름보다 크면 속이 찬 봉이 된다. */
  wall: number;
  segments?: number;
  material?: MaterialKey;
}

/** X 축 중공관. 끝이 뚫려 보이므로 관재·셸·헤더가 전부 이걸로 선다. */
export function tube(mesh: MeshBuilder, options: TubeOptions): void {
  const {at, length, radius, wall} = options;
  const inner = Math.max(0, radius - Math.max(0.002, wall));
  mesh.arcBand(inner, radius, length, 360, {
    at,
    rotation: {z: Math.PI / 2},
    segments: options.segments ?? ringSegments(radius),
    material: options.material,
  });
}

export interface SaddleOptions {
  /** 안장이 서는 길이 방향 위치. */
  x: number;
  /** 관 중심 높이. */
  axisY: number;
  /** 받치는 관의 바깥 반지름. */
  radius: number;
  /** 안장 폭(길이 방향). */
  width: number;
}

/**
 * 안장 지지 — 페데스탈과 관 아랫면을 감싸는 호 밴드.
 *
 * 호의 시작각은 `{x: φ}` 로 돌린다. 링 축(-X)을 건드리지 않고 링만 제 축 둘레로
 * 도는 유일한 회전이라, 아랫면 60° 를 감싸는 위치가 정확히 맞는다.
 */
export function saddle(mesh: MeshBuilder, options: SaddleOptions): void {
  const {x, axisY, radius, width} = options;
  const band = Math.max(0.02, radius * 0.06);
  // 호의 윗 끝(150°/210°)이 닿는 높이. 페데스탈은 거기까지만 올라온다.
  const seat = axisY - radius * Math.cos(Math.PI / 6);
  const pedH = Math.max(0.04, seat);

  mesh.material('frame');
  mesh.box(width, pedH, radius * 1.3, {at: [x, pedH / 2, 0]});
  mesh.box(width * 1.5, 0.05, radius * 1.7, {at: [x, 0.025, 0]});
  // 웨브 리브 — 안장이 판 두 장으로 서 있다는 것이 실루엣에 남는다.
  if (pedH > 0.3) {
    mesh.box(width * 0.3, pedH, radius * 1.9, {at: [x, pedH / 2, 0]});
  }
  mesh.material('metal');
  mesh.arcBand(radius, radius + band, width * 1.1, 60, {
    at: [x, axisY, 0],
    rotation: {x: (150 * Math.PI) / 180, z: Math.PI / 2},
    segments: 8,
  });
}

export interface NozzleOptions {
  /** 노즐 뿌리(동체 표면). */
  at: Vec3;
  /** 노즐이 뻗는 방향의 회전. 로컬 +Y 가 그 방향이 된다. */
  rotation?: Rotation;
  radius: number;
  length: number;
}

/** 노즐 — 목 + 플랜지 + 볼트 머리. 용기가 배관에 물리는 자리다. */
export function nozzle(mesh: MeshBuilder, options: NozzleOptions): void {
  const {at, rotation, radius, length} = options;
  const segments = Math.max(10, Math.min(16, Math.round(radius * 40) + 8));

  mesh.material('metal');
  mesh.cylinder(radius, radius, length, {
    at: shift(at, rotation, length / 2),
    rotation,
    segments,
    caps: false,
  });
  mesh.material('accent');
  mesh.cylinder(radius * 1.7, radius * 1.7, radius * 0.3, {
    at: shift(at, rotation, length),
    rotation,
    segments,
  });
}

/** 로컬 +Y 방향으로 t 만큼 민 점. 노즐·헤드가 뿌리에서 자라는 방향이다. */
function shift(at: Vec3, rotation: Rotation | undefined, t: number): Vec3 {
  const dir = axisOf(rotation);
  return [at[0] + dir[0] * t, at[1] + dir[1] * t, at[2] + dir[2] * t];
}

/**
 * 회전이 로컬 +Y 를 보내는 방향. 배관 파트는 축 방향으로만 자라므로 이 한 축이면
 * 충분하다(전체 기저가 필요한 자세 합성은 `arm-chain` 의 몫이다).
 */
export function axisOf(rotation: Rotation | undefined): Vec3 {
  const [cx, sx] = [Math.cos(rotation?.x ?? 0), Math.sin(rotation?.x ?? 0)];
  const [cy, sy] = [Math.cos(rotation?.y ?? 0), Math.sin(rotation?.y ?? 0)];
  const [cz, sz] = [Math.cos(rotation?.z ?? 0), Math.sin(rotation?.z ?? 0)];
  // R = Ry·Rx·Rz 의 두 번째 열.
  return [-cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz];
}

export interface HeadOptions {
  /** 동체와 만나는 면의 중심. */
  at: Vec3;
  radius: number;
  /** 부푸는 방향. */
  rotation?: Rotation;
  /** 돌출 높이. 생략하면 반지름의 절반(2:1 타원형 근사). */
  rise?: number;
  material?: MaterialKey;
}

/**
 * 접시형(타원형) 헤드. 원뿔대 두 단으로 근사한다 — 구를 쓰면 정점이 배로 늘고,
 * 이 축척에서 실루엣 차이는 보이지 않는다.
 */
export function dishedHead(mesh: MeshBuilder, options: HeadOptions): void {
  const {at, radius, rotation} = options;
  const rise = options.rise ?? radius * 0.5;
  const segments = ringSegments(radius);
  if (options.material) {
    mesh.material(options.material);
  }
  mesh.cylinder(radius * 0.76, radius, rise * 0.55, {
    at: shift(at, rotation, rise * 0.275),
    rotation,
    segments,
    caps: false,
  });
  mesh.cylinder(radius * 0.22, radius * 0.76, rise * 0.45, {
    at: shift(at, rotation, rise * 0.775),
    rotation,
    segments,
  });
}

/** 축 방향별 회전. 배관 파트가 +X/-X/+Y/-Y 로만 자라므로 이 넷이면 된다. */
export const ALONG_PLUS_X: Rotation = {z: -Math.PI / 2};
export const ALONG_MINUS_X: Rotation = {z: Math.PI / 2};
export const ALONG_MINUS_Y: Rotation = {z: Math.PI};
