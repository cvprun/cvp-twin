import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 하이베이 등기구 — 천장에 달린 줄 조명.
 *
 * `factory-hall` 이 이미 등을 다는데 이것을 따로 두는 이유는, 손으로 세운 실내
 * (벽 패널 + 캐노피)나 공장동의 어두운 구석에 등을 **더** 달 자리가 있기 때문이다.
 * 여러 개를 놓고 옮겨야 하므로 `environment` 가 아니라 `infrastructure` 다.
 *
 * 실광원이 아니다 — emissive 로 켜져 보이고, 실제 밝기는 `interior.ambient` 로
 * 반구광에 얹는다. 포인트 라이트 수십 개는 VR 이 감당하지 못한다.
 */
export const HIGH_BAY_LIGHT_ID = 'high-bay-light';

const LAMP_W = 0.26;
const LAMP_H = 0.14;
const LAMP_L = 1.3;
const HANGER = 0.04;
/** 등 하나가 반구광에 얹는 세기. `factory-hall` 의 등기구와 같은 값이다. */
const AMBIENT_PER_LIGHT = 0.04;

const highBayLight: ParametricBuilder = {
  id: HIGH_BAY_LIGHT_ID,
  nameKey: 'highBayLight',
  category: 'infrastructure',
  tags: ['light', 'lamp', 'ceiling', 'highbay', 'indoor'],
  params: {
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 7,
      min: 2.5,
      max: 20,
      step: 0.1,
      unit: 'm',
    },
    count: {kind: 'integer', labelKey: 'count', default: 4, min: 1, max: 12},
    spacing: {
      kind: 'number',
      labelKey: 'spacing',
      default: 6,
      min: 2,
      max: 20,
      step: 0.5,
      unit: 'm',
    },
  },

  build(params: ParamValues) {
    const height = num(params.height, 7);
    const count = int(params.count, 4);
    const spacing = num(params.spacing, 6);

    const b = new MeshBuilder();
    // 줄의 중심이 원점이다 — 노드를 놓은 자리가 줄 한쪽 끝이면 배치가 어긋난다.
    const start = (-(count - 1) * spacing) / 2;

    for (let i = 0; i < count; i += 1) {
      const z = start + spacing * i;
      // 행어. 등이 허공에 뜬 상자로 보이지 않으려면 매달린 것이 보여야 한다.
      b.material('metal').box(HANGER, 0.5, HANGER, {at: [0, height + 0.25, z]});
      b.material('lamp').box(LAMP_W, LAMP_H, LAMP_L, {at: [0, height, z]});
    }

    return b.environment({interior: {ambient: count * AMBIENT_PER_LIGHT}}).finish();
  },
};

export default highBayLight;
