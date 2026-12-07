import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {
  LightShaft,
  ParametricBuilder,
  ParamValues,
  Vec3,
} from '@/lib/twin/parametric/types';

import {bool, count, int, num, pick} from '@/lib/twin/parametric/builders/shared';

/**
 * 공장동 셸 — 기둥·벽·트러스·지붕·천창·등기구를 한 노드가 세운다.
 *
 * 벽(`wall-panel`)과 기둥(`structural-column`)은 이미 있었지만, 실내가 살풍경한
 * 실제 이유는 **지붕이 없다는 것**이었다. 하늘 아래 벽만 서 있으면 그 안은 실내가
 * 아니라 울타리다. 그렇다고 벽 넷·기둥 스무 개·보 열댓 개를 손으로 놓게 하면
 * 한 동 세우는 데 반나절이 든다 — 한 번에 서야 한다.
 *
 * 실광원을 늘리지 않는 것이 이 빌더의 핵심 제약이다. 지붕이 태양을 가리면 안이
 * 검어지는데, 이를 포인트 라이트 수십 개로 메우면 VR 이 감당하지 못한다. 대신
 * 등기구는 emissive 로 "켜져 보이게" 하고, 실제 밝기는 `environment.interior.ambient`
 * 로 반구광에 얹는다.
 */
export const FACTORY_HALL_ID = 'factory-hall';

export const ROOF_KINDS = ['gable', 'flat', 'sawtooth'] as const;
export const OPEN_SIDES = ['none', 'front', 'back', 'left', 'right', 'all'] as const;

/** 등기구 하나가 반구광에 얹는 세기. 40 개를 켜면 1.6 으로 상한(2.0)에 가깝다. */
const AMBIENT_PER_LIGHT = 0.04;
/** 빛줄기 길이(m). 천창에서 바닥까지 닿을 만큼. */
const SHAFT_LENGTH = 24;

const COLUMN = 0.3;
const WALL_T = 0.12;
const PURLIN = 0.12;
const LAMP_W = 0.24;
const LAMP_L = 1.2;
const LAMP_H = 0.12;
/** 기둥을 H 단면(상자 셋)으로 그리는 베이 수 상한. 그보다 많으면 상자 하나로 그려 정점을 지킨다. */
const SHAPED_COLUMN_BAYS = 12;

function openings(side: string): {
  front: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
} {
  const all = side === 'all';
  return {
    front: all || side === 'front',
    back: all || side === 'back',
    left: all || side === 'left',
    right: all || side === 'right',
  };
}

const factoryHall: ParametricBuilder = {
  id: FACTORY_HALL_ID,
  nameKey: 'factoryHall',
  category: 'infrastructure',
  tags: ['building', 'hall', 'shell', 'roof', 'indoor', 'factory', 'warehouse'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 30,
      min: 10,
      max: 120,
      step: 1,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 48,
      min: 10,
      max: 200,
      step: 1,
      unit: 'm',
    },
    eaveHeight: {
      kind: 'number',
      labelKey: 'eaveHeight',
      // 크레인이 운행되는 공장동의 처마가 대개 8 m 대다.
      default: 8,
      min: 4,
      max: 20,
      step: 0.5,
      unit: 'm',
    },
    roof: {kind: 'enum', labelKey: 'roof', default: 'gable', options: ROOF_KINDS},
    bays: {kind: 'integer', labelKey: 'bays', default: 6, min: 2, max: 20},
    skylights: {kind: 'boolean', labelKey: 'skylights', default: true},
    openSide: {
      kind: 'enum',
      labelKey: 'openSide',
      default: 'none',
      options: OPEN_SIDES,
    },
    lights: {kind: 'integer', labelKey: 'lights', default: 12, min: 0, max: 40},
    lightShafts: {kind: 'boolean', labelKey: 'lightShafts', default: true},
  },

  build(params: ParamValues) {
    const width = num(params.width, 30);
    const depth = num(params.depth, 48);
    const eave = num(params.eaveHeight, 8);
    const roof = pick(params.roof, ROOF_KINDS, 'gable');
    const bays = int(params.bays, 6);
    const skylights = bool(params.skylights, true);
    const open = openings(pick(params.openSide, OPEN_SIDES, 'none'));
    const lights = count(params.lights, 12);
    const shaftsOn = bool(params.lightShafts, true);

    const b = new MeshBuilder();
    const hw = width / 2;
    const hd = depth / 2;
    const bayStep = depth / bays;
    // 박공 마루 높이. 1/8 물매가 공장 지붕의 표준에 가깝다.
    const ridge = roof === 'flat' ? eave : eave + width / 8;
    const roofTop = roof === 'sawtooth' ? eave + width / 12 : ridge;
    // 처마 · 박공 끝의 내민 길이. 발자국(경계 상자)이 벽선에서 몇 % 이상 커지지 않게 폭에 묶는다.
    const eaveOut = Math.min(0.18, width * 0.012);
    const gableOut = Math.min(0.1, depth * 0.005);
    const wallFace = WALL_T / 2;

    // 골조는 벽 안쪽에 선다. 벽선에 정확히 두면 기둥 · 트러스가 벽 판과 같은 면을 나눠 얼룩이 진다.
    const frameX = hw - wallFace - COLUMN / 2 - 0.02;
    const frameZ = (i: number) => {
      const z = -hd + bayStep * i;
      const limit = hd - wallFace - COLUMN / 2 - 0.02;
      return Math.max(-limit, Math.min(limit, z));
    };

    // --- 기둥 -------------------------------------------------------------
    // 양쪽 벽선을 따라 베이마다 한 쌍. 안쪽 기둥은 두지 않는다 — 실제 공장동도
    // 스팬을 트러스로 넘기고, 바닥에 기둥이 서면 설비를 놓을 자리가 사라진다.
    b.material('frame');
    const shaped = bays <= SHAPED_COLUMN_BAYS;
    for (let i = 0; i <= bays; i += 1) {
      const z = frameZ(i);
      for (const x of [-frameX, frameX]) {
        if (shaped) {
          // H 형강 — 웨브가 벽과 직각(X)이고 플랜지가 베이 방향(Z)을 본다.
          for (const dz of [-1, 1]) {
            b.box(COLUMN, eave, 0.03, {
              at: [x, eave / 2, z + dz * (COLUMN / 2 - 0.015)],
            });
          }
          b.box(COLUMN - 0.04, eave, 0.02, {
            at: [x, eave / 2, z],
            rotation: {y: Math.PI / 2},
          });
        } else {
          b.box(COLUMN, eave, COLUMN, {at: [x, eave / 2, z]});
        }
      }
    }

    // --- 트러스 · 중도리 ---------------------------------------------------
    // 베이마다 상현재·하현재와 사재 넷. 지붕이 허공에 뜬 판이 아니라 얹힌 것으로
    // 읽히려면 아래를 받치는 것이 보여야 한다. 상현재는 지붕판 아래로 중도리 한 켜만큼 내려 앉혀, 판과 같은 면을
    // 나누지 않는다.
    const rise = ridge - eave;
    const slope = Math.atan2(rise, hw);
    const rafter = Math.hypot(rise, hw);
    const [sinS, cosS] = [Math.sin(slope), Math.cos(slope)];
    const drop = PURLIN * 2;
    b.material('steel');
    for (let i = 0; i <= bays; i += 1) {
      const z = frameZ(i);
      // 하현재 — 처마 높이의 수평보.
      b.box(width - WALL_T, PURLIN, PURLIN, {at: [0, eave - PURLIN / 2, z]});
      if (roof !== 'gable') {
        continue;
      }
      // 상현재 둘 — 처마에서 마루까지 기울어 오른다.
      for (const sign of [-1, 1]) {
        b.box(rafter, PURLIN, PURLIN, {
          at: [(sign * hw) / 2 - sign * sinS * drop, eave + rise / 2 - cosS * drop, z],
          rotation: {z: sign * -slope},
        });
      }
      // 사재 — 상현과 하현 사이를 나눈다.
      // 베이가 많으면 사재를 둘로 줄인다. 촘촘한 트러스 열에서 사재 개수는 보이지 않고 정점만 는다.
      for (const t of shaped ? [-0.6, -0.25, 0.25, 0.6] : [-0.4, 0.4]) {
        const x = t * hw;
        const top = eave + rise * (1 - Math.abs(t)) - drop / cosS - PURLIN / 2;
        b.box(PURLIN * 0.6, top - eave, PURLIN * 0.6, {at: [x, (eave + top) / 2, z]});
      }
    }
    if (roof === 'gable') {
      // 중도리 — 트러스 위를 길이 방향으로 잇는 줄. 안에서 올려다볼 때 지붕의 결이 된다.
      for (const sign of [-1, 1]) {
        for (const t of [0.15, 0.45, 0.75]) {
          const x = sign * hw * (1 - t);
          const y = eave + rise * t - (PURLIN / 2 + PURLIN / 2) / cosS;
          b.box(PURLIN * 0.5, PURLIN, depth - WALL_T, {
            at: [x, y, 0],
            rotation: {z: sign * -slope},
          });
        }
      }
    }

    // --- 벽 ---------------------------------------------------------------
    // 샌드위치 패널 벽. 콘크리트 걸레벽(기초) 위에 서고, 패널 이음매가 가로줄로 남으며, 처마 밑을 브랜드색 띠가
    // 두른다. 긴 벽(좌우)은 높은 곳에 리본창을 두른다 — 창 띠를 벽 상자 사이의 빈자리에 끼워 안이 비쳐 보이게 한다.
    const plinthH = Math.min(0.6, eave * 0.08);
    const sill = eave * 0.55;
    const head = Math.min(eave - 1, sill + Math.max(1, eave * 0.16));
    const windowBand = head - sill > 0.4;
    const parapet = roof === 'flat' ? Math.min(0.35, eave * 0.04) : 0;
    const wallTop = eave + parapet;
    const seamStep = Math.max(1.2, eave / 6);
    const fasciaH = Math.min(0.5, eave * 0.06);

    interface Wall {
      /** 벽 길이 방향이 X 인가(앞뒤 벽). */
      alongX: boolean;
      /** 벽 중심선의 좌표(X 또는 Z). */
      at: number;
      length: number;
      windows: boolean;
    }
    const walls: Wall[] = [];
    if (!open.left) {
      walls.push({alongX: false, at: -hw, length: depth, windows: windowBand});
    }
    if (!open.right) {
      walls.push({alongX: false, at: hw, length: depth, windows: windowBand});
    }
    if (!open.front) {
      walls.push({alongX: true, at: hd, length: width, windows: false});
    }
    if (!open.back) {
      walls.push({alongX: true, at: -hd, length: width, windows: false});
    }

    /** 벽 좌표계(가로 u · 높이 y · 바깥으로 n)로 상자를 놓는다. */
    const wallBox = (
      wall: Wall,
      u: number,
      length: number,
      y0: number,
      y1: number,
      thickness: number,
      out = 0
    ) => {
      const sign = Math.sign(wall.at) || 1;
      const n = wall.at + sign * out;
      const h = y1 - y0;
      if (h <= 0.001 || length <= 0.001) {
        return;
      }
      if (wall.alongX) {
        b.box(length, h, thickness, {at: [u, (y0 + y1) / 2, n]});
      } else {
        b.box(thickness, h, length, {at: [n, (y0 + y1) / 2, u]});
      }
    };

    for (const wall of walls) {
      b.material('concrete');
      wallBox(wall, 0, wall.length + WALL_T + 0.08, 0, plinthH, WALL_T + 0.08);
      b.material('housing');
      if (wall.windows) {
        wallBox(wall, 0, wall.length, plinthH, sill, WALL_T);
        wallBox(wall, 0, wall.length, head, wallTop, WALL_T);
      } else {
        wallBox(wall, 0, wall.length, plinthH, wallTop, WALL_T);
      }
      // 패널 이음매 — 바깥면에 얇게. 창 띠와 처마 띠는 건너뛴다.
      b.material('frame');
      for (let y = plinthH + seamStep; y < eave - fasciaH - 0.2; y += seamStep) {
        if (wall.windows && y > sill - 0.15 && y < head + 0.15) {
          continue;
        }
        wallBox(wall, 0, wall.length, y - 0.015, y + 0.015, 0.008, wallFace + 0.004);
      }
      // 처마 띠.
      b.material('accent');
      wallBox(
        wall,
        0,
        wall.length + 0.004,
        eave - fasciaH,
        eave,
        0.012,
        wallFace + 0.006
      );
      if (parapet > 0) {
        // 평지붕 파라펫의 두겁(코핑).
        b.material('metal');
        wallBox(
          wall,
          0,
          wall.length + WALL_T + 0.06,
          wallTop,
          wallTop + 0.04,
          WALL_T + 0.06
        );
      }
      if (wall.windows) {
        b.material('glass');
        wallBox(wall, 0, wall.length, sill, head, WALL_T * 0.4);
        // 창틀 — 창대 · 인방과 기둥 줄마다 멀리언. 기둥 줄에 맞추면 바깥에서 베이 간격이 읽힌다.
        b.material('metal');
        wallBox(wall, 0, wall.length, sill - 0.06, sill, WALL_T + 0.06);
        wallBox(wall, 0, wall.length, head, head + 0.05, WALL_T + 0.04);
        const mullions = Math.min(bays + 1, 13);
        for (let i = 0; i < mullions; i++) {
          const u = -hd + (depth * i) / (mullions - 1);
          const clamped = Math.max(-hd + 0.04, Math.min(hd - 0.04, u));
          wallBox(wall, clamped, 0.08, sill, head, WALL_T + 0.02);
        }
      }
    }

    // 박공 벽 — 앞뒤 벽 위의 삼각 면. 비워 두면 지붕 밑이 뚫린 헛간이 된다.
    if (roof === 'gable') {
      b.material('housing');
      for (const [closed, z] of [
        [!open.front, hd],
        [!open.back, -hd],
      ] as const) {
        if (closed) {
          b.extrude(
            [
              [-hw, 0],
              [hw, 0],
              [0, rise],
            ],
            WALL_T,
            {at: [0, eave, z]}
          );
        }
      }
    }
    // 박공 꼭대기의 환기 루버 — 비어 있는 삼각 면에 하나. 실제로도 박공 벽에는 열기를 빼는 루버가 붙는다.
    if (roof === 'gable' && rise > 1.2) {
      const louverW = Math.min(2.4, width * 0.08);
      const louverH = Math.min(1.2, rise * 0.3);
      const louverY = eave + rise * 0.45;
      for (const [closed, sign] of [
        [!open.front, 1],
        [!open.back, -1],
      ] as const) {
        if (!closed) {
          continue;
        }
        const z = sign * (hd + wallFace);
        b.material('steel').box(louverW, louverH, 0.04, {at: [0, louverY, z]});
        b.material('metal');
        for (let i = 0; i < 4; i++) {
          b.box(louverW - 0.06, 0.04, 0.03, {
            at: [0, louverY - louverH / 2 + (louverH * (i + 0.5)) / 4, z + sign * 0.03],
          });
        }
      }
    }

    // 톱날 지붕의 옆 벽 — 베이마다 낮은 쪽에서 높은 쪽으로 오르는 직각삼각형.
    if (roof === 'sawtooth') {
      b.material('housing');
      const toothRise = roofTop - eave;
      for (const [closed, x] of [
        [!open.left, -hw],
        [!open.right, hw],
      ] as const) {
        if (!closed) {
          continue;
        }
        for (let i = 0; i < bays; i += 1) {
          const z0 = -hd + bayStep * i;
          // 프로파일 X 가 월드 −Z 로 눕는다(Ry 90°).
          b.extrude(
            [
              [-z0, 0],
              [-z0, toothRise],
              [-(z0 + bayStep), 0],
            ],
            WALL_T,
            {at: [x, eave, 0], rotation: {y: Math.PI / 2}}
          );
        }
      }
    }

    // --- 출입구 -----------------------------------------------------------
    // 앞벽에 화물용 셔터 하나와 사람 출입문 하나. 문이 없는 상자는 건물이 아니라 컨테이너로 읽힌다.
    if (!open.front) {
      const doorW = Math.min(5, width * 0.2);
      const doorH = Math.min(5.5, eave * 0.62);
      const doorX = -width * 0.2;
      const face = hd + wallFace;
      b.material('steel');
      for (const sx of [-1, 1]) {
        b.box(0.18, doorH + 0.1, 0.1, {
          at: [doorX + sx * (doorW / 2 + 0.09), (doorH + 0.1) / 2, face + 0.05],
        });
      }
      b.box(doorW + 0.36, 0.5, 0.26, {at: [doorX, doorH + 0.3, face + 0.13]});
      b.material('metal');
      b.box(doorW, doorH, 0.04, {at: [doorX, doorH / 2, face + 0.02]});
      b.material('frame');
      const slats = Math.min(10, Math.max(3, Math.round(doorH / 0.5)));
      for (let i = 1; i < slats; i++) {
        b.box(doorW - 0.02, 0.025, 0.012, {
          at: [doorX, (doorH * i) / slats, face + 0.045],
        });
      }
      // 셔터 아랫단의 경고 띠와 양옆 볼라드 — 지게차가 드나드는 문이다.
      b.material('warning');
      b.box(doorW, 0.1, 0.05, {at: [doorX, 0.05, face + 0.03]});
      for (const sx of [-1, 1]) {
        b.cylinder(0.09, 0.09, 1.1, {
          at: [doorX + sx * (doorW / 2 + 0.4), 0.55, face + 0.13],
          segments: 12,
        });
      }

      const manX = width * 0.28;
      b.material('steel');
      b.box(1.1, 2.3, 0.06, {at: [manX, 1.15, face + 0.03]});
      b.material('accent');
      b.box(0.96, 2.18, 0.04, {at: [manX, 1.09, face + 0.05]});
      b.material('metal');
      b.box(0.14, 0.03, 0.04, {at: [manX + 0.32, 1.05, face + 0.085]});
      b.box(1.4, 0.06, 0.26, {at: [manX, 2.55, face + 0.13]});
    }

    // --- 지붕 -------------------------------------------------------------
    const shafts: LightShaft[] = [];
    const roofDepth = depth + gableOut * 2;
    if (roof === 'flat') {
      b.material('metal');
      b.box(width, PURLIN, depth, {at: [0, eave + PURLIN / 2, 0]});
      // 저물매 금속 지붕의 이음 리브. 파라펫 안쪽이라 실루엣은 그대로다.
      const ribs = Math.min(24, Math.max(8, Math.round(depth / 2.4)));
      b.material('frame');
      for (let k = 0; k < ribs; k++) {
        const z = -depth / 2 + (depth * (k + 0.5)) / ribs;
        b.box(width - WALL_T, 0.03, 0.05, {at: [0, eave + PURLIN + 0.015, z]});
      }
      if (skylights) {
        // 평지붕의 천창은 마루선을 따라 난 띠다.
        b.material('glass').box(width * 0.16, PURLIN * 1.2, depth * 0.8, {
          at: [0, eave + PURLIN, 0],
        });
        b.material('metal').box(width * 0.16 + 0.12, PURLIN * 0.6, depth * 0.8 + 0.12, {
          at: [0, eave + PURLIN * 1.1, 0],
        });
        shafts.push({
          center: [0, eave, 0],
          width: width * 0.16,
          length: SHAFT_LENGTH,
        });
      }
    } else if (roof === 'gable') {
      // 지붕판은 처마 밖으로 내민다. 판의 중심선이 (±hw, 처마) 와 (0, 마루) 를 지나는 것은 이전과 같다.
      const panel = rafter + eaveOut / cosS;
      const out = eaveOut / cosS / 2;
      const normal = (sign: number): [number, number] => [sign * sinS, cosS];
      const center = (sign: number): [number, number] => [
        (sign * hw) / 2 + sign * cosS * out,
        eave + rise / 2 - sinS * out,
      ];
      b.material('metal');
      for (const sign of [-1, 1]) {
        const [cx, cy] = center(sign);
        b.box(panel, PURLIN, roofDepth, {
          at: [cx, cy, 0],
          rotation: {z: sign * -slope},
        });
      }
      // 골판 리브 — 물매 방향으로 흐르는 솟은 줄. 판 한 장의 지붕은 종이처럼 읽힌다. 개수를 묶어 길이 200 m 에서도
      // 정점이 지붕판보다 몇 배로 불지 않게 한다.
      const ribs = Math.min(24, Math.max(8, Math.round(depth / 2.4)));
      b.material('frame');
      for (const sign of [-1, 1]) {
        const [cx, cy] = center(sign);
        const [nx, ny] = normal(sign);
        const lift = PURLIN / 2 + 0.02;
        for (let k = 0; k < ribs; k++) {
          const z = -roofDepth / 2 + (roofDepth * (k + 0.5)) / ribs;
          b.box(panel - 0.02, 0.04, 0.06, {
            at: [cx + nx * lift, cy + ny * lift, z],
            rotation: {z: sign * -slope},
          });
        }
      }
      // 마루 환기구 — 마루를 따라 길게 솟은 갓. 박공 공장동의 실루엣을 가장 그것답게 만드는 부재다.
      const ventW = Math.min(0.9, width * 0.03);
      const ventH = Math.min(0.3, width * 0.012);
      b.material('steel');
      b.box(ventW, ventH + PURLIN, depth * 0.7, {at: [0, ridge + ventH / 2, 0]});
      b.material('metal');
      b.box(ventW * 1.7, 0.04, depth * 0.7 + 0.1, {
        at: [0, ridge + ventH + PURLIN / 2, 0],
      });
      // 마루 덮개 — 두 판이 만나는 선.
      b.box(Math.min(0.6, width * 0.02), 0.03, roofDepth, {
        at: [0, ridge + PURLIN / 2 + 0.01, 0],
      });
      // 처마 홈통과 선홈통.
      b.material('steel');
      for (const sign of [-1, 1]) {
        const gx = sign * (hw + wallFace + eaveOut * 0.55);
        const gy = eave - eaveOut * Math.tan(slope) - PURLIN / (2 * cosS) - 0.07;
        b.box(eaveOut * 0.7, 0.14, roofDepth, {at: [gx, gy, 0]});
        const closed = sign < 0 ? !open.left : !open.right;
        if (closed) {
          for (const sz of [-1, 1]) {
            b.cylinder(0.05, 0.05, eave - 0.2, {
              at: [
                sign * (hw + wallFace + 0.07),
                (eave - 0.2) / 2 + 0.05,
                sz * (hd - 0.4),
              ],
              segments: 8,
            });
          }
        }
      }
      if (skylights) {
        // 박공 지붕의 천창은 마루 양쪽 경사면에 난 띠 둘이다. 리브를 덮도록 판 위로 띄운다.
        for (const sign of [-1, 1]) {
          const t = 0.35;
          const [nx, ny] = normal(sign);
          const lift = 0.03;
          b.material('glass').box(panel * 0.22, PURLIN * 1.2, depth * 0.72, {
            at: [sign * hw * t + nx * lift, eave + rise * (1 - t) + ny * lift, 0],
            rotation: {z: sign * -slope},
          });
          b.material('metal').box(
            panel * 0.22 + 0.12,
            PURLIN * 0.5,
            depth * 0.72 + 0.12,
            {
              at: [sign * hw * t + nx * 0.01, eave + rise * (1 - t) + ny * 0.01, 0],
              rotation: {z: sign * -slope},
            }
          );
          shafts.push({
            center: [sign * hw * t, eave + rise * (1 - t), 0],
            width: width * 0.12,
            length: SHAFT_LENGTH,
          });
        }
      }
    } else {
      // 톱니 지붕 — 베이마다 낮은 쪽에서 높은 쪽으로 오르고, 북측 수직면이 유리다.
      const toothRise = roofTop - eave;
      const toothSlope = Math.atan2(toothRise, bayStep);
      const toothPanel = Math.hypot(toothRise, bayStep);
      for (let i = 0; i < bays; i += 1) {
        const z0 = -hd + bayStep * i;
        b.material('metal').box(width, PURLIN, toothPanel, {
          at: [0, eave + toothRise / 2, z0 + bayStep / 2],
          rotation: {x: toothSlope},
        });
        // 톱날 꼭대기의 덮개 — 유리면 위 처마.
        b.material('steel').box(width + 0.04, 0.06, 0.3, {
          at: [0, roofTop + PURLIN / 2, z0 + 0.1],
        });
        if (skylights) {
          // 수직 유리면. 톱니 지붕이 북측광을 들이는 방식 그대로다.
          b.material('glass').box(width * 0.9, toothRise, PURLIN, {
            at: [0, eave + toothRise / 2, z0],
          });
          shafts.push({
            center: [0, eave + toothRise / 2, z0],
            width: width * 0.9,
            length: SHAFT_LENGTH,
          });
        }
      }
    }

    // --- 등기구 -----------------------------------------------------------
    // 하이베이 등을 두 줄로 건다. 실광원이 아니라 emissive 상자다 — 포인트 라이트
    // 수십 개는 VR 이 감당하지 못하고, 실제 밝기는 반구광 보정이 낸다. 켜진 확산판 위에 밝은 갓을 얹어 천장에
    // 붙은 기구로 읽히게 한다.
    if (lights > 0) {
      const rows = lights >= 6 ? 2 : 1;
      const perRow = Math.ceil(lights / rows);
      const lampY = eave - 0.6;
      for (let r = 0; r < rows; r += 1) {
        const x = rows === 1 ? 0 : (r === 0 ? -1 : 1) * width * 0.25;
        for (let i = 0; i < perRow && r * perRow + i < lights; i += 1) {
          const z = -hd + (depth / (perRow + 1)) * (i + 1);
          b.material('lamp').box(LAMP_W, LAMP_H * 0.5, LAMP_L, {
            at: [x, lampY - LAMP_H * 0.25, z] as Vec3,
          });
          b.material('housing').box(LAMP_W + 0.04, LAMP_H * 0.5, LAMP_L + 0.04, {
            at: [x, lampY + LAMP_H * 0.25, z] as Vec3,
          });
        }
      }
    }

    return b
      .environment({
        interior: {
          ambient: lights * AMBIENT_PER_LIGHT,
          shafts: skylights && shaftsOn && shafts.length > 0 ? shafts : undefined,
        },
      })
      .finish();
  },
};

export default factoryHall;
