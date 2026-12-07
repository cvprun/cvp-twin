import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int} from '@/lib/twin/parametric/builders/shared';

/**
 * 가스 실린더 보관 랙.
 *
 * 실린더는 반드시 묶여 있어야 하는 물건이라, 체인 바 두 줄이 이 에셋의 요점이다
 * (안전 점검에서 제일 먼저 보는 자리). 케이지를 끄면 옥외 벽면 거치대가 된다.
 */
const gasCylinderRack: ParametricBuilder = {
  id: 'gas-cylinder-rack',
  nameKey: 'gasCylinderRack',
  category: 'storage',
  tags: ['gas', 'cylinder', 'bottle', 'safety', 'rack'],
  params: {
    cylinders: {kind: 'integer', labelKey: 'cylinders', default: 6, min: 2, max: 12},
    caged: {kind: 'boolean', labelKey: 'caged', default: true},
  },
  build(params: ParamValues) {
    const cylinders = Math.min(12, int(params.cylinders, 6));
    const caged = bool(params.caged, true);

    // 산업용 40 L 실린더: 지름 0.23 m · 높이 1.5 m(밸브 포함 1.62).
    const r = 0.115;
    const bodyH = 1.5;
    const pitch = r * 2 + 0.05;
    const frameH = 1.75;
    const depth = 0.42;
    const width = cylinders * pitch + 0.12;
    const bar = 0.035;

    const mesh = new MeshBuilder();

    // 바닥 프레임과 기둥.
    mesh.material('frame');
    mesh.box(width, 0.06, depth, {at: [0, 0.03, 0]});
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.box(bar, frameH, bar, {
          at: [sx * (width / 2 - bar / 2), frameH / 2, sz * (depth / 2 - bar / 2)],
        });
      }
    }
    mesh.box(width, bar, bar, {at: [0, frameH - bar / 2, depth / 2 - bar / 2]});
    mesh.box(width, bar, bar, {at: [0, frameH - bar / 2, -(depth / 2 - bar / 2)]});

    // 실린더 — 몸통 + 어깨 + 밸브 보호캡. 캡이 없으면 파이프로 보인다.
    for (let i = 0; i < cylinders; i++) {
      const x = -width / 2 + 0.06 + pitch * (i + 0.5);
      mesh.material('accent');
      mesh.cylinder(r, r, bodyH * 0.88, {
        at: [x, 0.06 + (bodyH * 0.88) / 2, 0],
        segments: 14,
      });
      mesh.cylinder(r * 0.45, r, bodyH * 0.12, {
        at: [x, 0.06 + bodyH * 0.88 + (bodyH * 0.12) / 2, 0],
        segments: 14,
      });
      mesh.material('metal');
      mesh.cylinder(r * 0.62, r * 0.62, 0.12, {
        at: [x, 0.06 + bodyH + 0.06, 0],
        segments: 12,
        caps: false,
      });
      // 가스 종류 표시 밴드.
      mesh.material('warning');
      mesh.cylinder(r + 0.006, r + 0.006, 0.08, {
        at: [x, 0.06 + bodyH * 0.72, 0],
        segments: 14,
        caps: false,
      });
    }

    // 구속 체인 두 줄 — 실린더 앞을 가로지른다.
    mesh.material('metal');
    for (const y of [0.06 + bodyH * 0.35, 0.06 + bodyH * 0.75]) {
      mesh.cylinder(0.014, 0.014, width - bar * 2, {
        at: [0, y, r + 0.03],
        rotation: {z: Math.PI / 2},
        segments: 8,
      });
    }

    if (caged) {
      // 케이지 — 뒷면·측면 격자와 지붕. 옥외 보관장의 표준 형상이다.
      mesh.material('metal');
      for (let i = 0; i < 7; i++) {
        const y = 0.1 + (i * (frameH - 0.2)) / 6;
        mesh.box(width - bar, 0.018, 0.018, {at: [0, y, -(depth / 2 - bar)]});
      }
      const verticals = Math.max(4, Math.round(width / 0.35));
      for (let i = 0; i < verticals; i++) {
        const x = -width / 2 + bar + (i * (width - bar * 2)) / (verticals - 1);
        mesh.box(0.018, frameH - 0.1, 0.018, {
          at: [x, frameH / 2, -(depth / 2 - bar)],
        });
      }
      for (const sx of [1, -1]) {
        for (let i = 0; i < 4; i++) {
          const y = 0.15 + (i * (frameH - 0.3)) / 3;
          mesh.box(0.018, 0.018, depth - bar * 2, {
            at: [sx * (width / 2 - bar), y, 0],
          });
        }
      }
      mesh.material('frame');
      mesh.box(width + 0.08, 0.04, depth + 0.06, {at: [0, frameH + 0.02, 0]});
    }

    return mesh.finish();
  },
};

export default gasCylinderRack;
