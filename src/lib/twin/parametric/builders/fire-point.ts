import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int} from '@/lib/twin/parametric/builders/shared';

/**
 * 소화 스테이션.
 *
 * 소화기 몇 대와 표지판, 그리고 바닥 마킹이 전부다. 마킹을 빼놓지 않는 이유는
 * 그 사각형이 "여기에 물건을 쌓지 말라"는 뜻이고, 배치 검토에서 실제로 비워
 * 두어야 하는 면적이기 때문이다.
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

    const mesh = new MeshBuilder();

    // 바닥 마킹 — 비워 두어야 하는 자리.
    mesh.material('warning');
    mesh.box(width, 0.006, 0.6, {at: [0, 0.003, 0.05]});
    mesh.material('floor');
    mesh.box(width - 0.12, 0.008, 0.48, {at: [0, 0.004, 0.05]});

    if (standing) {
      // 스탠드 프레임 — 소화기를 세워 두는 받침과 등판.
      mesh.material('frame');
      mesh.box(width - 0.16, 0.05, 0.34, {at: [0, 0.025, -0.02]});
      mesh.box(width - 0.16, 0.9, 0.05, {at: [0, 0.45, -0.16]});
    } else {
      // 벽걸이 브래킷.
      mesh.material('frame');
      mesh.box(width - 0.16, 0.06, 0.14, {at: [0, baseY - 0.05, -0.1]});
    }

    // 소화기 — 몸통·목·핸들·호스. 붉은 원통 하나로는 소화기로 안 읽힌다.
    for (let i = 0; i < count; i++) {
      const x = -((count - 1) * pitch) / 2 + i * pitch;
      mesh.material('accent');
      mesh.cylinder(bodyR, bodyR, bodyH, {
        at: [x, baseY + bodyH / 2, 0],
        segments: 14,
      });
      mesh.cylinder(bodyR * 0.55, bodyR, bodyH * 0.16, {
        at: [x, baseY + bodyH + bodyH * 0.08, 0],
        segments: 14,
      });
      mesh.material('metal');
      mesh.cylinder(bodyR * 0.3, bodyR * 0.3, 0.07, {
        at: [x, baseY + bodyH * 1.24, 0],
        segments: 10,
      });
      mesh.box(bodyR * 1.6, 0.03, 0.05, {
        at: [x, baseY + bodyH * 1.32, 0],
      });
      // 호스.
      mesh.material('rubber');
      mesh.cylinder(0.014, 0.014, bodyH * 0.7, {
        at: [x + bodyR * 0.9, baseY + bodyH * 0.6, 0],
        rotation: {z: 0.25},
        segments: 6,
      });
      // 라벨.
      mesh.material('frame');
      mesh.box(bodyR * 1.1, bodyH * 0.3, 0.004, {
        at: [x, baseY + bodyH * 0.55, bodyR + 0.003],
      });
    }

    // 표지판 — 위에서 보이도록 높이 단다. 소화 스테이션은 멀리서 찾는 물건이다.
    const signY = standing ? 1.85 : 1.6;
    mesh.material('metal');
    mesh.box(0.04, signY - (standing ? 0.9 : baseY), 0.04, {
      at: [0, (signY + (standing ? 0.9 : baseY)) / 2, -0.16],
    });
    mesh.material('accent');
    mesh.box(0.34, 0.34, 0.02, {at: [0, signY, -0.16]});
    mesh.material('warning');
    mesh.box(0.24, 0.24, 0.01, {at: [0, signY, -0.148]});

    return mesh.finish();
  },
};

export default firePoint;
