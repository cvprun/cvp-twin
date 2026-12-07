import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 냉각탑(각형 대향류).
 *
 * 지붕이나 옥외 기계 구역을 채우는 설비다. 셀 단위로 늘어나는 것이 실물이라
 * 셀 수를 파라미터로 연다 — 용량이 커지면 탑이 커지는 것이 아니라 같은 셀이
 * 옆에 하나 더 붙는다.
 *
 * 팬은 돌지 않는다. 뷰어가 `spin` 채널을 소비하지 않아 연속 회전을 표현할 수
 * 없고, 임의로 다른 채널에 얹으면 화면이 데이터와 다른 말을 하게 된다.
 */
const coolingTower: ParametricBuilder = {
  id: 'cooling-tower',
  nameKey: 'coolingTower',
  category: 'machine',
  tags: ['cooling', 'tower', 'hvac', 'utility', 'outdoor'],
  params: {
    cells: {kind: 'integer', labelKey: 'cells', default: 2, min: 1, max: 6},
    size: {
      kind: 'number',
      labelKey: 'size',
      default: 2.4,
      min: 1.2,
      max: 4.5,
      step: 0.1,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const cells = Math.min(6, int(params.cells, 2));
    const size = num(params.size, 2.4);

    const basinH = size * 0.22;
    const bodyH = size * 0.75;
    const fanH = size * 0.3;
    const totalZ = cells * size;
    const hz = totalZ / 2;
    const hx = size / 2;

    const mesh = new MeshBuilder();

    // 수조(베이슨) — 셀 전체를 잇는 하나의 물통이다.
    mesh.material('frame');
    mesh.box(size * 1.06, basinH, totalZ + size * 0.06, {
      at: [0, basinH / 2, 0],
    });
    mesh.material('metal');
    for (let i = 0; i <= cells; i++) {
      const z = -hz + i * size;
      mesh.box(size * 1.1, 0.06, 0.08, {at: [0, basinH * 0.94, z]});
    }

    for (let cell = 0; cell < cells; cell++) {
      const cz = -hz + size * (cell + 0.5);

      // 몸통 — 루버가 붙는 부분. 셀마다 따로 세워야 셀 경계가 드러난다.
      mesh.material('accent');
      mesh.box(size * 0.94, bodyH, size * 0.94, {
        at: [0, basinH + bodyH / 2, cz],
      });

      // 공기 흡입 루버 — 비스듬한 날 여러 장. 냉각탑을 알아보는 첫 단서다.
      mesh.material('metal');
      const blades = Math.max(4, Math.round(bodyH / 0.28));
      for (let i = 0; i < blades; i++) {
        const y = basinH + 0.1 + (i * (bodyH - 0.2)) / (blades - 1);
        for (const sx of [1, -1]) {
          mesh.box(0.05, size * 0.13, size * 0.88, {
            at: [sx * size * 0.47, y, cz],
            rotation: {z: 0.5},
          });
        }
      }

      // 팬 스택 — 상부 원통 링과 그 안의 날개(정지 상태).
      mesh.material('frame');
      mesh.cylinder(size * 0.42, size * 0.46, fanH, {
        at: [0, basinH + bodyH + fanH / 2, cz],
        segments: 20,
        caps: false,
      });
      mesh.material('metal');
      mesh.cylinder(size * 0.09, size * 0.09, fanH * 0.5, {
        at: [0, basinH + bodyH + fanH * 0.45, cz],
        segments: 12,
      });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        mesh.box(size * 0.34, 0.03, size * 0.12, {
          at: [
            Math.cos(a) * size * 0.2,
            basinH + bodyH + fanH * 0.55,
            cz + Math.sin(a) * size * 0.2,
          ],
          rotation: {y: -a, z: 0.25},
        });
      }
      // 팬 가드 격자.
      mesh.material('metal');
      for (let i = 0; i < 3; i++) {
        const t = -0.6 + i * 0.6;
        mesh.box(size * 0.86, 0.03, 0.03, {
          at: [0, basinH + bodyH + fanH - 0.02, cz + t * size * 0.4],
        });
      }
    }

    // 급수·환수 배관 — 한쪽 옆면을 따라 지나간다.
    mesh.material('metal');
    for (const y of [basinH + bodyH * 0.2, basinH + bodyH * 0.75]) {
      mesh.cylinder(size * 0.07, size * 0.07, totalZ * 0.96, {
        at: [-hx - size * 0.12, y, 0],
        rotation: {x: Math.PI / 2},
        segments: 12,
      });
    }
    for (let cell = 0; cell < cells; cell++) {
      const cz = -hz + size * (cell + 0.5);
      mesh.cylinder(size * 0.045, size * 0.045, size * 0.2, {
        at: [-hx - size * 0.04, basinH + bodyH * 0.75, cz],
        rotation: {z: Math.PI / 2},
        segments: 8,
      });
    }

    return mesh.finish();
  },
};

export default coolingTower;
