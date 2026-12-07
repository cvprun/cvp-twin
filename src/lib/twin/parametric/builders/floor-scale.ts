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
    const rim = 0.05;

    const mesh = new MeshBuilder();

    // 플랫폼 — 도장한 ㄷ형강 테두리 안에 줄무늬 강판 데크. 테두리와 데크가 갈려야 "저울판" 이 바닥 위 철판과
    // 다르게 읽힌다.
    mesh.box(size - rim * 2, deckT - 0.004, size - rim * 2, {
      at: [0, deckY - 0.004 - (deckT - 0.004) / 2, 0],
      material: 'metal',
    });
    mesh.material('accent');
    for (const sz of [1, -1]) {
      mesh.box(size, deckT, rim, {at: [0, deckY - deckT / 2, sz * (half - rim / 2)]});
    }
    for (const sx of [1, -1]) {
      mesh.box(rim, deckT, size - rim * 2, {
        at: [sx * (half - rim / 2), deckY - deckT / 2, 0],
      });
    }
    // 미끄럼 방지 띠 — 데크를 가로지르는 고무 띠.
    mesh.material('rubber');
    const bands = Math.max(3, Math.round(size / 0.35));
    for (let i = 0; i < bands; i++) {
      const x = -half + rim + ((size - rim * 2) * (i + 0.5)) / bands;
      mesh.box(0.05, 0.004, size - rim * 2 - 0.06, {at: [x, deckY - 0.002, 0]});
    }

    // 로드셀 네 개 — 모서리. 저울이라는 구조적 단서다. 데크 위 점검 덮개와 밑의 받침 발이 같은 자리에 온다.
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        const x = sx * (half - 0.14);
        const z = sz * (half - 0.14);
        mesh.box(0.16, 0.006, 0.16, {at: [x, deckY + 0.003, z], material: 'steel'});
        mesh.cylinder(0.045, 0.055, deckY - deckT, {
          at: [x, (deckY - deckT) / 2, z],
          segments: 8,
          material: 'rubber',
        });
      }
    }

    // 진입 램프 — 한쪽(+X)에만. 핸드 파레트 트럭이 들어오는 방향이다.
    // 압출 단면은 로컬 원점에서 +x 로 자라므로, Y 반바퀴를 돌려 두꺼운 끝
    // (x = rampLen)이 데크 모서리에 오도록 원점을 바깥에 둔다.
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
        material: 'metal',
      }
    );
    // 램프 옆 테두리 — 데크 테두리와 같은 색으로 이어 한 몸으로 읽히게 한다.
    for (const sz of [1, -1]) {
      mesh.extrude(
        [
          [0, 0],
          [rampLen, 0],
          [rampLen, deckY + 0.003],
          [0, deckY * 0.08 + 0.003],
        ],
        0.03,
        {
          // 램프 옆면과 같은 평면에 두면 z-fight 하므로 2 mm 밖으로 낸다.
          at: [half + rampLen, 0, sz * (size * 0.46 - 0.013)],
          rotation: {y: Math.PI},
          material: 'accent',
        }
      );
    }

    // 표시기 — 기둥에 얹혀 손이 닿는 높이에 온다. 머리는 작업자 쪽으로 숙여 돌린다.
    const poleX = -half - 0.12;
    const poleZ = half * 0.55;
    mesh.box(0.2, 0.012, 0.2, {at: [poleX, 0.006, poleZ], material: 'steel'});
    mesh.cylinder(0.025, 0.03, 1.08, {
      at: [poleX, 0.012 + 0.54, poleZ],
      segments: 10,
      material: 'chrome',
    });
    const tilt = {y: 0.4, x: -0.25};
    const local = (x: number, y: number, z: number): [number, number, number] => {
      // Ry · Rx — MeshBuilder 의 회전과 같은 순서로 머리 안의 점을 옮긴다.
      const [cx, sx] = [Math.cos(tilt.x), Math.sin(tilt.x)];
      const [cy, sy] = [Math.cos(tilt.y), Math.sin(tilt.y)];
      const ry = y * cx - z * sx;
      const rz = y * sx + z * cx;
      return [poleX + x * cy + rz * sy, 1.2 + ry, poleZ - x * sy + rz * cy];
    };
    mesh.box(0.08, 0.06, 0.06, {
      at: local(0, -0.12, -0.02),
      rotation: tilt,
      material: 'steel',
    });
    mesh.bevelBox(0.28, 0.2, 0.09, {
      at: local(0, 0, 0),
      rotation: tilt,
      bevel: 0.012,
      material: 'housing',
    });
    mesh.box(0.2, 0.07, 0.006, {
      at: local(0, 0.04, 0.046),
      rotation: tilt,
      material: 'screen',
    });
    mesh.box(0.11, 0.025, 0.004, {
      at: local(0.02, 0.045, 0.05),
      rotation: tilt,
      material: 'led',
    });
    mesh.box(0.2, 0.05, 0.006, {
      at: local(0, -0.05, 0.046),
      rotation: tilt,
      material: 'rubber',
    });

    // 정션 박스와 연결 케이블 — 로드셀 넷의 신호를 모아 표시기로 올린다.
    const boxX = -half - 0.05;
    mesh.box(0.08, 0.06, 0.14, {at: [boxX, 0.04, poleZ - 0.2], material: 'housing'});
    mesh.cylinderBetween(
      [boxX - 0.02, 0.03, poleZ - 0.13],
      [poleX, 0.08, poleZ - 0.02],
      0.009,
      {
        segments: 6,
        material: 'rubber',
      }
    );
    mesh.cylinder(0.009, 0.009, 0.5, {
      at: [poleX + 0.03, 0.33, poleZ],
      segments: 6,
      caps: false,
      material: 'rubber',
    });

    return mesh.finish();
  },
};

export default floorScale;
