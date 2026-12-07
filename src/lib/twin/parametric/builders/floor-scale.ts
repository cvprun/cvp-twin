import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 플로어 스케일(대형 바닥 저울).
 *
 * 팔레트를 얹어 무게를 재는 낮은 플랫폼이다. weighbridge 의 축소판처럼 보이지만
 * 다루는 것이 차가 아니라 팔레트라, 램프가 한쪽에만 있고 표시기가 손이 닿는
 * 높이에 온다 — 그 차이가 두 에셋을 갈라놓는다.
 */
const floorScale: ParametricBuilder = {
  id: 'floor-scale',
  nameKey: 'floorScale',
  category: 'prop',
  tags: ['scale', 'weighing', 'pallet', 'platform', 'logistics'],
  params: {
    size: {
      kind: 'number',
      labelKey: 'size',
      default: 1.5,
      min: 0.8,
      max: 2.5,
      step: 0.1,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const size = num(params.size, 1.5);

    const deckT = 0.08;
    const deckY = 0.09;
    const half = size / 2;
    const rampLen = size * 0.45;

    const mesh = new MeshBuilder();

    // 플랫폼과 체커 무늬.
    mesh.material('metal');
    mesh.box(size, deckT, size, {at: [0, deckY - deckT / 2, 0]});
    mesh.material('frame');
    const bands = Math.max(3, Math.round(size / 0.35));
    for (let i = 0; i < bands; i++) {
      const x = -half + (size * (i + 0.5)) / bands;
      mesh.box(0.05, 0.01, size * 0.94, {at: [x, deckY + 0.005, 0]});
    }

    // 로드셀 네 개 — 모서리. 저울이라는 구조적 단서다.
    mesh.material('accent');
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.cylinder(0.05, 0.06, deckY - deckT, {
          at: [sx * (half - 0.14), (deckY - deckT) / 2, sz * (half - 0.14)],
          segments: 10,
        });
      }
    }

    // 진입 램프 — 한쪽(+X)에만. 핸드 파레트 트럭이 들어오는 방향이다.
    // 압출 단면은 로컬 원점에서 +x 로 자라므로, Y 반바퀴를 돌려 두꺼운 끝
    // (x = rampLen)이 데크 모서리에 오도록 원점을 바깥에 둔다.
    mesh.material('frame');
    mesh.extrude(
      [
        [0, 0],
        [rampLen, 0],
        [rampLen, deckY],
        [0, deckY * 0.08],
      ],
      size * 0.92,
      {
        at: [half + rampLen, 0, 0],
        rotation: {y: Math.PI},
      }
    );

    // 표시기 — 기둥에 얹혀 손이 닿는 높이에 온다.
    mesh.material('metal');
    mesh.cylinder(0.035, 0.04, 1.1, {
      at: [-half - 0.12, 0.55, half * 0.55],
      segments: 10,
    });
    mesh.material('accent');
    mesh.box(0.26, 0.2, 0.12, {
      at: [-half - 0.12, 1.2, half * 0.55],
      rotation: {y: 0.4, x: -0.25},
    });
    mesh.material('glass');
    mesh.box(0.2, 0.1, 0.02, {
      at: [-half - 0.09, 1.22, half * 0.55 + 0.05],
      rotation: {y: 0.4, x: -0.25},
    });
    // 연결 케이블.
    mesh.material('rubber');
    mesh.cylinder(0.012, 0.012, 0.5, {
      at: [-half - 0.09, 0.25, half * 0.55],
      rotation: {z: -0.3},
      segments: 6,
    });

    return mesh.finish();
  },
};

export default floorScale;
