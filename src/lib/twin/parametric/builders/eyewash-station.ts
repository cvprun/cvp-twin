import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool} from '@/lib/twin/parametric/builders/shared';

/**
 * 세안 · 비상 샤워 스테이션.
 *
 * 화학물질을 다루는 구역에서 10초 안에 닿아야 하는 설비다 — 그 "10초"가 배치
 * 검토의 기준이라, 씬에서 눈에 띄는 것이 이 에셋의 일이다. 초록 표지와 바닥
 * 마킹을 크게 잡는 이유가 그것이다.
 */
const eyewashStation: ParametricBuilder = {
  id: 'eyewash-station',
  nameKey: 'eyewashStation',
  category: 'prop',
  tags: ['eyewash', 'shower', 'safety', 'emergency', 'chemical'],
  params: {
    shower: {kind: 'boolean', labelKey: 'shower', default: true},
  },
  build(params: ParamValues) {
    const withShower = bool(params.shower, true);

    const poleR = 0.035;
    const bowlY = 0.95;
    const showerY = 2.2;
    const height = withShower ? showerY : bowlY + 0.35;

    const mesh = new MeshBuilder();

    // 바닥 마킹 — 앞을 비워 두어야 하는 자리.
    mesh.material('floor');
    mesh.box(1, 0.006, 1, {at: [0.25, 0.003, 0]});
    mesh.material('warning');
    mesh.box(1.06, 0.008, 0.06, {at: [0.25, 0.004, 0.5]});
    mesh.box(1.06, 0.008, 0.06, {at: [0.25, 0.004, -0.5]});

    // 베이스 플랜지와 기둥.
    mesh.material('metal');
    mesh.cylinder(0.14, 0.15, 0.05, {at: [0, 0.025, 0], segments: 16});
    mesh.material('accent');
    mesh.cylinder(poleR, poleR, height, {
      at: [0, height / 2, 0],
      segments: 12,
    });

    // 세안 볼 — 노즐 두 개와 먼지 덮개.
    mesh.material('accent');
    mesh.cylinder(0.19, 0.14, 0.09, {at: [0.2, bowlY, 0], segments: 18});
    mesh.material('metal');
    mesh.cylinder(0.16, 0.16, 0.02, {at: [0.2, bowlY + 0.05, 0], segments: 18});
    for (const dz of [0.055, -0.055]) {
      mesh.cylinder(0.022, 0.026, 0.07, {
        at: [0.2, bowlY + 0.09, dz],
        segments: 10,
      });
    }
    // 손잡이 밀대 — 밀면 물이 나오는 판. 이 큰 손잡이가 비상 설비의 표식이다.
    mesh.material('warning');
    mesh.box(0.05, 0.12, 0.34, {at: [0.44, bowlY + 0.02, 0]});
    mesh.material('metal');
    mesh.cylinder(0.018, 0.018, 0.24, {
      at: [0.32, bowlY + 0.02, 0],
      rotation: {z: Math.PI / 2},
      segments: 8,
    });

    if (withShower) {
      // 샤워 헤드와 당김 손잡이.
      mesh.material('metal');
      mesh.cylinder(poleR * 0.8, poleR * 0.8, 0.34, {
        at: [0.17, showerY - 0.05, 0],
        rotation: {z: Math.PI / 2},
        segments: 10,
      });
      mesh.material('accent');
      mesh.cylinder(0.14, 0.24, 0.08, {
        at: [0.32, showerY - 0.11, 0],
        segments: 18,
      });
      mesh.material('warning');
      mesh.box(0.06, 0.28, 0.06, {at: [0.32, showerY - 0.34, 0]});
      mesh.material('metal');
      mesh.cylinder(0.014, 0.014, 0.7, {
        at: [0.32, showerY - 0.62, 0],
        segments: 6,
      });
      mesh.material('warning');
      mesh.arcBand(0.05, 0.08, 0.02, 300, {
        at: [0.32, showerY - 1, 0],
        rotation: {x: Math.PI / 2},
        segments: 12,
      });
    }

    // 표지판 — 초록 바탕. 멀리서 이 색만 보고 찾는 물건이다.
    mesh.material('frame');
    mesh.box(0.36, 0.36, 0.02, {at: [-0.22, bowlY + 0.55, 0], rotation: {y: 0.3}});
    mesh.material('glass');
    mesh.box(0.28, 0.28, 0.01, {at: [-0.23, bowlY + 0.55, 0.02], rotation: {y: 0.3}});

    return mesh.finish();
  },
};

export default eyewashStation;
