import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 자동창고 스태커 크레인(S/R 머신).
 *
 * 랙 통로에 놓는 물건이라 **레일이 곧 이 에셋의 좌표계**다 — 통로 방향이 +X 이고,
 * 마스트가 그 위를 달리며 캐리지가 오르내린다. pallet-rack 두 줄 사이에 놓는
 * 것이 기본 배치이므로 폭은 통로에 맞춰 얇게 잡는다.
 *
 * 주행을 `travel` 이 아니라 `lift`(0..1 행정)로 선언한 것은 천장 크레인과 같은
 * 이유다: `travel` 은 노드 전체를 옮겨 레일까지 끌고 간다.
 */
const asrsCrane: ParametricBuilder = {
  id: 'asrs-crane',
  nameKey: 'asrsCrane',
  category: 'vehicle',
  tags: ['asrs', 'stacker', 'crane', 'warehouse', 'automation'],
  anim: [
    {name: 'aisle', kind: 'lift'},
    {name: 'carriage', kind: 'lift'},
  ],
  params: {
    railLength: {
      kind: 'number',
      labelKey: 'railLength',
      default: 20,
      min: 6,
      max: 80,
      step: 1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 8,
      min: 3,
      max: 20,
      step: 0.5,
      unit: 'm',
    },
    aisle: {
      kind: 'number',
      labelKey: 'aisle',
      default: 0.4,
      min: 0,
      max: 1,
      step: 0.01,
    },
    carriage: {
      kind: 'number',
      labelKey: 'carriage',
      default: 0.35,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const railLength = num(params.railLength, 20);
    const height = num(params.height, 8);
    const aisle = Math.min(1, Math.max(0, num(params.aisle, 0.4)));
    const carriage = Math.min(1, Math.max(0, num(params.carriage, 0.35)));

    const hx = railLength / 2;
    const aisleW = 1.3;
    const baseH = 0.5;
    const mastW = 0.34;
    const mastGap = 0.55;
    const carriageH = 0.5;

    const mastX = -hx + 1.2 + aisle * (railLength - 2.4);
    const carriageY = baseH + 0.3 + carriage * (height - baseH - 0.3 - carriageH - 0.5);

    const mesh = new MeshBuilder();

    // 하부 레일과 상부 가이드 레일 — 스태커는 위아래 두 레일에 물려 달린다.
    mesh.material('metal');
    mesh.box(railLength, 0.12, 0.16, {at: [0, 0.06, 0]});
    mesh.box(railLength, 0.1, 0.14, {at: [0, height + 0.05, 0]});
    // 상부 레일을 받치는 브래킷 — 랙 상단에 붙는다.
    mesh.material('frame');
    const brackets = Math.max(2, Math.round(railLength / 6) + 1);
    for (let i = 0; i < brackets; i++) {
      // 레일 끝에서 브래킷 두께의 절반만큼 물러난다 — 레일 길이가 곧 이 설비의
      // 발자국이라, 끝단 파트가 삐져나오면 통로 길이 계산이 그만큼 틀린다.
      const x = -hx + 0.06 + (i * (railLength - 0.12)) / (brackets - 1);
      for (const z of [aisleW / 2 + 0.12, -(aisleW / 2 + 0.12)]) {
        mesh.box(0.12, 0.12, aisleW * 0.5, {at: [x, height + 0.05, z * 0.6]});
      }
    }

    // 주행 대차 — 하부 레일 위. 여기부터가 aisle 행정을 따라 달린다.
    mesh.material('accent');
    mesh.box(2.2, baseH, aisleW * 0.62, {at: [mastX, 0.12 + baseH / 2, 0]});
    mesh.material('metal');
    for (const dx of [-0.8, 0.8]) {
      mesh.cylinder(0.13, 0.13, 0.12, {
        at: [mastX + dx, 0.13, 0],
        rotation: {x: Math.PI / 2},
        segments: 10,
      });
    }
    // 구동 모터. 대차 발자국 안에 들어가야 통로 끝까지 갔을 때 레일 밖으로
    // 튀어나오지 않는다.
    mesh.box(0.4, 0.34, 0.3, {at: [mastX - 0.9, 0.12 + baseH * 0.6, 0]});

    // 마스트 두 줄 + 사다리 가로대. 단일 기둥으로 두면 이 높이에서 휘어 보인다.
    mesh.material('frame');
    for (const dz of [mastGap / 2, -mastGap / 2]) {
      mesh.box(mastW, height - baseH - 0.12, mastW * 0.8, {
        at: [mastX, 0.12 + baseH + (height - baseH - 0.12) / 2, dz],
      });
    }
    mesh.material('metal');
    const rungs = Math.max(3, Math.round(height / 1.2));
    for (let i = 0; i < rungs; i++) {
      const y = 0.12 + baseH + 0.3 + (i * (height - baseH - 0.9)) / (rungs - 1);
      mesh.box(0.1, 0.06, mastGap, {at: [mastX, y, 0]});
    }
    // 상부 가이드 롤러.
    mesh.box(0.5, 0.2, mastGap + 0.2, {at: [mastX, height - 0.1, 0]});

    // 캐리지 — 마스트를 오르내리며 포크를 문다.
    mesh.material('accent');
    mesh.box(1.1, carriageH, mastGap + 0.5, {
      at: [mastX, carriageY + carriageH / 2, 0],
    });
    // 텔레스코픽 포크 — 랙 쪽(±Z)으로 뻗는 부분이 이 기계의 일이다.
    mesh.material('metal');
    for (const dz of [1, -1]) {
      for (const dx of [-0.32, 0.32]) {
        mesh.box(0.16, 0.07, aisleW * 0.42, {
          at: [
            mastX + dx,
            carriageY + carriageH * 0.85,
            dz * (mastGap / 2 + aisleW * 0.24),
          ],
        });
      }
    }
    // 적재물 자리 표시.
    mesh.material('warning');
    mesh.box(1, 0.03, mastGap + 0.4, {
      at: [mastX, carriageY + carriageH + 0.015, 0],
    });

    // 통로 바닥 표시 — 사람이 들어가면 안 되는 구간이다.
    mesh.material('warning');
    for (const z of [aisleW / 2, -aisleW / 2]) {
      mesh.box(railLength, 0.006, 0.08, {at: [0, 0.003, z]});
    }

    return mesh.finish();
  },
};

export default asrsCrane;
