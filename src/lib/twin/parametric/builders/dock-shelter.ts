import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 도크 셸터.
 *
 * 트럭이 접안했을 때 적재함과 건물 사이를 막아 주는 커튼 프레임이다. 벽에서 내민 짙은 틀에 노란 유도 줄을
 * 그은 사이드 · 헤드 커튼이 드리우고, 도크 높이에 적층 고무 범퍼, 옆 틀에 신호등이 붙는다.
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
    // 셸터가 벽에서 트럭 쪽으로 나오는 깊이와 옆 틀의 폭.
    const reach = 0.6;
    const sideW = 0.3;
    const headH = 0.5;
    const curtainT = 0.012;
    const front = reach + curtainT / 2 + 0.004;

    const mesh = new MeshBuilder();

    // 틀 — 벽면(x = 0)에서 내민 옆 틀 둘과 머리 틀. 검은 PVC 를 씌운 강철 틀이라 짙게 칠한다.
    mesh.material('steel');
    for (const sz of [1, -1]) {
      mesh.bevelBox(reach, height - headH, sideW, {
        at: [reach / 2, (height - headH) / 2, sz * (hz + sideW / 2)],
        bevel: 0.03,
      });
    }
    mesh.bevelBox(reach, headH, width + sideW * 2, {
      at: [reach / 2, height - headH / 2, 0],
      bevel: 0.03,
    });

    // 사이드 커튼 — 옆 틀 앞면에서 개구부 안쪽으로 겹쳐 드리운 두꺼운 천. 트럭 폭에 맞춰 눌리는 부분이다.
    // 노란 유도 줄이 운전자가 후진하며 맞추는 기준선이다.
    const overlap = Math.min(0.4, width * 0.12);
    const curtainBottom = Math.max(0.3, dockY - 0.25);
    const curtainTop = height - headH;
    const curtainH = curtainTop - curtainBottom;
    const sideSpan = overlap + sideW;
    for (const sz of [1, -1]) {
      const zc = sz * (hz - overlap + sideSpan / 2);
      mesh.material('rubber');
      mesh.box(curtainT, curtainH, sideSpan, {
        at: [front, curtainBottom + curtainH / 2, zc],
      });
      mesh.material('warning');
      mesh.box(0.004, curtainH - 0.1, 0.06, {
        at: [
          front + curtainT / 2 + 0.002,
          curtainBottom + curtainH / 2 + 0.05,
          sz * (hz - overlap * 0.45),
        ],
      });
    }
    // 헤드 커튼 — 비가 들이치지 않게 머리 틀 앞에서 늘어진다. 가운데 유도 줄 하나.
    const headDrop = Math.min(0.9, (height - dockY) * 0.35);
    mesh.material('rubber');
    mesh.box(curtainT, headDrop, width - 0.02, {
      at: [front, curtainTop - headDrop / 2 + 0.02, 0],
    });
    mesh.material('warning');
    mesh.box(0.004, headDrop - 0.06, 0.06, {
      at: [front + curtainT / 2 + 0.002, curtainTop - headDrop / 2 + 0.05, 0],
    });

    // 도크 면 — 옆 틀 사이, 도크 높이까지의 콘크리트 벽면과 그 윗모서리의 노란 모서리 강재. 범퍼가 무엇에
    // 붙는지 보이게 하는 면이다(건물 벽 앞면과 등을 맞댄다).
    mesh.material('concrete');
    mesh.box(0.03, dockY, width, {at: [0.015, dockY / 2, 0]});
    mesh.material('warning');
    mesh.box(0.05, 0.05, width, {at: [0.025, dockY - 0.025, 0]});

    // 도크 범퍼 두 개 — 트럭이 실제로 닿는 부분이라 두껍고 낮다. 고무판을 겹쳐 쌓은 적층 범퍼에 위 · 아래 강철
    // 앵글이 물린다.
    for (const sz of [1, -1]) {
      const z = sz * (hz - 0.45);
      const y = dockY - 0.25;
      mesh.material('rubber');
      mesh.box(0.12, 0.44, 0.26, {at: [0.09, y, z]});
      mesh.material('steel');
      for (const dy of [-0.235, 0.235]) {
        mesh.box(0.14, 0.03, 0.3, {at: [0.1, y + dy, z]});
      }
      mesh.material('metal');
      mesh.box(0.01, 0.1, 0.36, {at: [0.035, y, z]});
      for (const dy of [-0.235, 0.235]) {
        for (const dz of [-0.11, 0.11]) {
          mesh.cylinder(0.012, 0.012, 0.012, {
            at: [0.176, y + dy, z + dz],
            rotation: {z: Math.PI / 2},
            segments: 6,
          });
        }
      }
    }

    // 도크 번호판 — 머리 틀 가운데. 야드에서 어느 도크인지 부르는 이름이다.
    mesh.material('paint');
    mesh.box(0.02, 0.34, 0.6, {at: [reach + 0.012, height - headH / 2, 0]});
    mesh.material('accent');
    mesh.box(0.024, 0.06, 0.6, {at: [reach + 0.014, height - headH / 2 + 0.14, 0]});

    // 도크 신호등 — 옆 틀 앞면의 적 · 녹 등. 운전자가 후진해도 되는지 보는 표시다.
    const lightY = Math.min(curtainTop - 0.3, dockY + 1.3);
    const lightZ = hz + sideW / 2;
    mesh.material('housing');
    mesh.bevelBox(0.08, 0.36, 0.16, {at: [reach + 0.04, lightY, lightZ], bevel: 0.01});
    for (const [dy, material] of [
      [0.08, 'signal'],
      [-0.08, 'led'],
    ] as const) {
      mesh.cylinder(0.05, 0.05, 0.012, {
        at: [reach + 0.086, lightY + dy, lightZ],
        rotation: {z: Math.PI / 2},
        segments: 12,
        material,
      });
    }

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
