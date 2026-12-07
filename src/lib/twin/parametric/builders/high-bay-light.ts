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
const LAMP_L = 1.3;
/** 갓 단면 — 아래가 넓고 위 모서리를 깎은 압출 알루미늄. 상자 하나보다 등기구로 읽히고 정점은 거의 같다. */
const BODY: readonly (readonly [number, number])[] = [
  [-LAMP_W / 2, -0.045],
  [LAMP_W / 2, -0.045],
  [LAMP_W / 2, 0],
  [0.1, 0.035],
  [-0.1, 0.035],
  [-LAMP_W / 2, 0],
];
const LENS_H = 0.025;
/** 천장에서 갓 윗면까지 늘어뜨린 와이어 길이(m). */
const DROP = 0.5;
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
      // 갓 — 압출 몸체와 그 아래 켜진 확산판. 확산판 아랫면이 이전의 등 상자 아랫면과 같은 높이다.
      b.material('housing').extrude(BODY, LAMP_L, {at: [0, height, z]});
      b.material('lamp').box(LAMP_W - 0.03, LENS_H, LAMP_L - 0.04, {
        at: [0, height - 0.045 - LENS_H / 2, z],
      });
      // 방열핀 두 줄과 가운데 안정기 함. 위에서 내려다볼 때 납작한 판이 아니라 기구로 읽히게 한다.
      b.material('metal');
      for (const x of [-0.075, 0.075]) {
        b.box(0.008, 0.03, LAMP_L - 0.2, {at: [x, height + 0.03, z]});
      }
      b.material('steel').box(0.1, 0.05, 0.34, {at: [0, height + 0.055, z]});
      // 매달린 와이어 둘. 등이 허공에 뜬 상자로 보이지 않으려면 매달린 것이 보여야 한다.
      b.material('metal');
      for (const dz of [-LAMP_L * 0.38, LAMP_L * 0.38]) {
        b.cylinder(0.004, 0.004, DROP - 0.03, {
          at: [0, height + 0.03 + (DROP - 0.03) / 2, z + dz],
          segments: 4,
          caps: false,
        });
      }
    }

    return b.environment({interior: {ambient: count * AMBIENT_PER_LIGHT}}).finish();
  },
};

export default highBayLight;
