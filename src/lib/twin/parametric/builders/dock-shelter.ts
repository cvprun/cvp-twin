import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 도크 셸터.
 *
 * 트럭이 접안했을 때 적재함과 건물 사이를 막아 주는 커튼 프레임이다.
 * dock-leveler · box-truck 과 세 점 세트를 이룬다 — 셋을 같은 축 규약(+X 가
 * 트럭 쪽)으로 두어 나란히 배치하면 접안 단면이 그대로 맞아떨어진다.
 *
 * 범퍼가 바닥에서 정확히 트럭 프레임 높이에 오는 것이 이 에셋의 요점이다.
 * 그 높이가 안 맞으면 접안 검토에서 트럭이 문틀을 들이받는다.
 */
const dockShelter: ParametricBuilder = {
  id: 'dock-shelter',
  nameKey: 'dockShelter',
  category: 'infrastructure',
  tags: ['dock', 'shelter', 'loading', 'bumper', 'warehouse'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 3.2,
      min: 2.4,
      max: 5,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 3.6,
      min: 2.6,
      max: 5,
      step: 0.1,
      unit: 'm',
    },
    elevation: {
      kind: 'number',
      labelKey: 'elevation',
      default: 1.2,
      min: 0.8,
      max: 1.6,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const width = num(params.width, 3.2);
    const height = num(params.height, 3.6);
    // 도크 레벨(플랫폼 바닥 높이). 범퍼가 이 높이에 붙는다.
    const dockY = num(params.elevation, 1.2);

    const hz = width / 2;
    const frameT = 0.22;
    const curtainD = 0.5;

    const mesh = new MeshBuilder();

    // 개구부 프레임 — 벽면(x = 0)에 붙는 문틀.
    mesh.material('frame');
    for (const sz of [1, -1]) {
      mesh.box(frameT, height, 0.2, {
        at: [frameT / 2, height / 2, sz * (hz + 0.1)],
      });
    }
    mesh.box(frameT, 0.24, width + 0.4, {
      at: [frameT / 2, height - 0.12, 0],
    });

    // 사이드 커튼 — 안쪽으로 좁아지는 천. 트럭 폭에 맞춰 눌리는 부분이다.
    mesh.material('rubber');
    for (const sz of [1, -1]) {
      mesh.extrude(
        [
          [0, -height / 2],
          [curtainD, -height / 2],
          [curtainD, height / 2],
          [0, height / 2],
        ],
        0.16,
        {
          at: [frameT + curtainD / 2, height / 2, sz * (hz - 0.02)],
          rotation: {y: Math.PI / 2},
        }
      );
    }
    // 상부 커튼(헤드 커튼) — 비가 들이치지 않게 앞으로 늘어진다.
    mesh.box(curtainD, 0.5, width, {
      at: [frameT + curtainD / 2, height - 0.4, 0],
    });

    // 도크 범퍼 두 개 — 트럭이 실제로 닿는 부분이라 두껍고 낮다.
    mesh.material('rubber');
    for (const sz of [1, -1]) {
      mesh.box(0.24, 0.5, 0.32, {
        at: [0.12, dockY - 0.25, sz * (hz - 0.45)],
      });
      mesh.material('metal');
      mesh.box(0.05, 0.1, 0.36, {
        at: [0.005, dockY - 0.25, sz * (hz - 0.45)],
      });
      mesh.material('rubber');
    }

    // 도크 번호판 — 상부 프레임 가운데. 야드에서 어느 도크인지 부르는 이름이다.
    mesh.material('accent');
    mesh.box(0.06, 0.34, 0.6, {at: [frameT + 0.03, height - 0.45, 0]});
    mesh.material('warning');
    mesh.box(0.02, 0.22, 0.44, {at: [frameT + 0.07, height - 0.45, 0]});

    // 접안 유도선 — 바닥에 그은 두 줄. 운전자가 후진하며 보는 표시다.
    mesh.material('warning');
    for (const sz of [1, -1]) {
      mesh.box(3.5, 0.006, 0.1, {
        at: [1.9, 0.003, sz * (hz - 0.45)],
      });
    }

    return mesh.finish();
  },
};

export default dockShelter;
