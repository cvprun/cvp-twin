import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 수작업 워크스테이션. 상판 + 하단 선반 + 등판(작업등) + 부품함 레일.
 *
 * 길이는 +X, 깊이는 Z 이고 등판은 -Z 쪽에 선다. 작업자가 서는 +Z 면을 비워 두면
 * 벤치를 라인(+X) 옆에 그대로 붙여 놓을 수 있다 — 라인과 마주 보게 돌리는 일이
 * 회전 한 번으로 끝난다.
 */
const workbench: ParametricBuilder = {
  id: 'workbench',
  nameKey: 'workbench',
  category: 'prop',
  tags: ['bench', 'workstation', 'manual', 'assembly'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 1.6,
      min: 0.6,
      max: 4,
      step: 0.05,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 0.75,
      min: 0.4,
      max: 1.2,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.9,
      min: 0.6,
      max: 1.2,
      step: 0.01,
      unit: 'm',
    },
    backPanel: {kind: 'boolean', labelKey: 'backPanel', default: true},
    bins: {kind: 'boolean', labelKey: 'bins', default: true},
  },
  build(params: ParamValues) {
    const length = num(params.length, 1.6);
    const depth = num(params.depth, 0.75);
    const height = num(params.height, 0.9);
    const backPanel = bool(params.backPanel, true);
    const bins = bool(params.bins, true);

    const mesh = new MeshBuilder();
    const matThickness = 0.006;
    const topThickness = 0.05;
    // 매트 두께만큼 상판을 내린다. height 는 "작업면 높이"라 실제로 손이 닿는
    // 면이 그 높이에 있어야 옆 설비와 눈높이가 맞는다.
    const topCentre = height - matThickness - topThickness / 2;
    const legX = length / 2 - 0.09;
    const legZ = depth / 2 - 0.07;
    const legTop = topCentre - topThickness / 2;

    mesh.material('accent');
    mesh.box(length, topThickness, depth, {at: [0, topCentre, 0]});
    mesh.material('rubber');
    mesh.box(length - 0.06, matThickness, depth - 0.05, {
      at: [0, height - matThickness / 2, 0],
    });
    // 앞모서리 범퍼. 작업자가 기대는 쪽이라 현장에서 늘 덧대어 있다.
    mesh.box(length, 0.05, 0.02, {at: [0, topCentre - 0.005, depth / 2 + 0.008]});

    mesh.material('frame');
    for (const x of [-legX, legX]) {
      for (const z of [-legZ, legZ]) {
        mesh.box(0.06, legTop - 0.02, 0.06, {at: [x, (legTop + 0.02) / 2, z]});
        mesh.cylinder(0.035, 0.028, 0.02, {
          at: [x, 0.01, z],
          segments: 10,
          material: 'metal',
        });
      }
      mesh.box(0.04, 0.04, depth - 0.14, {at: [x, 0.26, 0]});
    }
    for (const z of [-legZ, legZ]) {
      mesh.box(length - 0.18, 0.04, 0.04, {at: [0, 0.26, z]});
    }
    mesh.material('metal');
    mesh.box(length - 0.22, 0.02, depth - 0.16, {at: [0, 0.29, 0]});

    const panelZ = -depth / 2 + 0.04;
    const panelHeight = 0.75;
    // 부품함 레일은 등판이 없어도 살아야 한다 — 등판을 끈 벤치는 상판 뒤쪽에
    // 짧은 스탠드를 세워 같은 레일을 매단다.
    const binBottom = backPanel ? height + 0.3 : height + 0.12;
    const binHeight = 0.15;

    if (backPanel) {
      mesh.material('frame');
      for (const x of [-legX, legX]) {
        mesh.box(0.05, panelHeight, 0.05, {at: [x, height + panelHeight / 2, panelZ]});
      }
      mesh.material('metal');
      mesh.box(length - 0.1, panelHeight - 0.06, 0.02, {
        at: [0, height + panelHeight / 2, panelZ - 0.02],
      });
      mesh.box(length * 0.45, 0.05, 0.04, {
        at: [length * 0.2, height + panelHeight - 0.14, panelZ + 0.02],
        material: 'accent',
      });

      // 작업등은 상판을 비춰야 하므로 작업자 쪽(+Z)으로 숙인다. 이 각도가 0 이면
      // 조명이 등판을 비추는 꼴이 되어 벤치가 아니라 선반처럼 읽힌다.
      const lampTilt = -0.55;
      const lampY = height + panelHeight - 0.03;
      const lampZ = panelZ + 0.13;
      mesh.box(length * 0.7, 0.06, 0.13, {
        at: [0, lampY, lampZ],
        rotation: {x: lampTilt},
      });
      mesh.cylinder(0.022, 0.022, length * 0.62, {
        at: [0, lampY - Math.cos(lampTilt) * 0.045, lampZ - Math.sin(lampTilt) * 0.045],
        rotation: {z: Math.PI / 2},
        segments: 12,
        material: 'glass',
      });
      for (const x of [-length * 0.3, length * 0.3]) {
        mesh.box(0.03, 0.16, 0.03, {at: [x, lampY - 0.06, panelZ + 0.06]});
      }
    } else if (bins) {
      mesh.material('frame');
      for (const x of [-legX, legX]) {
        mesh.box(0.04, binHeight + 0.1, 0.04, {
          at: [x, height + (binHeight + 0.1) / 2, panelZ],
        });
      }
    }

    if (bins) {
      const rail = length - 0.16;
      mesh.material('metal');
      mesh.box(rail, 0.025, 0.03, {
        at: [0, binBottom + binHeight + 0.01, panelZ + 0.03],
      });
      // 함 폭 0.24 m 기준으로 채우되 상한을 못 박는다. length 최대 4 m 라도
      // 열여섯 칸을 넘지 않으니 정점 수가 파라미터로 폭발하지 않는다.
      const count = Math.min(16, Math.max(1, Math.floor(rail / 0.24)));
      const pitch = rail / count;
      mesh.material('accent');
      for (let i = 0; i < count; i++) {
        const x = -rail / 2 + pitch * (i + 0.5);
        mesh.extrude(
          [
            [-0.16, 0.04],
            [0, 0],
            [0, binHeight - 0.02],
            [-0.19, binHeight],
          ],
          Math.min(0.2, pitch - 0.04),
          {at: [x, binBottom, panelZ + 0.02], rotation: {y: Math.PI / 2}}
        );
      }
    }

    return mesh.finish();
  },
};

export default workbench;
