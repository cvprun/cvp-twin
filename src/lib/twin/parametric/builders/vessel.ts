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
 *
 * 색의 약속: 동체는 `metal`(밝은 강철), 플랜지 · 안장 · 사다리처럼 동체에 덧붙는 구조는
 * `steel`(짙은 강철), 볼트 · 너트는 `metal`. 동체와 덧붙이가 같은 색이면 플랜지가 동체에
 * 묻혀 노즐이 그냥 굵은 관으로 읽힌다.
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

/** 안장이 동체를 감싸는 각의 절반(도). 실물 안장은 120°~150° 를 감싸지만, 동체 옆을 가리지 않게 좁게 둔다. */
const SADDLE_HALF_DEG = 40;

/**
 * 안장 지지 — 콘크리트 받침 위의 바닥판, 동체 곡면을 따라 깎인 웨브, 보강 리브, 동체를 감싸는 마모판.
 *
 * 웨브 윗변은 동체의 원호를 따라 오목하다. `extrude` 는 볼록 단면만 받으므로 웨브를 세로 띠 여럿으로 나눠
 * 띠마다 윗변을 원호의 현으로 깎는다 — 띠 사이 이음은 같은 평면이라 보이지 않는다.
 *
 * 마모판 호의 시작각은 `{x: φ}` 로 돌린다. 링 축(-X)을 건드리지 않고 링만 제 축 둘레로
 * 도는 유일한 회전이라, 아랫면을 감싸는 위치가 정확히 맞는다.
 */
export function saddle(mesh: MeshBuilder, options: SaddleOptions): void {
  const {x, axisY, radius, width} = options;
  const band = Math.max(0.02, radius * 0.06);
  const half = (SADDLE_HALF_DEG * Math.PI) / 180;
  // 마모판의 끝(±40°)이 닿는 높이. 웨브와 리브는 거기까지만 올라온다.
  const seat = axisY - (radius + band) * Math.cos(half);
  const pedH = Math.max(0.04, seat);
  const tall = pedH > 0.3;
  // 바닥 발자국 — 키가 큰 안장은 넘어지지 않게 옆으로 더 벌린다.
  const footD = radius * (tall ? 1.9 : 1.7);
  const footW = width * 1.5;

  // 콘크리트 받침. 낮은 안장(스풀 굄)에는 두지 않는다 — 받침이 안장 키를 다 먹는다.
  const pier = pedH > 0.32 ? Math.min(0.35, pedH * 0.3) : 0;
  if (pier > 0) {
    mesh.material('concrete');
    mesh.box(footW, pier, footD, {at: [x, pier / 2, 0]});
  }
  mesh.material('steel');
  const plateT = Math.min(0.04, pedH * 0.25);
  const plateW = pier > 0 ? footW * 0.84 : footW;
  const plateD = pier > 0 ? footD * 0.92 : footD;
  mesh.box(plateW, plateT, plateD, {at: [x, pier + plateT / 2, 0]});
  const base = pier + plateT;

  // 웨브 — 동체 축에 수직인 판. 윗변이 마모판 아랫면(반지름 r + band)을 따른다.
  const webT = Math.max(0.012, width * 0.18);
  const webZ = (radius + band) * Math.sin(half);
  const curve = (z: number) =>
    axisY - Math.sqrt(Math.max(0, (radius + band) ** 2 - z * z));
  const strips = 4;
  for (let i = 0; i < strips; i++) {
    const z0 = -webZ + (2 * webZ * i) / strips;
    const z1 = -webZ + (2 * webZ * (i + 1)) / strips;
    const [y0, y1] = [curve(z0), curve(z1)];
    if (Math.min(y0, y1) <= base + 0.005) {
      continue;
    }
    // 단면은 로컬 XY(반시계)이고 Z 로 압출된다. `{y: π/2}` 로 돌려 로컬 X 가 세계 -Z, 압출 축이 세계 X 가 되게 한다.
    mesh.extrude(
      [
        [-z1, base],
        [-z0, base],
        [-z0, y0],
        [-z1, y1],
      ],
      webT,
      {at: [x, 0, 0], rotation: {y: Math.PI / 2}}
    );
  }
  // 보강 리브 — 웨브 양쪽으로 길이 방향을 따라 선 판. 안장이 판 몇 장으로 짜여 있다는 것이 실루엣에 남는다.
  const ribT = Math.max(0.01, radius * 0.025);
  for (const t of [-0.9, -0.3, 0.3, 0.9]) {
    const z = t * webZ;
    const top = curve(Math.abs(z) + ribT / 2) - 0.002;
    const h = top - base;
    if (h > 0.01) {
      mesh.box(width * 0.92, h, ribT, {at: [x, base + h / 2, z]});
    }
  }
  // 앵커 볼트 — 바닥판 네 귀.
  mesh.material('metal');
  const bolt = Math.max(0.018, Math.min(0.035, width * 0.08));
  for (const sx of [1, -1]) {
    for (const sz of [1, -1]) {
      mesh.box(bolt, bolt * 1.3, bolt, {
        at: [x + sx * plateW * 0.38, base + bolt * 0.65, sz * plateD * 0.42],
      });
    }
  }
  // 마모판 — 동체 아랫면을 감싸는 호 밴드.
  mesh.arcBand(radius, radius + band, width * 1.1, SADDLE_HALF_DEG * 2, {
    at: [x, axisY, 0],
    rotation: {x: ((180 - SADDLE_HALF_DEG) * Math.PI) / 180, z: Math.PI / 2},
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

/**
 * 노즐 — 목 + 용접 허브 + 플랜지 + 볼트 너트. 용기가 배관에 물리는 자리다.
 *
 * 플랜지 바깥면은 목 끝에서 두께의 절반(`0.15 r`)만 더 나간다. 너트는 플랜지 **뒷면**(뿌리 쪽)에 둔다 — 앞면에
 * 두면 노즐의 끝이 플랜지 면이 아니게 되어 배관을 잇는 자리가 어긋난다.
 */
export function nozzle(mesh: MeshBuilder, options: NozzleOptions): void {
  const {at, rotation, radius, length} = options;
  const segments = Math.max(10, Math.min(16, Math.round(radius * 40) + 8));
  const flangeR = radius * 1.7;
  const thick = radius * 0.3;
  const back = length - thick / 2;
  // 용접 허브 — 목이 플랜지 쪽으로 굵어지는 원뿔. 짧은 노즐에서는 목 길이의 절반까지만.
  const hub = Math.max(0, Math.min(radius * 0.6, back * 0.5));

  mesh.material('metal');
  if (back > 0) {
    mesh.lathe(
      [
        [radius, 0],
        [radius, back - hub],
        [radius * 1.22, back],
      ],
      {at, rotation, segments, crease: 20}
    );
  }
  mesh.material('steel');
  mesh.cylinder(flangeR, flangeR, thick, {
    at: shift(at, rotation, length),
    rotation,
    segments,
  });
  // 너트 — 플랜지 뒷면의 볼트 원. 수는 호칭 지름을 따른다(작은 노즐 4, 보통 8, 큰 것 12).
  const count = radius < 0.15 ? 4 : radius < 0.35 ? 8 : 12;
  const nut = Math.max(0.012, radius * 0.16);
  boltCircle(mesh, {
    at: shift(at, rotation, back - nut * 0.45),
    rotation,
    radius: (radius * 1.22 + flangeR) / 2,
    count,
    size: nut,
    height: nut * 0.9,
    phase: Math.PI / count,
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
  return basisOf(rotation)[1];
}

/** 회전이 로컬 X · Y · Z 축을 보내는 세 방향(R = Ry·Rx·Rz 의 열). 볼트 원처럼 축 둘레로 늘어놓을 때 쓴다. */
export function basisOf(rotation: Rotation | undefined): [Vec3, Vec3, Vec3] {
  const [cx, sx] = [Math.cos(rotation?.x ?? 0), Math.sin(rotation?.x ?? 0)];
  const [cy, sy] = [Math.cos(rotation?.y ?? 0), Math.sin(rotation?.y ?? 0)];
  const [cz, sz] = [Math.cos(rotation?.z ?? 0), Math.sin(rotation?.z ?? 0)];
  return [
    [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz],
    [-cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz],
    [sy * cx, -sx, cy * cx],
  ];
}

export interface BoltCircleOptions {
  /** 볼트 원의 중심. */
  at: Vec3;
  /** 볼트 원의 축(로컬 +Y) 방향. */
  rotation?: Rotation;
  radius: number;
  count: number;
  /** 너트 한 변. */
  size: number;
  /** 축 방향 높이. 생략하면 `size`. */
  height?: number;
  /** 첫 볼트의 각(라디안). */
  phase?: number;
  material?: MaterialKey;
}

/** 축 둘레에 고르게 놓인 너트들. 플랜지 · 맨홀 뚜껑 · 기초 앵커가 같은 모습이 된다. */
export function boltCircle(mesh: MeshBuilder, options: BoltCircleOptions): void {
  const {at, rotation, radius, count, size, phase = 0} = options;
  const [u, , w] = basisOf(rotation);
  mesh.material(options.material ?? 'metal');
  for (let i = 0; i < count; i++) {
    const a = phase + (i / count) * Math.PI * 2;
    const [c, s] = [Math.cos(a) * radius, Math.sin(a) * radius];
    mesh.box(size, options.height ?? size, size, {
      at: [
        at[0] + u[0] * c + w[0] * s,
        at[1] + u[1] * c + w[1] * s,
        at[2] + u[2] * c + w[2] * s,
      ],
      rotation,
    });
  }
}

export interface HeadOptions {
  /** 동체와 만나는 면의 중심. */
  at: Vec3;
  radius: number;
  /** 부푸는 방향. */
  rotation?: Rotation;
  /** 돌출 높이. 생략하면 반지름의 절반(2:1 타원형). */
  rise?: number;
  material?: MaterialKey;
}

/**
 * 타원 머리 단면의 각(도). 넷으로 나눠도 법선이 이웃 선분과 이어져 매끈하게 빛난다. 탑 · 드럼 · 교환기가 한 대에
 * 머리를 둘 이상 달고 씬에 여러 대 놓이므로 더 잘게 나누지 않는다.
 */
const HEAD_ANGLES = [0, 20, 40, 62, 90];

/**
 * 접시형(2:1 타원형) 헤드. 타원 단면을 `lathe` 로 돌려 너클에서 정수리까지 매끈하게 빛이 흐른다 — 원뿔대 두
 * 단으로 근사하면 가장자리에 띠가 져서 압력 용기가 아니라 깡통 뚜껑처럼 보인다.
 */
export function dishedHead(mesh: MeshBuilder, options: HeadOptions): void {
  const {at, radius, rotation} = options;
  const rise = options.rise ?? radius * 0.5;
  if (options.material) {
    mesh.material(options.material);
  }
  const profile = HEAD_ANGLES.map(deg => {
    const t = (deg * Math.PI) / 180;
    return [deg === 90 ? 0 : radius * Math.cos(t), rise * Math.sin(t)] as const;
  });
  mesh.lathe(profile, {at, rotation, segments: ringSegments(radius), crease: 35});
}

export interface SeamOptions {
  /** 용접선 중심(동체 축 위). */
  at: Vec3;
  /** 동체 바깥 반지름. */
  radius: number;
  /** 동체 축 방향. 생략하면 세로(+Y) 동체. */
  rotation?: Rotation;
  segments?: number;
}

/**
 * 원주 용접선 — 동체가 판을 말아 이은 것임을 보이는 가는 띠. 동체 면에서 반지름의 0.4% 만 띄운다: 붙이면
 * z-fight 로 깜빡이고, 더 띄우면 띠가 아니라 테처럼 보인다.
 */
export function girthSeam(mesh: MeshBuilder, options: SeamOptions): void {
  const {at, radius, rotation} = options;
  const lift = Math.max(0.003, radius * 0.004);
  mesh.material('steel');
  mesh.cylinder(radius + lift, radius + lift, Math.max(0.012, radius * 0.018), {
    at,
    rotation,
    segments: options.segments ?? ringSegments(radius),
    caps: false,
  });
}

export interface NameplateOptions {
  /** 명판 중심. 붙는 면 위의 점이다. */
  at: Vec3;
  /** 명판이 바라보는 방위(라디안, 세계 XZ 의 각). 0 이면 +X, π/2 이면 +Z. */
  facing: number;
  width?: number;
  height?: number;
}

/**
 * 명판 — 짙은 받침판 위의 밝은 판과 위쪽 띠. 실물의 명판은 손바닥만 하지만, 그 작은 사각형 하나가 "이것은
 * 형식 승인을 받은 압력 용기" 라는 신호다.
 */
export function nameplate(mesh: MeshBuilder, options: NameplateOptions): void {
  const {at, facing} = options;
  const w = options.width ?? 0.3;
  const h = options.height ?? 0.2;
  const [nx, nz] = [Math.cos(facing), Math.sin(facing)];
  // 로컬 +Z(판의 앞)를 바라보는 방위로 돌린다. `{y: θ}` 는 로컬 +Z 를 (sin θ, 0, cos θ) 로 보낸다.
  const rotation = {y: Math.atan2(nx, nz)};
  const put = (out: number, up = 0): Vec3 => [
    at[0] + nx * out,
    at[1] + up,
    at[2] + nz * out,
  ];
  mesh.material('steel');
  mesh.box(w, h, 0.008, {at: put(0.004), rotation});
  mesh.material('metal');
  mesh.box(w * 0.88, h * 0.62, 0.004, {at: put(0.01, -h * 0.1), rotation});
  mesh.material('accent');
  mesh.box(w * 0.88, h * 0.16, 0.004, {at: put(0.01, h * 0.33), rotation});
}

export interface LadderOptions {
  /** 사다리 중심선의 바닥 점. */
  at: Vec3;
  /** 등 뒤(사다리에서 바깥) 방위(라디안, 세계 XZ 의 각). 0 이면 +X, π/2 이면 +Z. */
  facing: number;
  /** 바닥에서 사다리 끝까지 높이. */
  height: number;
  /** 사다리 폭(레일 중심 간격). */
  width?: number;
  /** 등받이 케이지를 두를지. 2.2 m 아래에는 두지 않는다(규격). */
  cage?: boolean;
  /** 최대 발판 수. 키 큰 탑에서 정점 예산을 지킨다. */
  maxRungs?: number;
  /** 최대 후프 수(기본 10). */
  maxHoops?: number;
}

/**
 * 고정 사다리 — 레일 둘, 둥근 발판, (선택) 후프와 세로 띠로 짠 등받이 케이지. 케이지는 사다리 바깥(`facing`)
 * 쪽으로 반원보다 조금 큰 호를 그린다. 후프는 `arcBand` 에 `{y: θ}` 를 주면 로컬 각 b 가 세계 각 b − θ 로
 * 가므로, 바깥(facing)을 가운데 두고 호 `arc` 를 덮으려면 θ = arc/2 − facing 이다.
 */
export function ladder(mesh: MeshBuilder, options: LadderOptions): void {
  const {at, facing, height} = options;
  const half = (options.width ?? 0.44) / 2;
  const [ox, oz] = [Math.cos(facing), Math.sin(facing)];
  const [tx, tz] = [-oz, ox];
  const point = (side: number, out: number, y: number): Vec3 => [
    at[0] + tx * side + ox * out,
    at[1] + y,
    at[2] + tz * side + oz * out,
  ];

  mesh.material('steel');
  for (const side of [half, -half]) {
    mesh.box(0.06, height, 0.06, {
      at: point(side, 0, height / 2),
      rotation: {y: -facing},
    });
  }
  const pitch = Math.max(0.3, height / (options.maxRungs ?? 60));
  const rungs = Math.max(2, Math.floor(height / pitch) - 1);
  mesh.material('metal');
  for (let i = 1; i <= rungs; i++) {
    const y = (height * i) / (rungs + 1);
    mesh.cylinderBetween(point(half, 0, y), point(-half, 0, y), 0.015, {
      segments: 4,
      caps: false,
    });
  }

  if (!options.cage || height < 3.7) {
    return;
  }
  // 후프는 사다리 면에서 `center` 만큼 나간 점을 중심으로 반원보다 조금 더 돌아, 양 끝이 레일 옆으로 돌아온다.
  // 사다리에서 바깥으로 0.46 m 까지만 나간다 — 더 크게 두르면 탑 · 탱크의 발자국이 바뀐다.
  const hoopR = 0.34;
  const center = 0.12;
  const arc = 180 + 2 * Math.asin(center / hoopR) * (180 / Math.PI);
  const from = 2.2;
  const hoops = Math.max(
    2,
    Math.min(options.maxHoops ?? 10, Math.round((height - from) / 1.8) + 1)
  );
  mesh.material('steel');
  for (let i = 0; i < hoops; i++) {
    const y = from + ((height - 0.1 - from) * i) / (hoops - 1);
    mesh.arcBand(hoopR - 0.03, hoopR, 0.05, arc, {
      at: point(0, center, y),
      rotation: {y: ((arc / 2) * Math.PI) / 180 - facing},
      segments: 5,
    });
  }
  // 세로 띠 — 후프를 잇는 다섯 줄. 이것이 있어야 케이지가 고리 더미가 아니라 바구니로 읽힌다.
  for (const deg of [-80, -40, 0, 40, 80]) {
    const a = (deg * Math.PI) / 180;
    const out = center + Math.cos(a) * (hoopR - 0.015);
    const side = Math.sin(a) * (hoopR - 0.015);
    mesh.beam(point(side, out, from), point(side, out, height - 0.1), 0.022);
  }
}

/** 축 방향별 회전. 배관 파트가 +X/-X/+Y/-Y 로만 자라므로 이 넷이면 된다. */
export const ALONG_PLUS_X: Rotation = {z: -Math.PI / 2};
export const ALONG_MINUS_X: Rotation = {z: Math.PI / 2};
export const ALONG_MINUS_Y: Rotation = {z: Math.PI};
