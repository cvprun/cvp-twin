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

/** 자세 하나 — 사지 각도(도). `pitch` 는 앞(+X)으로, `roll` 은 몸 바깥쪽으로. */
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

function add(a: Vec3, b: Vec3, scale = 1): Vec3 {
  return [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale];
}

interface Segment {
  end: Vec3;
  dir: Vec3;
  rotation: Rotation;
}

/**
 * 원기둥 마디 하나를 `pivot` 에서 늘어뜨린다. 뿌리 쪽이 굵고 끝이 가는 원뿔대라
 * 팔·다리가 파이프로 읽히지 않는다. 다음 마디를 이을 끝점을 돌려준다.
 */
function limb(
  mesh: MeshBuilder,
  pivot: Vec3,
  length: number,
  radiusRoot: number,
  radiusTip: number,
  pitchDeg: number,
  rollDeg: number,
  material: MaterialKey
): Segment {
  const dir = limbDirection(pitchDeg, rollDeg);
  const rotation: Rotation = {x: rollDeg * DEG, z: pitchDeg * DEG};
  // 원기둥의 로컬 +Y 가 뿌리 쪽이므로 radiusTop 이 뿌리 굵기다.
  mesh.material(material).cylinder(radiusRoot, radiusTip, length, {
    at: add(pivot, dir, length / 2),
    rotation,
    segments: 12,
  });
  return {end: add(pivot, dir, length), dir, rotation};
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

  // ── 다리. 엉덩이 관절에서 허벅지 → 정강이 → 신발. 발바닥이 y = 0 에 앉도록
  // 마디 길이를 잡았다(엉덩이 0.5H − 0.235H − 0.22H = 0.045H = 신발 높이).
  const thighLen = 0.235 * H;
  const shankLen = 0.22 * H;
  const shoeH = 0.045 * H;
  const legZ = hipW / 2 - 0.05 * H;
  for (const [side, angles] of [
    [-1, pose.legL],
    [1, pose.legR],
  ] as const) {
    const hip: Vec3 = [0, hipY, side * legZ];
    const thigh = limb(
      mesh,
      hip,
      thighLen,
      0.052 * H,
      0.042 * H,
      angles.thigh,
      0,
      outfit.legs
    );
    const shank = limb(
      mesh,
      thigh.end,
      shankLen,
      0.042 * H,
      0.034 * H,
      angles.shank,
      0,
      outfit.legs
    );
    // 신발은 수평으로 둔다. 다리를 돌려도 발끝을 바닥과 나란히 두는 편이 걷는
    // 사람으로 읽힌다 — 발까지 따라 돌리면 발레처럼 보인다.
    mesh.material('rubber').box(0.15 * H, shoeH, 0.065 * H, {
      at: [shank.end[0] + 0.03 * H, shank.end[1] - shoeH / 2, shank.end[2]],
    });
  }

  // ── 몸통. 가슴은 어깨 너비, 배는 엉덩이 너비로 갈라 실루엣에 허리를 만든다.
  const chestH = 0.17 * H;
  const bellyH = shoulderY - hipY - chestH;
  const chestY = shoulderY - chestH / 2;
  const bellyY = hipY + bellyH / 2;
  mesh.material(outfit.torso);
  mesh.box(torsoD, chestH, shoulderW, {at: [0, chestY, 0]});
  mesh.box(torsoD * 0.92, bellyH + 0.01 * H, (shoulderW + hipW) / 2, {
    at: [0, bellyY + 0.005 * H, 0],
  });
  // 엉덩이. 바지 색으로 그려 상의와 하의 경계가 허리에 생긴다.
  mesh
    .material(outfit.legs)
    .box(torsoD * 0.9, 0.08 * H, hipW, {at: [0, hipY + 0.02 * H, 0]});

  // ── 팔. 어깨 관절은 몸통 옆에 약간 붙여 둔다.
  const upperLen = 0.19 * H;
  const foreLen = 0.16 * H;
  const armR = 0.033 * H;
  const shoulderZ = shoulderW / 2 + armR * 0.6;
  const hands: Segment[] = [];
  for (const [side, angles] of [
    [-1, pose.armL],
    [1, pose.armR],
  ] as const) {
    const shoulder: Vec3 = [0, shoulderY - 0.02 * H, side * shoulderZ];
    // 어깨 관절. 몸통과 위팔 사이의 틈을 덮는다.
    mesh.material(outfit.sleeves).cylinder(armR * 1.15, armR * 1.15, armR * 1.6, {
      at: shoulder,
      rotation: {x: Math.PI / 2},
      segments: 10,
    });
    const upper = limb(
      mesh,
      shoulder,
      upperLen,
      armR,
      armR * 0.85,
      angles.upper,
      side * angles.roll,
      outfit.sleeves
    );
    const fore = limb(
      mesh,
      upper.end,
      foreLen,
      armR * 0.85,
      armR * 0.7,
      angles.fore,
      side * angles.roll,
      outfit.sleeves
    );
    hands.push(fore);
  }
  // 손은 살색이라 팔과 갈라 한 그룹으로 그린다.
  mesh.material('skin');
  for (const hand of hands) {
    mesh.box(0.035 * H, 0.08 * H, 0.045 * H, {
      at: add(hand.end, hand.dir, 0.035 * H),
      rotation: hand.rotation,
    });
  }

  // ── 목·머리. 머리는 모서리를 깎은 상자를 Z 로 압출한 것이다 — 원기둥은 깡통,
  // 상자는 로봇으로 읽힌다. 눈높이(0.93H)가 머리 중심에 오도록 높이를 잡았다.
  mesh.cylinder(0.03 * H, 0.032 * H, neckTop - shoulderY + 0.02 * H, {
    at: [0, (shoulderY + neckTop) / 2, 0],
    segments: 10,
  });
  const headH = 0.13 * H;
  const headD = 0.11 * H;
  const headW = 0.095 * H;
  const headY = neckTop + headH / 2;
  const c = 0.028 * H;
  const hx = headD / 2;
  const hy = headH / 2;
  mesh.extrude(
    [
      [-hx + c, -hy],
      [hx - c, -hy],
      [hx, -hy + c],
      [hx, hy - c],
      [hx - c, hy],
      [-hx + c, hy],
      [-hx, hy - c],
      [-hx, -hy + c],
    ],
    headW,
    {at: [0, headY, 0]}
  );

  // ── 머리 위. 안전모가 있으면 머리카락을 그리지 않는다 — 모자 속은 안 보인다.
  const crown = neckTop + headH;
  if (helmet) {
    // 안전모. 머리보다 조금 큰 원뿔대 + 챙. 정면(+X)에 짧은 앞챙을 더 붙여 어느
    // 쪽이 얼굴인지 위에서 봐도 읽히게 한다.
    mesh.material(outfit.helmet);
    mesh.cylinder(0.05 * H, 0.078 * H, 0.06 * H, {
      at: [0, crown - 0.005 * H + 0.03 * H, 0],
      segments: 14,
    });
    mesh.cylinder(0.088 * H, 0.088 * H, 0.008 * H, {
      at: [0, crown - 0.006 * H, 0],
      segments: 14,
    });
    mesh.box(0.045 * H, 0.008 * H, 0.09 * H, {at: [0.095 * H, crown - 0.006 * H, 0]});
  } else {
    mesh.material('rubber').box(headD * 0.95, headH * 0.32, headW * 1.04, {
      at: [-0.008 * H, crown - headH * 0.16, 0],
    });
  }

  // ── 안전 조끼. 가슴 앞뒤에 얇게 덧대고, 반사 띠는 금속색으로 한 줄.
  if (vest) {
    const vestH = chestH * 0.95;
    const vestW = shoulderW * 0.92;
    mesh.material(outfit.vest);
    for (const x of [torsoD / 2 + 0.006 * H, -torsoD / 2 - 0.006 * H]) {
      mesh.box(0.012 * H, vestH, vestW, {at: [x, chestY, 0]});
    }
    // 어깨 위를 넘어가는 띠. 앞뒤 판을 잇는다.
    for (const z of [vestW * 0.3, -vestW * 0.3]) {
      mesh.box(torsoD + 0.024 * H, 0.012 * H, 0.05 * H, {
        at: [0, shoulderY + 0.002 * H, z],
      });
    }
    mesh.material('metal');
    for (const x of [torsoD / 2 + 0.013 * H, -torsoD / 2 - 0.013 * H]) {
      mesh.box(0.004 * H, 0.02 * H, vestW * 0.95, {at: [x, chestY - 0.02 * H, 0]});
    }
  }

  // ── 공구 벨트. 허리를 두르는 띠와 오른쪽 앞의 파우치.
  if (outfit.toolBelt) {
    mesh.material('rubber');
    mesh.box(torsoD * 0.95 + 0.012 * H, 0.03 * H, hipW + 0.012 * H, {
      at: [0, hipY + 0.045 * H, 0],
    });
    mesh.box(0.05 * H, 0.08 * H, 0.07 * H, {
      at: [torsoD / 2 + 0.015 * H, hipY - 0.01 * H, hipW * 0.3],
    });
  }

  // ── 손에 든 것. 태블릿은 왼손 끝에 아래팔 방향으로 얹는다.
  if (outfit.handheld === 'tablet') {
    const hand = hands[0];
    mesh.material('accent').box(0.012 * H, 0.14 * H, 0.1 * H, {
      at: add(hand.end, hand.dir, 0.05 * H),
      rotation: hand.rotation,
    });
  }
}
