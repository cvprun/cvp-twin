import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 방호 볼라드(열) — 둥근 머리의 노란 강관, 반사띠 두 줄, 앵커 볼트로 박은 바닥 플랜지.
 *
 * 설비·기둥·출입구를 차량 충돌에서 지키는 짧은 기둥이다. 하나만 서는 일은
 * 드물고 줄지어 서므로 개수와 간격을 파라미터로 둔다 — 그 간격이 곧 "지게차가
 * 여기로 못 들어온다"는 뜻이라 배치에서 실제로 읽히는 값이다. 씬에 수십 개 깔리므로
 * 몸통과 머리를 회전체 한 번으로 감고 둘레 분할은 18 로 둔다.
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
    const segments = 18;
    const flangeTop = 0.022;

    for (let i = 0; i < count; i++) {
      const x = -total / 2 + i * spacing;

      // 바닥 플랜지 — 모서리를 깎은 원판과 앵커 볼트 넷. 볼라드는 바닥에 박거나 볼트로 고정한다.
      mesh.lathe(
        [
          [baseR * 1.1, 0],
          [baseR * 1.1, flangeTop - 0.006],
          [baseR * 1.04, flangeTop],
          [r * 1.06, flangeTop],
        ],
        {at: [x, 0, 0], segments, material: 'steel'}
      );
      mesh.material('metal');
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        mesh.cylinder(0.013, 0.013, 0.016, {
          at: [
            x + Math.cos(a) * baseR * 0.78,
            flangeTop + 0.008,
            Math.sin(a) * baseR * 0.78,
          ],
          segments: 6,
        });
      }

      // 몸통과 둥근 머리를 한 번에 감는다. 머리는 반구보다 납작한 돔이라 비를 흘리는 실물의 모양을 닮는다.
      const shoulder = height - r * 0.1;
      const top = height + r * 0.58;
      mesh.lathe(
        [
          [r, flangeTop],
          [r, shoulder],
          [r * 0.93, shoulder + (top - shoulder) * 0.42],
          [r * 0.72, shoulder + (top - shoulder) * 0.78],
          [r * 0.38, top - (top - shoulder) * 0.04],
          [0, top],
        ],
        {at: [x, 0, 0], segments, crease: 50, material: 'warning'}
      );
      // 밑동 용접 비드 — 몸통이 플랜지에 붙은 자리를 한 줄 짚어 준다.
      mesh.cylinder(r * 1.05, r * 1.08, 0.012, {
        at: [x, flangeTop + 0.006, 0],
        segments,
        caps: false,
        material: 'steel',
      });

      // 반사 띠 두 줄 — 야간 시인성. 이것이 없으면 평범한 노란 말뚝이다. 몸통에서 1 mm 띄워 겹침을 막는다.
      for (const t of [0.66, 0.8]) {
        mesh.cylinder(r + 0.002, r + 0.002, height * 0.065, {
          at: [x, height * t, 0],
          segments,
          caps: false,
          material: 'chrome',
        });
      }
    }

    return mesh.finish();
  },
};

export default bollard;
