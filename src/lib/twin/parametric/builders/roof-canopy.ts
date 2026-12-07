import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 지붕·캐노피 — 이미 세워 둔 벽·기둥 위에 얹는 덮개.
 *
 * `factory-hall` 이 한 동을 통째로 세운다면 이쪽은 조각이다. 하역장 캐노피, 야외
 * 작업대 위 차양, 손으로 세운 벽 위에 지붕만 필요한 경우가 있고, 그때 공장동
 * 한 동을 놓아 벽을 다 지우게 하는 것은 길이 아니다.
 *
 * 실내 보정(`interior.ambient`)을 조금 낸다 — 덮개 아래는 태양이 가려 어두워지므로,
 * 지붕을 놓았는데 그 밑이 검어지면 놓지 않느니만 못하다.
 */
export const ROOF_CANOPY_ID = 'roof-canopy';

const DECK = 0.12;
const BEAM = 0.16;
const COLUMN = 0.18;
/** 덮개 하나가 반구광에 얹는 세기. 공장동 등기구보다 작다 — 옆이 트여 있다. */
const CANOPY_AMBIENT = 0.12;

const roofCanopy: ParametricBuilder = {
  id: ROOF_CANOPY_ID,
  nameKey: 'roofCanopy',
  category: 'infrastructure',
  tags: ['roof', 'canopy', 'shelter', 'dock', 'building'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 8,
      min: 2,
      max: 40,
      step: 0.5,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 6,
      min: 2,
      max: 40,
      step: 0.5,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 4.5,
      min: 2.2,
      max: 14,
      step: 0.1,
      unit: 'm',
    },
    pitch: {
      kind: 'number',
      labelKey: 'pitch',
      default: 8,
      min: 0,
      max: 30,
      step: 1,
      unit: 'deg',
    },
    columns: {kind: 'boolean', labelKey: 'columns', default: true},
  },

  build(params: ParamValues) {
    const width = num(params.width, 8);
    const depth = num(params.depth, 6);
    const height = num(params.height, 4.5);
    const pitch = (num(params.pitch, 8) * Math.PI) / 180;
    const columns = bool(params.columns, true);

    const b = new MeshBuilder();
    const hw = width / 2;
    const hd = depth / 2;

    if (columns) {
      b.material('metal');
      for (const x of [-hw + COLUMN, hw - COLUMN]) {
        for (const z of [-hd + COLUMN, hd - COLUMN]) {
          b.box(COLUMN, height, COLUMN, {at: [x, height / 2, z]});
        }
      }
    }

    // 처마보 둘. 지붕판만 떠 있으면 무엇에 얹혔는지 읽히지 않는다.
    b.material('frame');
    for (const x of [-hw + COLUMN, hw - COLUMN]) {
      b.box(BEAM, BEAM, depth, {at: [x, height, 0]});
    }

    // 지붕판. 물매를 주면 한쪽이 내려앉으므로, 낮아진 쪽이 처마보 아래로 파고들지
    // 않게 판 중심을 물매만큼 올린다.
    const lift = (Math.sin(pitch) * depth) / 2;
    b.material('metal').box(width, DECK, depth / Math.cos(pitch), {
      at: [0, height + BEAM / 2 + DECK / 2 + lift / 2, 0],
      rotation: {x: pitch},
    });

    return b.environment({interior: {ambient: CANOPY_AMBIENT}}).finish();
  },
};

export default roofCanopy;
