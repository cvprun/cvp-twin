import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 방호 볼라드(열).
 *
 * 설비·기둥·출입구를 차량 충돌에서 지키는 짧은 기둥이다. 하나만 서는 일은
 * 드물고 줄지어 서므로 개수와 간격을 파라미터로 둔다 — 그 간격이 곧 "지게차가
 * 여기로 못 들어온다"는 뜻이라 배치에서 실제로 읽히는 값이다.
 */
const bollard: ParametricBuilder = {
  id: 'bollard',
  nameKey: 'bollard',
  category: 'infrastructure',
  tags: ['bollard', 'protection', 'safety', 'impact', 'traffic'],
  params: {
    count: {kind: 'integer', labelKey: 'count', default: 3, min: 1, max: 12},
    postSpacing: {
      kind: 'number',
      labelKey: 'postSpacing',
      default: 1.2,
      min: 0.5,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.9,
      min: 0.4,
      max: 1.6,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const count = Math.min(12, int(params.count, 3));
    const spacing = num(params.postSpacing, 1.2);
    const height = num(params.height, 0.9);

    const r = Math.max(0.055, height * 0.09);
    const baseR = r * 1.5;
    const total = (count - 1) * spacing;

    const mesh = new MeshBuilder();

    for (let i = 0; i < count; i++) {
      const x = -total / 2 + i * spacing;

      // 베이스 플랜지 — 볼라드는 바닥에 박거나 볼트로 고정한다.
      mesh.material('metal');
      mesh.cylinder(baseR, baseR * 1.1, 0.04, {
        at: [x, 0.02, 0],
        segments: 14,
      });
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        mesh.cylinder(0.012, 0.012, 0.025, {
          at: [x + Math.cos(a) * baseR * 0.72, 0.05, Math.sin(a) * baseR * 0.72],
          segments: 6,
        });
      }

      // 기둥 — 위가 둥근 것이 실물이지만, 여기서는 약간 좁혀 원뿔대로 흉내낸다.
      mesh.material('warning');
      mesh.cylinder(r * 0.92, r, height - 0.04, {
        at: [x, 0.04 + (height - 0.04) / 2, 0],
        segments: 14,
        caps: false,
      });
      mesh.cylinder(r * 0.5, r * 0.92, r * 0.6, {
        at: [x, height + r * 0.28, 0],
        segments: 14,
      });

      // 반사 띠 두 줄 — 야간 시인성. 이것이 없으면 평범한 노란 말뚝이다.
      mesh.material('metal');
      for (const t of [0.62, 0.78]) {
        mesh.cylinder(r * 1.02, r * 1.02, height * 0.06, {
          at: [x, height * t, 0],
          segments: 14,
          caps: false,
        });
      }
    }

    return mesh.finish();
  },
};

export default bollard;
