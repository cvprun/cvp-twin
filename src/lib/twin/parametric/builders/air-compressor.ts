import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 공기 압축기(수평 탱크형).
 *
 * 기계실·유틸리티 구역을 채우는 설비다. 수평 리시버 탱크 위에 모터·펌프 헤드가
 * 얹히고 배관이 빠져나가는 형상이 이 기계의 전부이고, 그 실루엣이 탱크
 * (storage-tank)와 구분되는 지점은 탱크가 **누워 있다**는 것이다.
 */
const airCompressor: ParametricBuilder = {
  id: 'air-compressor',
  nameKey: 'airCompressor',
  category: 'machine',
  tags: ['compressor', 'air', 'utility', 'pneumatic', 'plant-room'],
  params: {
    tankLength: {
      kind: 'number',
      labelKey: 'tankLength',
      default: 1.8,
      min: 0.8,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 0.6,
      min: 0.3,
      max: 1.2,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const tankLength = num(params.tankLength, 1.8);
    const diameter = num(params.diameter, 0.6);

    const r = diameter / 2;
    const legH = Math.max(0.16, r * 0.5);
    const tankY = legH + r;
    const hx = tankLength / 2;

    const mesh = new MeshBuilder();

    // 새들 다리 — 탱크를 받치는 곡면 받침. 두 개가 실물이다.
    mesh.material('frame');
    for (const sx of [1, -1]) {
      const x = sx * hx * 0.62;
      mesh.box(0.12, legH, diameter * 1.1, {at: [x, legH / 2, 0]});
      mesh.material('metal');
      mesh.box(0.24, 0.02, diameter * 1.25, {at: [x, 0.01, 0]});
      mesh.material('frame');
    }

    // 리시버 탱크 — 누운 원통과 양끝 돔.
    mesh.material('accent');
    mesh.cylinder(r, r, tankLength, {
      at: [0, tankY, 0],
      rotation: {z: Math.PI / 2},
      segments: 20,
      caps: false,
    });
    for (const sx of [1, -1]) {
      mesh.cylinder(r * 0.55, r, r * 0.5, {
        at: [sx * (hx + r * 0.25), tankY, 0],
        rotation: {z: (sx * Math.PI) / 2},
        segments: 20,
      });
    }

    // 모터와 펌프 헤드 — 탱크 위에 얹힌다. 벨트 가드가 둘을 잇는다.
    mesh.material('metal');
    mesh.cylinder(r * 0.62, r * 0.62, tankLength * 0.34, {
      at: [-hx * 0.42, tankY + r + r * 0.6, 0],
      rotation: {z: Math.PI / 2},
      segments: 16,
    });
    mesh.material('frame');
    mesh.box(tankLength * 0.22, r * 1.1, diameter * 0.7, {
      at: [hx * 0.46, tankY + r + r * 0.55, 0],
    });
    // 실린더 헤드 두 개 — V 자로 벌어진 것이 왕복동 압축기의 표식이다.
    mesh.material('metal');
    for (const tilt of [0.4, -0.4]) {
      mesh.cylinder(r * 0.26, r * 0.3, r * 0.8, {
        at: [
          hx * 0.46 + Math.sin(tilt) * r * 0.5,
          tankY + r + r * 1.1 + Math.cos(tilt) * r * 0.4,
          0,
        ],
        rotation: {z: -tilt},
        segments: 12,
      });
    }
    mesh.material('warning');
    mesh.box(tankLength * 0.3, r * 0.9, 0.04, {
      at: [0, tankY + r + r * 0.6, diameter * 0.36],
    });

    // 토출 배관과 압력 스위치 — 어디로 공기가 나가는지 보여 준다.
    mesh.material('metal');
    mesh.cylinder(r * 0.11, r * 0.11, r * 1.6, {
      at: [-hx * 0.42, tankY + r + r * 1.5, diameter * 0.2],
      segments: 8,
    });
    mesh.cylinder(r * 0.11, r * 0.11, tankLength * 0.5, {
      at: [-hx * 0.16, tankY + r + r * 2.2, diameter * 0.2],
      rotation: {z: Math.PI / 2},
      segments: 8,
    });
    mesh.material('accent');
    mesh.box(r * 0.5, r * 0.5, r * 0.4, {
      at: [hx * 0.16, tankY + r + r * 2.2, diameter * 0.2],
    });
    // 압력계.
    mesh.material('glass');
    mesh.cylinder(r * 0.16, r * 0.16, 0.03, {
      at: [hx * 0.16, tankY + r + r * 2.5, diameter * 0.2],
      segments: 12,
    });

    return mesh.finish();
  },
};

export default airCompressor;
