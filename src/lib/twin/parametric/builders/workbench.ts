import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 수작업 워크스테이션. 원목 상판 + 서랍 + 하단 선반 + 등판(작업등 · 콘센트) + 부품함 레일.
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
    const leg = 0.06;

    // 상판 — 집성 너도밤나무 판에 ESD 매트를 깐다. 판 모서리를 깎아 나무 테두리가 빛을 받게 한다.
    mesh.bevelBox(length, topThickness, depth, {
      at: [0, topCentre, 0],
      bevel: 0.008,
      material: 'wood',
    });
    mesh.box(length - 0.06, matThickness, depth - 0.05, {
      at: [0, height - matThickness / 2, 0],
      material: 'belt',
    });
    // 앞모서리 범퍼. 작업자가 기대는 쪽이라 현장에서 늘 덧대어 있다.
    mesh.box(length, 0.05, 0.02, {
      at: [0, topCentre - 0.005, depth / 2 + 0.008],
      material: 'rubber',
    });

    // 다리 · 가로대 · 아랫선반 — 밝은 회색 각관 프레임.
    mesh.material('housing');
    const footH = 0.03;
    for (const x of [-legX, legX]) {
      for (const z of [-legZ, legZ]) {
        mesh.box(leg, legTop - footH, leg, {at: [x, footH + (legTop - footH) / 2, z]});
      }
      mesh.box(0.04, 0.04, depth - 0.14, {at: [x, 0.26, 0]});
      // 상판 밑 가로대 — 다리 머리를 묶는다.
      mesh.box(0.04, 0.05, depth - 0.14, {at: [x, legTop - 0.025, 0]});
    }
    for (const z of [-legZ, legZ]) {
      mesh.box(length - 0.18, 0.04, 0.04, {at: [0, 0.26, z]});
    }
    mesh.box(length - 0.22, 0.02, depth - 0.16, {at: [0, 0.29, 0], material: 'metal'});
    // 높이 조절 발 — 나사 축과 고무 패드.
    for (const x of [-legX, legX]) {
      for (const z of [-legZ, legZ]) {
        mesh.cylinder(0.008, 0.008, footH, {
          at: [x, footH / 2 + 0.004, z],
          segments: 6,
          caps: false,
          material: 'chrome',
        });
        mesh.cylinder(0.03, 0.034, 0.012, {
          at: [x, 0.006, z],
          segments: 8,
          material: 'rubber',
        });
      }
    }

    // 상판 밑 서랍장(+X) — 작업자 오른손 자리. 상판이 짧으면 다리 사이에 들어가지 않으니 뺀다.
    const drawerW = Math.min(0.45, length * 0.3);
    if (length >= 1) {
      const cabH = Math.min(0.26, (legTop - 0.3) * 0.5);
      const cabX = legX - leg / 2 - drawerW / 2 - 0.01;
      const cabD = depth - 0.12;
      const cabY = legTop - cabH / 2;
      mesh.box(drawerW, cabH, cabD, {at: [cabX, cabY, -0.01], material: 'housing'});
      for (let i = 0; i < 2; i++) {
        const y = legTop - (cabH * (i + 0.5)) / 2;
        mesh.box(drawerW - 0.02, cabH / 2 - 0.01, 0.012, {
          at: [cabX, y, -0.01 + cabD / 2 + 0.006],
          material: 'accent',
        });
        mesh.box(drawerW * 0.5, 0.014, 0.018, {
          at: [cabX, y + cabH * 0.12, -0.01 + cabD / 2 + 0.017],
          material: 'chrome',
        });
      }
    }

    const panelZ = -depth / 2 + 0.04;
    const panelHeight = 0.75;
    // 부품함 레일은 등판이 없어도 살아야 한다 — 등판을 끈 벤치는 상판 뒤쪽에
    // 짧은 스탠드를 세워 같은 레일을 매단다.
    const binBottom = backPanel ? height + 0.3 : height + 0.12;
    const binHeight = 0.15;

    if (backPanel) {
      mesh.material('housing');
      for (const x of [-legX, legX]) {
        mesh.box(0.05, panelHeight, 0.05, {at: [x, height + panelHeight / 2, panelZ]});
      }
      // 루버 등판 — 가로 홈을 몇 줄 내어 공구걸이 판으로 읽히게 한다.
      mesh.box(length - 0.1, panelHeight - 0.06, 0.02, {
        at: [0, height + panelHeight / 2, panelZ - 0.02],
      });
      mesh.material('steel');
      for (const t of [0.2, 0.35]) {
        mesh.box(length - 0.2, 0.012, 0.006, {
          at: [0, height + panelHeight * t, panelZ - 0.007],
        });
      }
      // 콘센트 레일 — 상판 바로 위, 켜진 표시등 하나와 소켓 셋.
      const stripY = height + 0.06;
      const stripW = Math.min(0.6, length * 0.4);
      const stripX = -length * 0.18;
      mesh.box(stripW, 0.05, 0.04, {
        at: [stripX, stripY, panelZ + 0.01],
        material: 'housing',
      });
      for (let i = 0; i < 3; i++) {
        mesh.box(0.045, 0.032, 0.004, {
          at: [stripX - stripW * 0.3 + i * stripW * 0.25, stripY, panelZ + 0.031],
          material: 'rubber',
        });
      }
      mesh.box(0.012, 0.012, 0.004, {
        at: [stripX + stripW * 0.42, stripY, panelZ + 0.031],
        material: 'led',
      });
      mesh.box(length * 0.45, 0.05, 0.04, {
        at: [length * 0.2, height + panelHeight - 0.14, panelZ + 0.02],
        material: 'accent',
      });

      // 작업등은 상판을 비춰야 하므로 작업자 쪽(+Z)으로 숙인다. 이 각도가 0 이면
      // 조명이 등판을 비추는 꼴이 되어 벤치가 아니라 선반처럼 읽힌다. 아랫면의 켜진 확산판이 빛의 방향을 보인다.
      const lampTilt = -0.55;
      const lampY = height + panelHeight - 0.03;
      const lampZ = panelZ + 0.13;
      mesh.box(length * 0.7, 0.06, 0.13, {
        at: [0, lampY, lampZ],
        rotation: {x: lampTilt},
        material: 'housing',
      });
      mesh.box(length * 0.66, 0.004, 0.1, {
        at: [0, lampY - Math.cos(lampTilt) * 0.031, lampZ - Math.sin(lampTilt) * 0.031],
        rotation: {x: lampTilt},
        material: 'lamp',
      });
      mesh.material('steel');
      for (const x of [-length * 0.3, length * 0.3]) {
        mesh.box(0.03, 0.16, 0.03, {at: [x, lampY - 0.06, panelZ + 0.06]});
      }
    } else if (bins) {
      mesh.material('housing');
      for (const x of [-legX, legX]) {
        mesh.box(0.04, binHeight + 0.1, 0.04, {
          at: [x, height + (binHeight + 0.1) / 2, panelZ],
        });
      }
    }

    if (bins) {
      const rail = length - 0.16;
      mesh.box(rail, 0.025, 0.03, {
        at: [0, binBottom + binHeight + 0.01, panelZ + 0.03],
        material: 'steel',
      });
      // 함 폭 0.24 m 기준으로 채우되 상한을 못 박는다. length 최대 4 m 라도
      // 열여섯 칸을 넘지 않으니 정점 수가 파라미터로 폭발하지 않는다.
      const count = Math.min(16, Math.max(1, Math.floor(rail / 0.24)));
      const pitch = rail / count;
      const binW = Math.min(0.2, pitch - 0.04);
      // 앞이 낮게 트인 걸이식 피킹 빈. 트인 윗면을 어두운 판으로 덮어 속이 빈 통으로 읽히게 한다.
      const binD = 0.19;
      const slope = Math.atan2(-binHeight * 0.4, binD);
      for (let i = 0; i < count; i++) {
        const x = -rail / 2 + pitch * (i + 0.5);
        mesh.extrude(
          [
            [-0.17, 0],
            [0, 0],
            [0, binHeight],
            [-binD, binHeight * 0.6],
          ],
          binW,
          {
            at: [x, binBottom, panelZ + 0.02],
            rotation: {y: Math.PI / 2},
            material: 'accent',
          }
        );
        mesh.box(binW - 0.02, 0.002, Math.hypot(binD, binHeight * 0.4) - 0.02, {
          at: [
            x,
            binBottom + binHeight * 0.8 + Math.cos(slope) * 0.0015,
            panelZ + 0.02 + binD / 2 - Math.sin(slope) * 0.0015,
          ],
          rotation: {x: -slope},
          material: 'steel',
        });
        mesh.box(binW * 0.5, 0.025, 0.003, {
          at: [x, binBottom + binHeight * 0.3, panelZ + 0.02 + 0.18 + 0.003],
          rotation: {x: Math.atan2(0.02, binHeight * 0.6)},
          material: 'paint',
        });
      }
    }

    return mesh.finish();
  },
};

export default workbench;
