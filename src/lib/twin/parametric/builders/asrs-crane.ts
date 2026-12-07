import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 자동창고 스태커 크레인(S/R 머신).
 *
 * 랙 통로에 놓는 물건이라 **레일이 곧 이 에셋의 좌표계**다 — 통로 방향이 +X 이고,
 * 마스트가 그 위를 달리며 캐리지가 오르내린다. pallet-rack 두 줄 사이에 놓는
 * 것이 기본 배치이므로 폭은 통로에 맞춰 얇게 잡는다.
 *
 * 주행을 `travel` 이 아니라 `lift`(0..1 행정)로 선언한 것은 천장 크레인과 같은
 * 이유다: `travel` 은 노드 전체를 옮겨 레일까지 끌고 간다.
 *
 * 모습은 쌍마스트형이다: 하부 대차 양 끝에 주황 마스트 둘이 서고, 꼭대기 보가 둘을
 * 묶어 상부 가이드 레일을 문다. 캐리지는 두 마스트 사이를 오르내리며 텔레스코픽
 * 포크를 랙 쪽(±Z)으로 뻗는다. 대차 위에는 제어반과 권상 모터, 마스트 하나에는
 * 점검 사다리가 붙는다.
 */
const asrsCrane: ParametricBuilder = {
  id: 'asrs-crane',
  nameKey: 'asrsCrane',
  category: 'vehicle',
  tags: ['asrs', 'stacker', 'crane', 'warehouse', 'automation'],
  anim: [
    {name: 'aisle', kind: 'lift'},
    {name: 'carriage', kind: 'lift'},
  ],
  params: {
    railLength: {
      kind: 'number',
      labelKey: 'railLength',
      default: 20,
      min: 6,
      max: 80,
      step: 1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 8,
      min: 3,
      max: 20,
      step: 0.5,
      unit: 'm',
    },
    aisle: {
      kind: 'number',
      labelKey: 'aisle',
      default: 0.4,
      min: 0,
      max: 1,
      step: 0.01,
    },
    carriage: {
      kind: 'number',
      labelKey: 'carriage',
      default: 0.35,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const railLength = num(params.railLength, 20);
    const height = num(params.height, 8);
    const aisle = Math.min(1, Math.max(0, num(params.aisle, 0.4)));
    const carriage = Math.min(1, Math.max(0, num(params.carriage, 0.35)));

    const hx = railLength / 2;
    const aisleW = 1.3;
    const baseH = 0.5;
    const mastW = 0.34;
    const mastGap = 0.55;
    const carriageH = 0.5;

    const mastX = -hx + 1.2 + aisle * (railLength - 2.4);
    const carriageY = baseH + 0.3 + carriage * (height - baseH - 0.3 - carriageH - 0.5);

    // 마스트는 대차 양 끝(주행 방향)에 하나씩 선다. 캐리지가 그 사이를 탄다.
    const mastSep = 1.6;
    const baseTop = 0.12 + baseH;
    const mastDepth = mastW * 0.8;

    const mesh = new MeshBuilder();

    // ── 레일 ──────────────────────────────────────────────
    // 하부 레일(받침 판 + 레일 머리)과 상부 가이드 레일 — 스태커는 위아래 두 레일에
    // 물려 달린다. 레일 양 끝에는 정지 블록이 선다.
    mesh.material('steel');
    mesh.box(railLength, 0.03, 0.3, {at: [0, 0.015, 0]});
    mesh.box(railLength, 0.1, 0.14, {at: [0, height + 0.05, 0]});
    for (const x of [hx - 0.02, -hx + 0.02]) {
      mesh.box(0.04, 0.3, 0.3, {at: [x, 0.15, 0]});
    }
    // 상부 레일을 받치는 브래킷 — 랙 상단에 붙는다. 레일 끝에서 브래킷 두께의 절반만큼
    // 물러난다 — 레일 길이가 곧 이 설비의 발자국이라, 끝단 파트가 삐져나오면 통로
    // 길이 계산이 그만큼 틀린다.
    const brackets = Math.max(2, Math.round(railLength / 6) + 1);
    for (let i = 0; i < brackets; i++) {
      const x = -hx + 0.06 + (i * (railLength - 0.12)) / (brackets - 1);
      for (const z of [aisleW / 2 + 0.12, -(aisleW / 2 + 0.12)]) {
        mesh.box(0.12, 0.12, aisleW * 0.5, {at: [x, height + 0.05, z * 0.6]});
      }
    }
    mesh.material('metal');
    mesh.box(railLength - 0.1, 0.09, 0.07, {at: [0, 0.075, 0]});

    // 통로 바닥 표시 — 사람이 들어가면 안 되는 구간이다.
    mesh.material('warning');
    for (const z of [aisleW / 2, -aisleW / 2]) {
      mesh.box(railLength, 0.006, 0.08, {at: [0, 0.003, z]});
    }

    // ── 하부 대차 — 여기부터가 aisle 행정을 따라 달린다 ─────────
    // 주행 빔과 양 끝의 차륜 블록. 바퀴는 블록 안에 숨고 축 캡만 옆으로 보인다.
    mesh.material('safety');
    mesh.bevelBox(2.2, baseH - 0.1, aisleW * 0.4, {
      at: [mastX, 0.22 + (baseH - 0.1) / 2, 0],
      bevel: 0.03,
    });
    for (const sign of [1, -1]) {
      const x = mastX + sign * (mastSep / 2);
      mesh.bevelBox(mastW, height - baseTop - 0.22, mastDepth, {
        at: [x, baseTop + (height - baseTop - 0.22) / 2, 0],
        bevel: 0.025,
      });
    }
    // 꼭대기 보 — 두 마스트를 묶고 상부 레일을 문다.
    mesh.bevelBox(mastSep + mastW, 0.22, mastDepth + 0.04, {
      at: [mastX, height - 0.11, 0],
      bevel: 0.03,
    });

    mesh.material('steel');
    for (const sign of [1, -1]) {
      mesh.box(0.5, 0.32, aisleW * 0.5, {
        at: [mastX + sign * 0.82, 0.12 + 0.16, 0],
      });
    }
    // 마스트 안쪽 면의 가이드 레일 — 캐리지 롤러가 타는 면.
    mesh.material('metal');
    for (const sign of [1, -1]) {
      mesh.box(0.02, height - baseTop - 0.6, 0.08, {
        at: [
          mastX + sign * (mastSep / 2 - mastW / 2 - 0.01),
          (baseTop + height - 0.22) / 2,
          0,
        ],
      });
    }
    for (const sign of [1, -1]) {
      for (const z of [aisleW * 0.25 + 0.006, -(aisleW * 0.25 + 0.006)]) {
        mesh.cylinder(0.07, 0.07, 0.012, {
          at: [mastX + sign * 0.82, 0.25, z],
          rotation: {x: Math.PI / 2},
          segments: 8,
        });
      }
    }
    // 상부 가이드 롤러 — 레일 양옆을 세로축 롤러가 문다.
    for (const dx of [0.5, -0.5]) {
      for (const z of [0.1, -0.1]) {
        mesh.cylinder(0.04, 0.04, 0.08, {
          at: [mastX + dx, height + 0.04, z],
          segments: 6,
        });
      }
    }
    mesh.material('rubber');
    for (const sign of [1, -1]) {
      mesh.box(0.05, 0.14, 0.18, {at: [mastX + sign * 1.125, 0.3, 0]});
    }

    // 점검 사다리 — 뒤 마스트의 +Z 면. 마스트가 사람 손이 닿는 기계라는 것을 말해 준다.
    const ladderX = mastX - mastSep / 2;
    const ladderZ = mastDepth / 2 + 0.06;
    const ladderTop = height - 0.3;
    mesh.material('metal');
    for (const dx of [0.17, -0.17]) {
      mesh.box(0.03, ladderTop - baseTop, 0.03, {
        at: [ladderX + dx, (ladderTop + baseTop) / 2, ladderZ],
      });
    }
    const rungs = Math.max(3, Math.floor((ladderTop - baseTop) / 0.6));
    for (let i = 1; i <= rungs; i++) {
      const y = baseTop + (i * (ladderTop - baseTop)) / (rungs + 1);
      mesh.box(0.34, 0.025, 0.025, {at: [ladderX, y, ladderZ]});
    }
    for (const y of [baseTop + 0.3, ladderTop - 0.3]) {
      mesh.box(0.03, 0.03, 0.07, {at: [ladderX, y, mastDepth / 2 + 0.03]});
    }

    // 제어반(앞쪽 −Z)과 권상 모터 · 드럼(뒤쪽 +Z)은 대차 옆으로 내민 발판에 얹는다.
    // 캐리지가 내려오는 두 마스트 사이와 캐리지 폭(±Z)을 비워 두어야 맨 아래 행정에서
    // 서로 파고들지 않는다.
    const deckZ = 0.52;
    mesh.material('steel');
    for (const sign of [1, -1]) {
      mesh.box(1.0, 0.04, 0.52, {
        at: [mastX - sign * 0.45, baseTop - 0.02, sign * deckZ],
      });
    }
    const cabinetX = mastX + mastSep / 2 + 0.05;
    const hoistZ = 0.66;
    mesh.cylinder(0.1, 0.1, 0.3, {
      at: [mastX - 0.6, baseTop + 0.1, hoistZ],
      rotation: {z: Math.PI / 2},
      segments: 12,
    });
    mesh.material('housing');
    mesh.bevelBox(0.5, 0.6, 0.3, {at: [cabinetX, baseTop + 0.3, -0.5], bevel: 0.025});
    mesh.lathe(
      [
        [0, -0.16],
        [0.07, -0.16],
        [0.09, -0.13],
        [0.09, 0.13],
        [0.07, 0.16],
        [0, 0.16],
      ],
      {
        at: [mastX - 0.28, baseTop + 0.09, hoistZ],
        rotation: {z: Math.PI / 2},
        segments: 12,
      }
    );
    mesh.material('led');
    mesh.box(0.08, 0.03, 0.006, {at: [cabinetX - 0.1, baseTop + 0.5, -0.653]});

    // ── 캐리지 — 두 마스트 사이를 오르내리며 포크를 문다 ──────────
    const cageW = mastSep - mastW - 0.08;
    const cageD = mastGap + 0.5;
    mesh.material('steel');
    mesh.box(cageW, 0.14, cageD, {
      at: [mastX, carriageY + 0.07, 0],
    });
    mesh.material('safety');
    for (const sign of [1, -1]) {
      const x = mastX + sign * (cageW / 2 - 0.04);
      for (const z of [cageD / 2 - 0.04, -(cageD / 2 - 0.04)]) {
        mesh.box(0.06, carriageH - 0.14, 0.06, {
          at: [x, carriageY + 0.14 + (carriageH - 0.14) / 2, z],
        });
      }
      mesh.box(0.08, 0.08, cageD, {at: [x, carriageY + carriageH - 0.04, 0]});
    }
    // 텔레스코픽 포크 — 랙 쪽(±Z)으로 뻗는 두 단 슬라이드. 이 기계가 하는 일이 여기다.
    mesh.material('metal');
    for (const dz of [1, -1]) {
      for (const dx of [-0.32, 0.32]) {
        mesh.box(0.16, 0.05, aisleW * 0.42, {
          at: [mastX + dx, carriageY + 0.165, dz * (mastGap / 2 + aisleW * 0.24)],
        });
        mesh.box(0.12, 0.03, aisleW * 0.36, {
          at: [mastX + dx, carriageY + 0.205, dz * (mastGap / 2 + aisleW * 0.27)],
        });
      }
    }
    // 와이어 — 꼭대기 보에서 캐리지 머리로.
    for (const dx of [0.4, -0.4]) {
      mesh.cylinder(0.012, 0.012, height - 0.22 - (carriageY + carriageH), {
        at: [mastX + dx, (height - 0.22 + carriageY + carriageH) / 2, 0],
        segments: 6,
        caps: false,
      });
    }
    // 적재 감지 표시등.
    mesh.material('led');
    for (const z of [cageD / 2 - 0.04, -(cageD / 2 - 0.04)]) {
      mesh.box(0.04, 0.04, 0.04, {at: [mastX, carriageY + carriageH - 0.02, z]});
    }

    return mesh.finish();
  },
};

export default asrsCrane;
