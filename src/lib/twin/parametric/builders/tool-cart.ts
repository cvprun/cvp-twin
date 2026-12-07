import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int} from '@/lib/twin/parametric/builders/shared';

/**
 * 공구 카트.
 *
 * 서랍장에 캐스터가 달린 물건이다. 서랍 손잡이 줄이 이 카트의 전부라 서랍
 * 수를 파라미터로 열고, 그에 따라 높이가 정해진다 — 서랍 높이는 규격이라
 * 자유롭게 늘이면 실물에 없는 카트가 된다.
 */
const toolCart: ParametricBuilder = {
  id: 'tool-cart',
  nameKey: 'toolCart',
  category: 'prop',
  tags: ['cart', 'tools', 'trolley', 'workshop', 'maintenance'],
  params: {
    drawers: {kind: 'integer', labelKey: 'drawers', default: 5, min: 2, max: 8},
  },
  build(params: ParamValues) {
    const drawers = Math.min(8, int(params.drawers, 5));

    const width = 0.68;
    const depth = 0.46;
    const drawerH = 0.11;
    const casterR = 0.05;
    const bodyY0 = casterR * 2 + 0.02;
    const bodyH = drawers * drawerH + 0.12;
    const hx = width / 2;
    const hz = depth / 2;

    const mesh = new MeshBuilder();

    // 캐스터 넷 — 앞 두 개가 방향을 돌리는 것이 실물이지만 실루엣은 같다.
    mesh.material('rubber');
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.cylinder(casterR, casterR, 0.03, {
          at: [sx * (hx - 0.08), casterR, sz * (hz - 0.07)],
          rotation: {x: Math.PI / 2},
          segments: 10,
        });
        mesh.material('metal');
        mesh.box(0.05, casterR, 0.05, {
          at: [sx * (hx - 0.08), casterR * 1.6, sz * (hz - 0.07)],
        });
        mesh.material('rubber');
      }
    }

    // 서랍장 몸통.
    mesh.material('accent');
    mesh.box(width, bodyH, depth, {at: [0, bodyY0 + bodyH / 2, 0]});

    // 서랍 — 앞면의 얇은 틈과 가로 손잡이. 이 반복이 공구 카트의 표식이다.
    for (let i = 0; i < drawers; i++) {
      const y = bodyY0 + 0.06 + drawerH * (i + 0.5);
      mesh.material('frame');
      mesh.box(width * 0.94, drawerH * 0.86, 0.02, {
        at: [0, y, hz + 0.01],
      });
      mesh.material('metal');
      mesh.box(width * 0.5, 0.022, 0.03, {
        at: [0, y - drawerH * 0.24, hz + 0.03],
      });
    }

    // 상판 — 작업면. 가장자리 립이 있어야 공구가 굴러 떨어지지 않는다.
    mesh.material('rubber');
    mesh.box(width + 0.03, 0.02, depth + 0.03, {
      at: [0, bodyY0 + bodyH + 0.01, 0],
    });
    mesh.material('metal');
    for (const sz of [1, -1]) {
      mesh.box(width + 0.05, 0.025, 0.02, {
        at: [0, bodyY0 + bodyH + 0.025, sz * (hz + 0.015)],
      });
    }

    // 손잡이 — 미는 자리.
    mesh.material('metal');
    for (const sz of [hz * 0.6, -hz * 0.6]) {
      mesh.box(0.03, 0.12, 0.03, {
        at: [-hx - 0.02, bodyY0 + bodyH - 0.05, sz],
      });
    }
    mesh.cylinder(0.018, 0.018, depth * 1.2, {
      at: [-hx - 0.05, bodyY0 + bodyH + 0.02, 0],
      rotation: {x: Math.PI / 2},
      segments: 8,
    });

    // 옆면 공구 걸이.
    mesh.material('frame');
    mesh.box(0.02, bodyH * 0.5, depth * 0.7, {
      at: [hx + 0.01, bodyY0 + bodyH * 0.6, 0],
    });

    return mesh.finish();
  },
};

export default toolCart;
