/**
 * 사람 캐릭터 공용 모듈 — `person` 카테고리 빌더 전부가 이 하나로 몸을 그린다.
 *
 * 역할(작업자·관리자·기술자·방문자)마다 몸을 따로 그리면 같은 팔이 넷으로
 * 갈리고, 자세를 하나 더할 때 빌더 전부를 고쳐야 한다. 그래서 몸·자세·보호구는
 * 여기서 그리고, 역할 빌더는 **복장(재질 조합)과 기본값**만 넘긴다 —
 * `end-effector.ts` 가 로봇팔에 하는 것과 같은 분업이다.
 *
 * 좌표 규약은 다른 설비와 같다 — 바닥이 y = 0, **정면이 +X**, 오른쪽이 +Z.
 * 정면을 +X 로 고정한 이유는 `travel` 채널이 노드를 로컬 +X 로 옮기기 때문이다.
 * 사람이 걸어가는 방향과 얼굴이 어긋나면 화면이 뒷걸음질을 보여 준다.
 *
 * 치수는 전부 키(`stature`)의 비율이다. 값은 성인 평균 인체 비례(머리 높이 ≈
 * 키의 1/7.7, 어깨 높이 ≈ 0.82H)를 따르되, 한눈에 사람으로 읽히도록 머리와
 * 손발을 조금 크게 잡았다 — 실물 비례 그대로 저폴리로 만들면 막대 인형이 된다.
 */
import type {MeshBuilder, Rotation} from '@/lib/twin/parametric/mesh';
import type {
  AnimChannel,
  MaterialKey,
  ParamDef,
  ParamValues,
  Vec3,
} from '@/lib/twin/parametric/types';

import {PATROL_PARAMS, bool, num, pick} from '@/lib/twin/parametric/builders/shared';

export const PHYSIQUE_OPTIONS = ['slim', 'regular', 'broad'] as const;
export type Physique = (typeof PHYSIQUE_OPTIONS)[number];

export const POSE_OPTIONS = ['standing', 'walking', 'working', 'pointing'] as const;
export type Pose = (typeof POSE_OPTIONS)[number];

/** 손에 든 것. 역할을 한눈에 구별하는 소품이라 복장의 일부로 다룬다. */
export type Handheld = 'none' | 'tablet';

/**
 * 역할별 복장. 재질 키만 고르는 이유는 색이 뷰어의 팔레트(`materials.ts`)에
 * 있기 때문이다 — 빌더가 색을 들면 다크 테마·알람 표시에서 사람만 튄다.
 */
export interface Outfit {
  /** 안전모 색. 파라미터 `helmet` 이 꺼지면 그리지 않는다. */
  helmet: MaterialKey;
  /** 안전 조끼 색. 파라미터 `vest` 가 꺼지면 그리지 않는다. */
  vest: MaterialKey;
  torso: MaterialKey;
  sleeves: MaterialKey;
  legs: MaterialKey;
  toolBelt: boolean;
  handheld: Handheld;
}

/**
 * 사람 빌더 공통 파라미터. 역할마다 다른 것은 보호구 기본값뿐이다 — 방문자는
 * 조끼 없이, 작업자는 조끼를 입고 시작한다.
 */
export function humanoidParams(defaults: {
  pose?: Pose;
  helmet: boolean;
  vest: boolean;
}): Record<string, ParamDef> {
  return {
    stature: {
      kind: 'number',
      labelKey: 'stature',
      default: 1.75,
      min: 1.4,
      max: 2.1,
      step: 0.01,
      unit: 'm',
    },
    physique: {
      kind: 'enum',
      labelKey: 'physique',
      default: 'regular',
      options: PHYSIQUE_OPTIONS,
    },
    pose: {
      kind: 'enum',
      labelKey: 'pose',
      default: defaults.pose ?? 'standing',
      options: POSE_OPTIONS,
    },
    helmet: {kind: 'boolean', labelKey: 'helmet', default: defaults.helmet},
    vest: {kind: 'boolean', labelKey: 'vest', default: defaults.vest},
    // 바인딩이 없을 때 현장을 오가게 한다. 값이 오면 물러난다.
    ...PATROL_PARAMS,
  };
}

/**
 * 사람은 경로를 따라 걷는 노드다. AGV 와 같은 `travel` 채널 하나로 충분하다 —
 * 관절 구동(`joint`)은 프레임마다 지오메트리를 다시 만드는 비싼 길이라, 걷기
 * 사이클처럼 초당 수십 번 바뀌는 값에는 맞지 않는다. 자세는 `pose` 로 고른다.
 */
export const HUMANOID_ANIM: readonly AnimChannel[] = [
  {name: 'position', kind: 'travel'},
];

/**
 * 눈높이(m). 몰입형 VR 에서 카메라를 이 캐릭터 자리에 세울 때 쓴다 —
 * 키의 0.93 배가 성인 평균 눈높이다. 머리 지오메트리와 같은 상수를 쓰므로
 * 카메라가 이마나 턱 높이에 걸리지 않는다.
 */
export function personEyeHeight(stature: number): number {
  return stature * EYE_RATIO;
}

const EYE_RATIO = 0.93;

/**
 * 자세 하나 — 사지 각도(도). `pitch` 는 앞(+X)으로, `roll` 은 몸 쪽으로 — 양수면 늘어뜨린 손이 허벅지 쪽으로
 * 모인다(`limbDirection` 의 z 성분이 어깨의 반대쪽을 향한다).
 */
interface Limbs {
  armL: {upper: number; fore: number; roll: number};
  armR: {upper: number; fore: number; roll: number};
  legL: {thigh: number; shank: number};
  legR: {thigh: number; shank: number};
}

/**
 * 자세표. 팔은 어깨에서, 다리는 엉덩이에서 늘어뜨린 상태가 0° 이고 양수가 앞이다.
 * 아래팔·정강이 각도는 절대각(위팔 기준 상대각이 아니다) — 팔꿈치를 90° 로
 * 접는 자세를 "위팔 20°, 아래팔 90°" 처럼 읽을 수 있어 표를 손으로 고치기 쉽다.
 */
const POSES: Record<Pose, Limbs> = {
  standing: {
    armL: {upper: 0, fore: 8, roll: 5},
    armR: {upper: 0, fore: 8, roll: 5},
    legL: {thigh: 0, shank: 0},
    legR: {thigh: 0, shank: 0},
  },
  walking: {
    armL: {upper: 28, fore: 40, roll: 4},
    armR: {upper: -24, fore: -10, roll: 4},
    legL: {thigh: -22, shank: -46},
    legR: {thigh: 24, shank: 20},
  },
  working: {
    armL: {upper: 22, fore: 92, roll: 6},
    armR: {upper: 22, fore: 92, roll: 6},
    legL: {thigh: 0, shank: 0},
    legR: {thigh: 0, shank: 0},
  },
  pointing: {
    armL: {upper: 0, fore: 8, roll: 5},
    armR: {upper: 88, fore: 92, roll: 2},
    legL: {thigh: -6, shank: -6},
    legR: {thigh: 8, shank: 8},
  },
};

const SHOULDER_WIDTH: Record<Physique, number> = {
  slim: 0.22,
  regular: 0.25,
  broad: 0.29,
};

const TORSO_DEPTH: Record<Physique, number> = {
  slim: 0.11,
  regular: 0.13,
  broad: 0.155,
};

const DEG = Math.PI / 180;

/** 사지 · 머리 둘레 분할 수. 사람은 씬에 수십 명이 서므로 둘레를 아끼고, 법선을 부드럽게 이어 각을 감춘다. */
const LIMB_SEGMENTS = 8;
const HEAD_SEGMENTS = 10;

/**
 * 사지 하나의 축 방향. `mesh.ts` 의 회전 합성(Ry·Rx·Rz)을 y = 0 으로 두고
 * 로컬 -Y(늘어뜨린 방향)에 적용한 결과다. 여기서 따로 계산하는 이유는, 다음 마디의
 * 뿌리(팔꿈치·무릎)를 알아야 하는데 `MeshBuilder` 는 정점만 쌓고 좌표계를
 * 돌려주지 않기 때문이다. 식이 어긋나면 팔꿈치가 위팔 끝에서 떨어져 뜬다.
 */
function limbDirection(pitchDeg: number, rollDeg: number): Vec3 {
  const pitch = pitchDeg * DEG;
  const roll = rollDeg * DEG;
  return [
    Math.sin(pitch),
    -Math.cos(pitch) * Math.cos(roll),
    -Math.cos(pitch) * Math.sin(roll),
  ];
}

/** 벡터에 회전을 건다. `mesh.ts` 와 같은 Ry·Rx·Rz 순서다 — 손의 엄지처럼 마디 좌표계에 붙는 파트의 자리를 구한다. */
function turn(v: Vec3, r: Rotation): Vec3 {
  const [cx, sx] = [Math.cos(r.x ?? 0), Math.sin(r.x ?? 0)];
  const [cy, sy] = [Math.cos(r.y ?? 0), Math.sin(r.y ?? 0)];
  const [cz, sz] = [Math.cos(r.z ?? 0), Math.sin(r.z ?? 0)];
  const x1 = cz * v[0] - sz * v[1];
  const y1 = sz * v[0] + cz * v[1];
  const y2 = cx * y1 - sx * v[2];
  const z2 = sx * y1 + cx * v[2];
  return [cy * x1 + sy * z2, y2, -sy * x1 + cy * z2];
}

function add(a: Vec3, b: Vec3, scale = 1): Vec3 {
  return [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale];
}

interface Segment {
  end: Vec3;
  dir: Vec3;
  rotation: Rotation;
}

/** 마디 단면 — `[반지름, 뿌리에서 마디 쪽으로 간 거리]`(m). 음수 거리는 관절 너머로 덮이는 둥근 머리다. */
type LimbProfile = readonly (readonly [number, number])[];

/**
 * 마디 하나를 `pivot` 에서 늘어뜨린다. 회전체라 근육의 불룩함(허벅지 · 종아리 · 아래팔)이 단면에 들어가고, 양 끝을
 * 둥글게 닫아 관절을 접어도 마디 사이에 틈이 벌어지지 않는다 — 무릎 · 팔꿈치에 따로 구를 넣는 것보다 싸다.
 * 다음 마디를 이을 끝점을 돌려준다.
 */
function limb(
  mesh: MeshBuilder,
  pivot: Vec3,
  length: number,
  profile: LimbProfile,
  pitchDeg: number,
  rollDeg: number,
  material: MaterialKey
): Segment {
  const dir = limbDirection(pitchDeg, rollDeg);
  const rotation: Rotation = {x: rollDeg * DEG, z: pitchDeg * DEG};
  mesh.material(material).lathe(
    // 회전체는 단면이 아래에서 위로 갈 때 바깥을 보는 면을 만든다. 마디는 뿌리에서 끝으로(로컬 -Y) 적었으니
    // 뒤집어 넘긴다 — 그대로 넘기면 면이 안을 봐 팔다리가 속이 빈 껍데기로 보인다.
    profile.map(([r, along]) => [r, -along] as const).reverse(),
    {at: pivot, rotation, segments: LIMB_SEGMENTS}
  );
  return {end: add(pivot, dir, length), dir, rotation};
}

/**
 * 몸통 꼴. 몸통의 가로 단면은 양 끝이 둥근 납작한 타원(경기장꼴)이라, 좌우에 세운 회전체 둘과 그 사이를 메우는
 * 옆모습 압출 하나로 만든다 — 상자는 판자로, 원기둥 하나는 깡통으로 읽힌다. 회전체 둘은 위로 갈수록 바깥으로
 * 기울어(`tilt`) 허리는 좁고 가슴 · 어깨는 넓으며, 꼭대기의 둥근 머리가 그대로 어깨의 둥근 선이 된다.
 */
interface TorsoShape {
  /** `[반지름, y]` — 허리(아래)에서 목(위)까지. 반지름이 곧 앞뒤 반두께다. 마지막 점은 반지름 0(어깨 꼭대기). */
  profile: readonly (readonly [number, number])[];
  /** 기준 높이(허리)에서 좌우 회전체 축의 z. */
  axisZ: number;
  /** 회전체 축의 기울기(rad). 위로 갈수록 바깥으로 벌어진다. */
  tilt: number;
  baseY: number;
}

function torsoShape(
  H: number,
  shoulderHalf: number,
  hipHalf: number,
  depth: number
): TorsoShape {
  const R = depth / 2;
  const baseY = 0.53 * H;
  const chestY = 0.74 * H;
  // 허리 폭은 엉덩이보다 조금 좁게, 가슴 폭은 어깨 너비에 맞춘다. 둘을 회전체 축의 위치 차이로 낸다.
  const waistHalf = Math.min(hipHalf * 0.9, shoulderHalf * 0.78);
  const waistZ = waistHalf - R * 0.8;
  const chestZ = shoulderHalf - R;
  // 반지름 표는 볼록해야 한다(사이를 메우는 압출이 볼록 단면만 받는다) — 허리 → 가슴의 기울기가 위로 갈수록 준다.
  const profile: [number, number][] = [
    [R * 0.8, baseY],
    [R, 0.72 * H],
    [R * 0.98, 0.79 * H],
    [R * 0.8, 0.83 * H],
    [R * 0.45, 0.852 * H],
    [0, 0.862 * H],
  ];
  return {
    profile,
    axisZ: waistZ,
    tilt: Math.atan2(chestZ - waistZ, chestY - baseY),
    baseY,
  };
}

/**
 * 위에서 본 경기장꼴(양 끝이 반원인 납작한 고리) 단면 — `[x, z]`, 반원의 중심이 z = ±`half`. X 로 90° 눕혀 압출하면
 * 허리띠가 된다(로컬 y → 월드 z).
 */
function stadium(half: number, radius: number): [number, number][] {
  const points: [number, number][] = [];
  for (const [center, from] of [
    [half, 0],
    [-half, Math.PI],
  ] as const) {
    for (let k = 0; k <= 4; k++) {
      const angle = from + (k / 4) * Math.PI;
      points.push([radius * Math.cos(angle), center + radius * Math.sin(angle)]);
    }
  }
  return points;
}

/** 꼴의 `y` 높이 반지름(직선 보간). */
function torsoRadiusAt(shape: TorsoShape, y: number): number {
  const {profile} = shape;
  for (let i = 0; i < profile.length - 1; i++) {
    const [r0, y0] = profile[i];
    const [r1, y1] = profile[i + 1];
    if (y <= y1 || i === profile.length - 2) {
      const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
      return r0 + (r1 - r0) * t;
    }
  }
  return profile[0][0];
}

/**
 * 몸통을 `y0`~`y1` 사이로 잘라 그린다. `grow` 만큼 부풀리면 조끼 · 반사띠처럼 몸통을 감싸는 겹이 된다. 잘린 끝은
 * 막지 않는다 — 위아래는 다른 겹(골반 · 목 · 조끼)에 덮인다.
 */
function torsoSection(
  mesh: MeshBuilder,
  shape: TorsoShape,
  y0: number,
  y1: number,
  grow: number,
  material: MaterialKey
): void {
  const points: [number, number][] = [
    [torsoRadiusAt(shape, y0), y0],
    ...shape.profile.filter(([, y]) => y > y0 + 1e-6 && y < y1 - 1e-6),
    [torsoRadiusAt(shape, y1), y1],
  ].map(([r, y]) => (r > 1e-9 ? [r + grow, y] : [0, y + grow]));
  const cos = Math.cos(shape.tilt);
  for (const side of [1, -1]) {
    // 축을 기울이면 높이가 cos 만큼 줄어드니, 단면 높이를 미리 늘려 어깨 꼭대기가 제 높이에 오게 한다.
    mesh.lathe(
      points.map(([r, y]) => [r, (y - shape.baseY) / cos] as const),
      {
        at: [0, shape.baseY, side * shape.axisZ],
        rotation: {x: side * shape.tilt},
        segments: LIMB_SEGMENTS,
        material,
      }
    );
  }
  // 가운데 — 옆모습(앞뒤 반두께)을 Z 로 압출해 두 회전체 사이를 메운다. 앞(+X) 아래 → 위, 뒤 위 → 아래로 돌면
  // 반시계다.
  const outline: [number, number][] = [
    ...[...points].reverse().map(([r, y]) => [-r, y] as [number, number]),
    ...points.map(([r, y]) => [r, y] as [number, number]),
  ].filter((p, i, all) => {
    // 어깨 꼭대기(반지름 0)는 앞뒤가 만나는 한 점이라 두 번 들어간다. 길이 0 인 변은 법선을 못 가진다.
    const prev = all[(i + all.length - 1) % all.length];
    return p[0] !== prev[0] || p[1] !== prev[1];
  });
  mesh.extrude(outline, shape.axisZ * 2, {material});
}

/**
 * 몸 전체를 그린다. 역할 빌더는 이것을 `build` 로 그대로 내보낸다.
 *
 * 순서가 재질 그룹 수를 정한다 — 같은 재질끼리 이어 그려야 드로우 그룹이 잘게
 * 쪼개지지 않으므로 다리·몸통·팔·머리·보호구 순으로, 같은 색은 한 번에 그린다.
 */
export function buildHumanoid(
  mesh: MeshBuilder,
  params: ParamValues,
  outfit: Outfit
): void {
  const H = num(params.stature, 1.75);
  const physique = pick(params.physique, PHYSIQUE_OPTIONS, 'regular');
  const pose = POSES[pick(params.pose, POSE_OPTIONS, 'standing')];
  const helmet = bool(params.helmet, true);
  const vest = bool(params.vest, true);

  const shoulderW = SHOULDER_WIDTH[physique] * H;
  const torsoD = TORSO_DEPTH[physique] * H;
  const hipW = 0.2 * H;

  const hipY = 0.5 * H;
  const shoulderY = 0.82 * H;
  const neckTop = 0.87 * H;
  const torso = torsoShape(H, shoulderW / 2, hipW / 2, torsoD);

  // ── 다리. 엉덩이 관절에서 허벅지 → 정강이 → 신발. 발바닥이 y = 0 에 앉도록
  // 마디 길이를 잡았다(엉덩이 0.5H − 0.235H − 0.22H = 0.045H = 신발 높이).
  const thighLen = 0.235 * H;
  const shankLen = 0.22 * H;
  const shoeH = 0.045 * H;
  const legZ = hipW / 2 - 0.05 * H;
  // 허벅지는 엉덩이에서 굵고 무릎으로 가늘어진다. 정강이는 위쪽 1/4 에 종아리가 불룩하고, 끝은 바짓단처럼
  // 살짝 벌어져 신발 목을 덮는다(끝은 신발 속이라 막지 않는다).
  const thighProfile: LimbProfile = [
    [0, -0.03 * H],
    [0.05 * H, -0.01 * H],
    [0.053 * H, 0.07 * H],
    [0.037 * H, thighLen],
    [0.024 * H, thighLen + 0.016 * H],
    [0, thighLen + 0.022 * H],
  ];
  const shankProfile: LimbProfile = [
    [0, -0.016 * H],
    [0.034 * H, -0.006 * H],
    [0.041 * H, 0.05 * H],
    [0.03 * H, 0.17 * H],
    [0.032 * H, shankLen],
  ];
  const feet: Vec3[] = [];
  for (const [sideSign, angles] of [
    [-1, pose.legL],
    [1, pose.legR],
  ] as const) {
    const hip: Vec3 = [0, hipY, sideSign * legZ];
    const thigh = limb(mesh, hip, thighLen, thighProfile, angles.thigh, 0, outfit.legs);
    const shank = limb(
      mesh,
      thigh.end,
      shankLen,
      shankProfile,
      angles.shank,
      0,
      outfit.legs
    );
    feet.push(shank.end);
  }
  // 골반. 바지 색으로 그려 상의와 하의 경계가 허리에 생긴다.
  const pelvisD = torsoD * 0.84;
  mesh.bevelBox(pelvisD, 0.09 * H, hipW, {
    at: [0, hipY + 0.012 * H, 0],
    bevel: 0.024 * H,
  });

  // ── 신발 · 허리띠 · 머리카락(검정 무리).
  // 신발은 옆모습(뒤꿈치 · 발등 · 둥근 앞코)을 압출한다. 수평으로 두어, 다리를 돌려도 발바닥이 바닥과 나란하다 —
  // 발까지 따라 돌리면 발레처럼 보인다. 앞코가 +X 라 위에서 봐도 어느 쪽이 앞인지 읽힌다.
  mesh.material('rubber');
  // `[x(H 배), y(신발 높이 배)]` — 발목(정강이 끝)이 원점, 발바닥이 -1.
  const shoe: [number, number][] = [
    [-0.045, -1],
    [0.098, -1],
    [0.105, -0.73],
    [0.09, -0.33],
    [0.04, 0],
    [0, 0.13],
    [-0.035, 0.13],
    [-0.047, -0.33],
  ];
  for (const foot of feet) {
    mesh.extrude(
      shoe.map(([x, y]) => [x * H, y * shoeH] as [number, number]),
      0.062 * H,
      {at: foot}
    );
  }
  // 허리띠 — 허리와 골반이 만나는 이음매를 두르는 납작한 고리. 단면은 몸통과 같은 경기장꼴이라 모서리가 튀지 않는다.
  const beltY = 0.556 * H;
  const beltH = (outfit.toolBelt ? 0.032 : 0.022) * H;
  const beltR = Math.max(
    torsoRadiusAt(torso, beltY) + 0.004 * H,
    pelvisD / 2 + 0.003 * H
  );
  const beltA = Math.max(torso.axisZ, hipW / 2 + 0.003 * H - beltR);
  mesh.extrude(stadium(beltA, beltR), beltH, {
    at: [0, beltY, 0],
    rotation: {x: Math.PI / 2},
  });
  if (outfit.toolBelt) {
    // 공구 벨트 — 양 허리의 파우치와 오른쪽 뒤의 망치 고리. 정비하는 사람으로 읽히는 소품이다.
    for (const sideSign of [1, -1]) {
      mesh.box(0.05 * H, 0.075 * H, 0.03 * H, {
        at: [torsoD * 0.12, hipY + 0.005 * H, sideSign * (hipW / 2 + 0.019 * H)],
      });
    }
    mesh.box(0.03 * H, 0.05 * H, 0.03 * H, {
      at: [-torsoD * 0.32, hipY + 0.015 * H, hipW / 2 + 0.012 * H],
    });
  }

  // ── 몸통. 허리에서 넓어져 가슴에서 가장 넓고, 어깨에서 목으로 비스듬히 내려앉는다.
  // 조끼를 입으면 조끼 아래로 보이는 허리 토막만 그린다 — 덮인 겹은 정점만 먹는다.
  const vestBottom = 0.585 * H;
  const torsoTop = torso.profile[torso.profile.length - 1][1];
  torsoSection(
    mesh,
    torso,
    torso.baseY,
    vest ? vestBottom + 0.01 * H : torsoTop,
    0,
    outfit.torso
  );

  // ── 팔. 어깨 관절은 몸통 옆에 약간 붙여 둔다. 어깨 머리(삼각근)는 구로 덮는다.
  const upperLen = 0.19 * H;
  const foreLen = 0.16 * H;
  const armR = 0.033 * H;
  const shoulderZ = shoulderW / 2 + armR * 0.6;
  const upperProfile: LimbProfile = [
    [0.034 * H, -0.012 * H],
    [0.036 * H, 0],
    [0.029 * H, upperLen - 0.01 * H],
    [0.022 * H, upperLen + 0.012 * H],
    [0, upperLen + 0.018 * H],
  ];
  const foreProfile: LimbProfile = [
    [0, -0.022 * H],
    [0.024 * H, -0.012 * H],
    [0.029 * H, 0.035 * H],
    [0.021 * H, foreLen],
    [0, foreLen + 0.004 * H],
  ];
  const hands: Segment[] = [];
  for (const [sideSign, angles] of [
    [-1, pose.armL],
    [1, pose.armR],
  ] as const) {
    const shoulder: Vec3 = [0, shoulderY - 0.02 * H, sideSign * shoulderZ];
    const upper = limb(
      mesh,
      shoulder,
      upperLen,
      upperProfile,
      angles.upper,
      sideSign * angles.roll,
      outfit.sleeves
    );
    const fore = limb(
      mesh,
      upper.end,
      foreLen,
      foreProfile,
      angles.fore,
      sideSign * angles.roll,
      outfit.sleeves
    );
    hands.push(fore);
    // 어깨 머리(삼각근). 팔을 어느 쪽으로 들어도 몸통 어깨선과 위팔 사이를 둥글게 잇는다.
    mesh.sphere(0.037 * H, {
      at: [0, shoulder[1], sideSign * (shoulderZ - 0.004 * H)],
      segments: LIMB_SEGMENTS,
      rings: 5,
    });
  }

  // ── 살갗 — 손 · 목 · 머리 · 코 · 귀. 같은 재질이라 한 그룹으로 그린다.
  // 손바닥은 몸 쪽(Z)을 보고, 엄지는 앞(+X)에 붙는다. 마디 좌표계를 따르므로 작업 자세에서는 손바닥끼리 마주 본다.
  mesh.material('skin');
  for (const hand of hands) {
    mesh.bevelBox(0.046 * H, 0.072 * H, 0.026 * H, {
      at: add(hand.end, hand.dir, 0.042 * H),
      rotation: hand.rotation,
      bevel: 0.009 * H,
    });
    mesh.box(0.014 * H, 0.034 * H, 0.016 * H, {
      at: add(hand.end, turn([0.024 * H, -0.024 * H, 0], hand.rotation)),
      rotation: hand.rotation,
    });
  }
  mesh.cylinder(0.026 * H, 0.029 * H, 0.07 * H, {
    at: [0, 0.855 * H, 0],
    segments: LIMB_SEGMENTS,
    caps: false,
  });
  // 머리. 턱이 좁고 정수리가 둥근 달걀꼴 회전체를 조금 앞으로 내어, 뒤통수 · 목덜미 쪽이 머리카락 · 안전모에
  // 덮이고 얼굴이 앞(+X)에 선다. 정수리가 정확히 키(1.0H)에 닿는다 — 키 파라미터가 곧 신장이다.
  const chin = neckTop - 0.004 * H;
  const faceX = 0.004 * H;
  mesh.lathe(
    [
      [0, chin],
      [0.03 * H, chin + 0.006 * H],
      [0.045 * H, chin + 0.03 * H],
      [0.05 * H, chin + 0.07 * H],
      [0.046 * H, chin + 0.105 * H],
      [0.03 * H, chin + 0.126 * H],
      [0, 0.998 * H],
    ],
    {at: [faceX, 0, 0], segments: HEAD_SEGMENTS}
  );
  // 코 — 얼굴 가운데의 쐐기. 머리 방향을 가장 싸게 말해 주는 파트다.
  mesh.extrude(
    [
      [0.046 * H, 0.9 * H],
      [0.064 * H, 0.905 * H],
      [0.047 * H, 0.928 * H],
    ],
    0.016 * H
  );
  for (const sideSign of [1, -1]) {
    mesh.box(0.018 * H, 0.03 * H, 0.012 * H, {
      at: [-0.002 * H, 0.92 * H, sideSign * 0.049 * H],
    });
  }

  // ── 눈 · 머리카락. 안전모가 있으면 머리카락을 그리지 않는다 — 모자 속은 안 보인다.
  mesh.material('rubber');
  for (const sideSign of [1, -1]) {
    mesh.box(0.006 * H, 0.008 * H, 0.011 * H, {
      at: [0.0485 * H, 0.932 * H, sideSign * 0.018 * H],
    });
  }
  if (!helmet) {
    // 정수리를 덮는 둥근 모자꼴을 뒤로 물려, 앞은 이마 위에서 멈추고 뒤 · 옆은 귀 위까지 내려온다.
    mesh.lathe(
      [
        [0.054 * H, 0.948 * H],
        [0.056 * H, 0.962 * H],
        [0.049 * H, 0.984 * H],
        [0.03 * H, 0.997 * H],
        [0, H],
      ],
      {at: [-0.009 * H, 0, 0], segments: HEAD_SEGMENTS}
    );
    mesh.bevelBox(0.024 * H, 0.036 * H, 0.07 * H, {
      at: [-0.037 * H, 0.934 * H, 0],
      bevel: 0.009 * H,
    });
  }

  // ── 안전모. 둥근 갓 + 둘레 챙 + 앞챙. 앞챙이 얼굴 쪽으로만 길게 나와, 위에서 봐도 어느 쪽이 앞인지 읽힌다.
  if (helmet) {
    mesh.material(outfit.helmet);
    const base = 0.952 * H;
    const cx = -0.006 * H;
    mesh.lathe(
      [
        [0.06 * H, base - 0.002 * H],
        [0.061 * H, base + 0.018 * H],
        [0.056 * H, base + 0.044 * H],
        [0.044 * H, base + 0.066 * H],
        [0.024 * H, base + 0.08 * H],
        [0, base + 0.085 * H],
      ],
      {at: [cx, 0, 0], segments: 12}
    );
    // 둘레 챙 — 쐐기 단면을 반시계로 돌아 닫은 고리. 바깥으로 갈수록 얇게 처진다.
    mesh.lathe(
      [
        [0.058 * H, base - 0.004 * H],
        [0.073 * H, base - 0.009 * H],
        [0.06 * H, base + 0.004 * H],
        [0.058 * H, base - 0.004 * H],
      ],
      {at: [cx, 0, 0], segments: 12}
    );
    // 앞챙. 위에서 본 반달꼴을 눕혀 압출한다(로컬 y → 월드 z).
    mesh.extrude(
      [
        [0.03 * H, -0.062 * H],
        [0.075 * H, -0.054 * H],
        [0.106 * H, -0.034 * H],
        [0.12 * H, 0],
        [0.106 * H, 0.034 * H],
        [0.075 * H, 0.054 * H],
        [0.03 * H, 0.062 * H],
      ],
      0.006 * H,
      {at: [0, base - 0.007 * H, 0], rotation: {x: Math.PI / 2}}
    );
  }

  // ── 안전 조끼. 몸통을 감싸는 겹으로 허리 위부터 어깨까지 덮고, 앞은 V 자로 트여 셔츠가 보인다. 반사띠는
  // 허리를 두 줄로 두르고 앞뒤로 어깨를 향해 두 줄씩 올라간다 — 형광 조끼의 실물 배치다.
  if (vest) {
    const vestGrow = 0.008 * H;
    torsoSection(mesh, torso, vestBottom, torsoTop, vestGrow, outfit.vest);
    // 앞섶의 V 트임. 어깨에서 목으로 눕는 앞면을 따라 뒤로 젖혀 붙인다(로컬 y 가 앞면의 기울기를 따른다).
    // 앞면은 위로 갈수록 꺾여 눕는다. 한 평면으로 붙이므로 꺾이는 곳(0.83H) 아래에서 멈춰야 면 안으로 묻히지
    // 않는다 — 그 위는 목둘레를 감싼 조끼 깃이다.
    const vTip = 0.795 * H;
    const vTop = 0.83 * H;
    const tipX = torsoRadiusAt(torso, vTip) + vestGrow;
    const topX = torsoRadiusAt(torso, vTop) + vestGrow;
    const lean = Math.atan2(tipX - topX, vTop - vTip);
    const vLength = Math.hypot(tipX - topX, vTop - vTip);
    mesh.extrude(
      [
        [0, 0],
        [0.034 * H, vLength],
        [-0.034 * H, vLength],
      ],
      0.003 * H,
      {
        at: [tipX + 0.0015 * H, vTip, 0],
        rotation: {y: Math.PI / 2, x: -lean},
        material: outfit.torso,
      }
    );
    mesh.material('paint');
    const stripe = 0.018 * H;
    for (const y of [0.615 * H, 0.675 * H]) {
      torsoSection(
        mesh,
        torso,
        y - stripe / 2,
        y + stripe / 2,
        vestGrow + 0.003 * H,
        'paint'
      );
    }
    // 세로 띠 — 가슴 앞뒤로 두 줄씩. 몸통 앞면의 불룩함을 따라 아래 · 위 끝을 잇는다.
    const riseBottom = 0.675 * H + stripe / 2;
    const riseTop = 0.79 * H;
    const x0 = torsoRadiusAt(torso, riseBottom) + vestGrow + 0.002 * H;
    const x1 = torsoRadiusAt(torso, riseTop) + vestGrow + 0.002 * H;
    const riseLength = Math.hypot(x1 - x0, riseTop - riseBottom);
    for (const face of [1, -1]) {
      for (const z of [0.048 * H, -0.048 * H]) {
        mesh.box(0.005 * H, riseLength, stripe, {
          at: [(face * (x0 + x1)) / 2, (riseBottom + riseTop) / 2, z],
          rotation: {z: Math.atan2(-face * (x1 - x0), riseTop - riseBottom)},
        });
      }
    }
  }

  // ── 손에 든 것. 태블릿은 왼손 끝에 아래팔 방향으로 쥔다 — 파란 범퍼 케이스와 앞(+X)을 보는 검은 화면.
  if (outfit.handheld === 'tablet') {
    const hand = hands[0];
    const at = add(hand.end, hand.dir, 0.05 * H);
    mesh.box(0.012 * H, 0.14 * H, 0.1 * H, {
      at,
      rotation: hand.rotation,
      material: 'accent',
    });
    mesh.box(0.002 * H, 0.122 * H, 0.084 * H, {
      at: add(at, turn([0.0065 * H, 0, 0], hand.rotation)),
      rotation: hand.rotation,
      material: 'screen',
    });
  }
}
