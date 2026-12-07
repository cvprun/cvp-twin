import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int} from '@/lib/twin/parametric/builders/shared';

/**
 * 소화 스테이션 — 붉은 소화기, 그것을 세우는(또는 거는) 등판, 높이 단 표지, 바닥 마킹.
 *
 * 마킹을 빼놓지 않는 이유는 그 사각형이 "여기에 물건을 쌓지 말라"는 뜻이고, 배치 검토에서 실제로 비워
 * 두어야 하는 면적이기 때문이다. 소화 설비의 붉은색(`signal`)은 소화기 · 표지에만 쓰고 등판은 밝은 회색으로
 * 둔다 — 붉은 판 앞의 붉은 통은 멀리서 한 덩어리로 뭉개진다.
 */
const firePoint: ParametricBuilder = {
  id: 'fire-point',
  nameKey: 'firePoint',
  category: 'prop',
  tags: ['fire', 'extinguisher', 'safety', 'station', 'emergency'],
  params: {
    extinguishers: {
      kind: 'integer',
      labelKey: 'extinguishers',
      default: 2,
      min: 1,
      max: 4,
    },
    standing: {kind: 'boolean', labelKey: 'standing', default: true},
  },
  build(params: ParamValues) {
    const count = Math.min(4, int(params.extinguishers, 2));
    const standing = bool(params.standing, true);

    const bodyR = 0.085;
    const bodyH = 0.5;
    const pitch = 0.28;
    const width = Math.max(0.7, count * pitch + 0.2);
    // 스탠드형은 바닥에, 벽걸이형은 허리 높이에 걸린다.
    const baseY = standing ? 0.05 : 0.85;
    const boardZ = -0.16;
    const boardW = width - 0.16;

    const mesh = new MeshBuilder();

    // 바닥 마킹 — 비워 두어야 하는 자리. 띠 넷으로 테두리만 긋는다(바닥 위 1 mm).
    mesh.material('warning');
    const markD = 0.6;
    const band = 0.05;
    for (const s of [-1, 1]) {
      mesh.box(width, 0.004, band, {at: [0, 0.002, 0.05 + s * (markD / 2 - band / 2)]});
      mesh.box(band, 0.004, markD - band * 2, {
        at: [s * (width / 2 - band / 2), 0.002, 0.05],
      });
    }

    // 등판 — 스탠드형은 바닥 받침에서, 벽걸이형은 허리 높이에서 선다. 윗단의 붉은 머리띠가 "소화 설비" 다.
    const boardBottom = standing ? 0.05 : baseY - 0.14;
    const boardTop = standing ? 0.95 : 1.43;
    mesh.material('housing');
    mesh.bevelBox(boardW, boardTop - boardBottom, 0.03, {
      at: [0, (boardBottom + boardTop) / 2, boardZ],
      bevel: 0.008,
    });
    mesh.box(boardW + 0.004, 0.08, 0.034, {
      at: [0, boardTop - 0.06, boardZ],
      material: 'signal',
    });
    mesh.material('steel');
    if (standing) {
      // 받침 쟁반과 등판을 받치는 옆 기둥 둘.
      mesh.bevelBox(boardW, 0.05, 0.34, {at: [0, 0.025, -0.02], bevel: 0.01});
      for (const s of [-1, 1]) {
        mesh.box(0.03, 0.95, 0.04, {at: [s * (boardW / 2 + 0.012), 0.475, boardZ]});
      }
    }

    // 소화기 — 둥근 어깨의 몸통, 밸브 · 손잡이 · 압력계, 호스와 노즐, 흰 라벨. 붉은 원통 하나로는 소화기로
    // 안 읽힌다.
    for (let i = 0; i < count; i++) {
      const x = -((count - 1) * pitch) / 2 + i * pitch;
      const y = baseY;
      mesh.lathe(
        [
          [bodyR * 0.82, y],
          [bodyR, y + 0.016],
          [bodyR, y + bodyH * 0.84],
          [bodyR * 0.9, y + bodyH * 0.94],
          [bodyR * 0.6, y + bodyH * 0.995],
          [bodyR * 0.3, y + bodyH * 1.02],
          [bodyR * 0.3, y + bodyH * 1.07],
        ],
        {at: [x, 0, 0], segments: 16, crease: 35, material: 'signal'}
      );
      mesh.cylinder(bodyR + 0.0015, bodyR + 0.0015, bodyH * 0.3, {
        at: [x, y + bodyH * 0.5, 0],
        segments: 16,
        caps: false,
        material: 'housing',
      });

      // 밸브 머리 — 크롬 목, 위아래 두 장의 손잡이, 앞을 보는 압력계.
      const valveY = y + bodyH * 1.1;
      mesh.cylinder(0.024, 0.026, 0.05, {
        at: [x, valveY, 0],
        segments: 10,
        material: 'chrome',
      });
      mesh.material('steel');
      mesh.box(0.13, 0.012, 0.03, {at: [x - 0.02, valveY + 0.032, 0]});
      mesh.box(0.12, 0.012, 0.026, {
        at: [x - 0.02, valveY + 0.06, 0],
        rotation: {z: 0.18},
      });
      mesh.cylinder(0.017, 0.017, 0.014, {
        at: [x, valveY + 0.008, 0.032],
        rotation: {x: Math.PI / 2},
        segments: 10,
        material: 'chrome',
      });

      // 호스 — 밸브 옆구리에서 몸통을 따라 내려와 아래쪽 노즐 걸이에 걸린다.
      const hoseX = x + bodyR + 0.014;
      mesh.material('rubber');
      mesh.cylinderBetween([x + 0.03, valveY, 0], [hoseX, valveY - 0.06, 0.01], 0.011, {
        segments: 6,
      });
      mesh.cylinderBetween(
        [hoseX, valveY - 0.06, 0.01],
        [hoseX, y + bodyH * 0.32, 0.03],
        0.011,
        {
          segments: 6,
        }
      );
      mesh.cylinder(0.012, 0.022, 0.07, {
        at: [hoseX, y + bodyH * 0.25, 0.03],
        segments: 8,
      });
      if (!standing) {
        // 벽걸이 고리 — 등판에서 나와 목을 받친다.
        mesh.box(0.05, 0.03, boardZ * -1 - bodyR + 0.01, {
          at: [x, y + bodyH * 0.8, (boardZ + 0.015 - bodyR) / 2],
          material: 'steel',
        });
      }
    }
    if (!standing) {
      // 벽걸이 받침 — 소화기 발이 얹히는 선반.
      mesh.box(boardW, 0.03, 0.14, {at: [0, baseY - 0.015, -0.09], material: 'steel'});
    }

    // 표지판 — 위에서 보이도록 높이 단다. 소화 스테이션은 멀리서 찾는 물건이다. 붉은 판에 흰 그림(소화기 ·
    // 불꽃)을 1 mm 띄워 얹는다.
    const signY = standing ? 1.85 : 1.6;
    if (standing) {
      // 기둥은 표지 뒤로 지나 올라간다. 표지와 같은 평면에 두면 그림 한가운데를 기둥이 가른다.
      mesh.box(0.04, signY + 0.1 - boardTop, 0.03, {
        at: [0, (signY + 0.1 + boardTop) / 2, boardZ - 0.026],
        material: 'steel',
      });
    }
    mesh.bevelBox(0.34, 0.34, 0.02, {
      at: [0, signY, boardZ],
      bevel: 0.006,
      material: 'signal',
    });
    mesh.material('paint');
    const face = boardZ + 0.0105;
    mesh.box(0.07, 0.16, 0.002, {at: [-0.06, signY - 0.03, face]});
    mesh.box(0.03, 0.03, 0.002, {at: [-0.06, signY + 0.065, face]});
    mesh.extrude(
      [
        [-0.05, -0.08],
        [0.05, -0.08],
        [0.04, 0.02],
        [0, 0.1],
        [-0.03, 0.01],
      ],
      0.002,
      {at: [0.07, signY - 0.02, face]}
    );

    return mesh.finish();
  },
};

export default firePoint;
