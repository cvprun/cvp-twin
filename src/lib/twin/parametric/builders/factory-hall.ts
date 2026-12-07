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
 *
 * 로드맵: `app.cvp.run/docs/plans/twin-environment-catalog-roadmap.md`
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

    // --- 기둥 -------------------------------------------------------------
    // 양쪽 벽선을 따라 베이마다 한 쌍. 안쪽 기둥은 두지 않는다 — 실제 공장동도
    // 스팬을 트러스로 넘기고, 바닥에 기둥이 서면 설비를 놓을 자리가 사라진다.
    b.material('metal');
    for (let i = 0; i <= bays; i += 1) {
      const z = -hd + bayStep * i;
      for (const x of [-hw + COLUMN / 2, hw - COLUMN / 2]) {
        b.box(COLUMN, eave, COLUMN, {at: [x, eave / 2, z]});
      }
    }

    // --- 트러스 -----------------------------------------------------------
    // 베이마다 상현재·하현재와 사재 넷. 지붕이 허공에 뜬 판이 아니라 얹힌 것으로
    // 읽히려면 아래를 받치는 것이 보여야 한다.
    b.material('frame');
    for (let i = 0; i <= bays; i += 1) {
      const z = -hd + bayStep * i;
      // 하현재 — 처마 높이의 수평보.
      b.box(width, PURLIN, PURLIN, {at: [0, eave, z]});
      if (roof === 'flat') {
        continue;
      }
      // 상현재 둘 — 처마에서 마루까지 기울어 오른다.
      const rise = ridge - eave;
      const run = hw;
      const slope = Math.atan2(rise, run);
      const rafter = Math.hypot(rise, run);
      for (const sign of [-1, 1]) {
        b.box(rafter, PURLIN, PURLIN, {
          at: [(sign * hw) / 2, eave + rise / 2, z],
          rotation: {z: sign * -slope},
        });
      }
      // 사재 — 상현과 하현 사이를 나눈다.
      for (const t of [-0.6, -0.25, 0.25, 0.6]) {
        const x = t * hw;
        const top = eave + rise * (1 - Math.abs(t));
        b.box(PURLIN * 0.6, top - eave, PURLIN * 0.6, {
          at: [x, (eave + top) / 2, z],
        });
      }
    }

    // --- 벽 ---------------------------------------------------------------
    b.material('frame');
    if (!open.left) {
      b.box(WALL_T, eave, depth, {at: [-hw, eave / 2, 0]});
    }
    if (!open.right) {
      b.box(WALL_T, eave, depth, {at: [hw, eave / 2, 0]});
    }
    if (!open.front) {
      b.box(width, eave, WALL_T, {at: [0, eave / 2, hd]});
    }
    if (!open.back) {
      b.box(width, eave, WALL_T, {at: [0, eave / 2, -hd]});
    }

    // --- 지붕 -------------------------------------------------------------
    const shafts: LightShaft[] = [];
    b.material('metal');
    if (roof === 'flat') {
      b.box(width, PURLIN, depth, {at: [0, eave + PURLIN / 2, 0]});
      if (skylights) {
        // 평지붕의 천창은 마루선을 따라 난 띠다.
        b.material('glass').box(width * 0.16, PURLIN * 1.2, depth * 0.8, {
          at: [0, eave + PURLIN, 0],
        });
        shafts.push({
          center: [0, eave, 0],
          width: width * 0.16,
          length: SHAFT_LENGTH,
        });
      }
    } else if (roof === 'gable') {
      const rise = ridge - eave;
      const slope = Math.atan2(rise, hw);
      const panel = Math.hypot(rise, hw);
      for (const sign of [-1, 1]) {
        b.box(panel, PURLIN, depth, {
          at: [(sign * hw) / 2, eave + rise / 2, 0],
          rotation: {z: sign * -slope},
        });
      }
      if (skylights) {
        // 박공 지붕의 천창은 마루 양쪽 경사면에 난 띠 둘이다.
        b.material('glass');
        for (const sign of [-1, 1]) {
          const t = 0.35;
          b.box(panel * 0.22, PURLIN * 1.2, depth * 0.72, {
            at: [sign * hw * t, eave + rise * (1 - t), 0],
            rotation: {z: sign * -slope},
          });
          shafts.push({
            center: [sign * hw * t, eave + rise * (1 - t), 0],
            width: width * 0.12,
            length: SHAFT_LENGTH,
          });
        }
      }
    } else {
      // 톱니 지붕 — 베이마다 낮은 쪽에서 높은 쪽으로 오르고, 북측 수직면이 유리다.
      const rise = roofTop - eave;
      const toothSlope = Math.atan2(rise, bayStep);
      const toothPanel = Math.hypot(rise, bayStep);
      for (let i = 0; i < bays; i += 1) {
        const z0 = -hd + bayStep * i;
        b.material('metal').box(width, PURLIN, toothPanel, {
          at: [0, eave + rise / 2, z0 + bayStep / 2],
          rotation: {x: toothSlope},
        });
        if (skylights) {
          // 수직 유리면. 톱니 지붕이 북측광을 들이는 방식 그대로다.
          b.material('glass').box(width * 0.9, rise, PURLIN, {
            at: [0, eave + rise / 2, z0],
          });
          shafts.push({
            center: [0, eave + rise / 2, z0],
            width: width * 0.9,
            length: SHAFT_LENGTH,
          });
        }
      }
    }

    // --- 등기구 -----------------------------------------------------------
    // 하이베이 등을 두 줄로 건다. 실광원이 아니라 emissive 상자다 — 포인트 라이트
    // 수십 개는 VR 이 감당하지 못하고, 실제 밝기는 반구광 보정이 낸다.
    if (lights > 0) {
      b.material('lamp');
      const rows = lights >= 6 ? 2 : 1;
      const perRow = Math.ceil(lights / rows);
      const lampY = eave - 0.6;
      for (let r = 0; r < rows; r += 1) {
        const x = rows === 1 ? 0 : (r === 0 ? -1 : 1) * width * 0.25;
        for (let i = 0; i < perRow && r * perRow + i < lights; i += 1) {
          const z = -hd + (depth / (perRow + 1)) * (i + 1);
          b.box(LAMP_W, LAMP_H, LAMP_L, {at: [x, lampY, z] as Vec3});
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
