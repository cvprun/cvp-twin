import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int} from '@/lib/twin/parametric/builders/shared';

/**
 * 공구 카트.
 *
 * 서랍장에 캐스터가 달린 물건이다. 서랍 이음매와 손잡이 줄이 이 카트의 전부라 서랍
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
    const bodyTop = bodyY0 + bodyH;

    // 캐스터 넷 — 바퀴 · 허브 · 포크 · 선회판. 앞 두 개가 방향을 돌리는 것이 실물이지만 실루엣은 같다.
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        const x = sx * (hx - 0.08);
        const z = sz * (hz - 0.07);
        mesh.cylinder(casterR, casterR, 0.03, {
          at: [x, casterR, z],
          rotation: {x: Math.PI / 2},
          segments: 10,
          material: 'rubber',
        });
        mesh.cylinder(0.022, 0.022, 0.036, {
          at: [x, casterR, z],
          rotation: {x: Math.PI / 2},
          segments: 6,
          material: 'metal',
        });
        mesh.material('steel');
        for (const side of [1, -1]) {
          mesh.box(0.05, 0.075, 0.005, {at: [x, casterR + 0.035, z + side * 0.022]});
        }
        mesh.box(0.065, 0.014, 0.065, {at: [x, bodyY0 - 0.007, z]});
      }
    }

    // 서랍장 몸통 — 밝은 회색 판금. 모서리를 깎아 프레스 절곡 외함으로 읽히게 한다.
    mesh.bevelBox(width, bodyH, depth, {
      at: [0, bodyY0 + bodyH / 2, 0],
      bevel: 0.012,
      material: 'housing',
    });

    // 서랍 — 어두운 뒷판 위에 앞판을 틈을 두고 얹어 서랍 사이 이음매가 검은 줄로 읽히게 한다. 윗변 전폭
    // 손잡이와 라벨 홀더의 반복이 공구 카트의 표식이다.
    const frontW = width - 0.05;
    const drawerTop = bodyY0 + 0.06 + drawerH * drawers;
    mesh.box(frontW + 0.01, drawerH * drawers + 0.008, 0.004, {
      at: [0, drawerTop - (drawerH * drawers) / 2, hz + 0.002],
      material: 'rubber',
    });
    for (let i = 0; i < drawers; i++) {
      const y = bodyY0 + 0.06 + drawerH * (i + 0.5);
      mesh.box(frontW, drawerH - 0.008, 0.014, {
        at: [0, y, hz + 0.011],
        material: 'accent',
      });
      mesh.box(frontW * 0.86, 0.016, 0.022, {
        at: [0, y + drawerH / 2 - 0.022, hz + 0.022],
        material: 'chrome',
      });
      mesh.box(0.07, 0.022, 0.003, {
        at: [-frontW / 2 + 0.06, y - drawerH * 0.12, hz + 0.0195],
        material: 'paint',
      });
    }
    // 중앙 잠금 — 맨 위 서랍 위 띠에 박힌 열쇠 뭉치.
    mesh.cylinder(0.012, 0.012, 0.012, {
      at: [hx - 0.06, bodyTop - 0.03, hz + 0.004],
      rotation: {x: Math.PI / 2},
      segments: 8,
      material: 'chrome',
    });

    // 상판 — 고무 매트를 두른 트레이. 가장자리 립이 있어야 공구가 굴러 떨어지지 않는다.
    mesh.box(width - 0.04, 0.006, depth - 0.04, {
      at: [0, bodyTop + 0.003, 0],
      material: 'rubber',
    });
    mesh.material('housing');
    const lipH = 0.035;
    for (const sz of [1, -1]) {
      mesh.box(width, lipH, 0.012, {at: [0, bodyTop + lipH / 2, sz * (hz - 0.006)]});
    }
    for (const sx of [1, -1]) {
      mesh.box(0.012, lipH, depth - 0.024, {
        at: [sx * (hx - 0.006), bodyTop + lipH / 2, 0],
      });
    }

    // 미는 손잡이(−X) — 몸통 옆에서 뻗은 팔 둘과 고무 그립을 씌운 크롬 봉.
    const handleX = -hx - 0.06;
    const handleY = bodyTop - 0.03;
    mesh.material('steel');
    for (const sz of [1, -1]) {
      mesh.box(0.06, 0.025, 0.025, {at: [-hx - 0.03, handleY, sz * (hz - 0.04)]});
    }
    mesh.cylinder(0.014, 0.014, depth + 0.08, {
      at: [handleX, handleY, 0],
      rotation: {x: Math.PI / 2},
      segments: 10,
      caps: false,
      material: 'chrome',
    });
    mesh.cylinder(0.018, 0.018, depth * 0.55, {
      at: [handleX, handleY, 0],
      rotation: {x: Math.PI / 2},
      segments: 10,
      material: 'rubber',
    });

    // 옆면(+X) 공구 걸이판과 갈고리.
    mesh.box(0.01, bodyH * 0.5, depth * 0.7, {
      at: [hx + 0.005, bodyY0 + bodyH * 0.6, 0],
      material: 'steel',
    });
    mesh.material('chrome');
    for (const z of [-depth * 0.2, 0, depth * 0.2]) {
      mesh.box(0.03, 0.008, 0.008, {at: [hx + 0.025, bodyY0 + bodyH * 0.72, z]});
    }

    return mesh.finish();
  },
};

export default toolCart;
