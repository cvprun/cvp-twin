import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {appendEndEffector} from '@/lib/twin/parametric/builders/end-effector';
import {bool, num} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/**
 * 컬럼&붐 용접 매니퓰레이터(SAW·EGW 자동 용접장치).
 *
 * 도면의 파란 구조물이다. 컬럼을 타고 오르내리는 캐리지에 붐이 물려 있고, 붐이
 * 앞뒤로 신축하며 끝의 헤드가 용접한다. 컬럼이 주행 대차 위 선회 베어링에 서 있어
 * 한 자리에서 여러 이음을 잡는다 — 그래서 컬럼 · 사다리 · 캐리지 · 붐 · 헤드는 전부
 * 선회각을 따라 돌고, 대차와 레일만 바닥에 남는다.
 *
 * 승강은 크레인 `hoist` 와 **같은 방향**이다 — 값이 커질수록 내려간다. 축 방향을
 * 빌더마다 뒤집으면 현장 태그를 그대로 물렸을 때 붐이 반대로 움직인다.
 *
 * 컬럼 앞면에는 캐리지가 타는 가이드 레일 둘과 랙이, 옆에는 떨어져 선 점검 사다리가 있다(사다리를
 * 캐리지 바깥으로 띄워야 오르내리는 캐리지와 겹치지 않는다). 붐 끝의 헤드는 크로스 슬라이드 ·
 * 와이어 피더와 그 위 릴 · 플럭스 호퍼 · 토치 · 늘어진 조작 펜던트로 이루어진다.
 */
const weldingColumnBoom: ParametricBuilder = {
  id: 'welding-column-boom',
  nameKey: 'weldingColumnBoom',
  category: 'machine',
  tags: ['welding', 'manipulator', 'boom', 'saw', 'column', 'shipbuilding'],
  anim: [
    {name: 'slew', kind: 'joint'},
    {name: 'boomLift', kind: 'lift'},
    {name: 'boomExtend', kind: 'lift'},
  ],
  params: {
    columnHeight: {
      kind: 'number',
      labelKey: 'columnHeight',
      default: 4,
      min: 2,
      max: 9,
      step: 0.1,
      unit: 'm',
    },
    boomLength: {
      kind: 'number',
      labelKey: 'boomLength',
      default: 3,
      min: 1,
      max: 7,
      step: 0.1,
      unit: 'm',
    },
    slew: {
      kind: 'number',
      labelKey: 'slew',
      default: 0,
      min: -180,
      max: 180,
      step: 5,
      unit: 'deg',
    },
    boomLift: {
      kind: 'number',
      labelKey: 'boomLift',
      default: 0.4,
      min: 0,
      max: 1,
      step: 0.01,
    },
    boomExtend: {
      kind: 'number',
      labelKey: 'boomExtend',
      default: 0.5,
      min: 0,
      max: 1,
      step: 0.01,
    },
    rails: {kind: 'boolean', labelKey: 'rails', default: true},
  },
  build(params: ParamValues) {
    const columnHeight = num(params.columnHeight, 4);
    const boomLength = num(params.boomLength, 3);
    const slew = num(params.slew, 0) * RAD;
    const boomLift = Math.min(1, Math.max(0, num(params.boomLift, 0.4)));
    const boomExtend = Math.min(1, Math.max(0, num(params.boomExtend, 0.5)));
    const rails = bool(params.rails, true);

    const mesh = new MeshBuilder();

    // 선회 평면 — 붐이 뻗는 방향과 그 옆방향. rotation {y} 를 먹인 로컬 +X/+Z 와
    // 같은 벡터라, 파트는 좌표만 이걸로 잡고 자세는 {y: slew} 로 넘기면 맞는다.
    const dir: Vec3 = [Math.cos(slew), 0, -Math.sin(slew)];
    const side: Vec3 = [Math.sin(slew), 0, Math.cos(slew)];
    const at = (along: number, up: number, lateral = 0): Vec3 => [
      dir[0] * along + side[0] * lateral,
      up,
      dir[2] * along + side[2] * lateral,
    ];
    const turn = {y: slew};
    // 원기둥 축을 붐 방향 · 옆방향으로 눕히는 자세.
    const alongAxis = {z: Math.PI / 2, y: slew};
    const lateralAxis = {x: Math.PI / 2, y: slew};

    const railH = rails ? 0.09 : 0;
    const baseY = railH;
    const colW = Math.min(0.62, Math.max(0.32, columnHeight * 0.11));
    const baseH = 0.32;
    const baseTop = baseY + baseH;

    if (rails) {
      // 레일은 붐 방향과 무관하게 +X 로 깔린다 — 선회해도 궤도는 바닥에 고정이다.
      mesh.material('steel');
      for (const z of [0.62, -0.62]) {
        mesh.box(3.4, 0.018, 0.14, {at: [0, 0.009, z]});
        mesh.box(3.4, railH - 0.045, 0.03, {at: [0, 0.018 + (railH - 0.045) / 2, z]});
      }
      mesh.material('chrome');
      for (const z of [0.62, -0.62]) {
        mesh.box(3.4, 0.027, 0.07, {at: [0, railH - 0.0135, z]});
      }
    }

    // 주행 대차 — 레일 위에서는 바퀴가 보이도록 몸체를 띄운다. 위 테두리의 노란 띠와 양끝 범퍼가
    // 움직이는 대차임을 알린다.
    const bodyBottom = rails ? baseY + 0.07 : baseY;
    const bodyH = baseTop - bodyBottom;
    mesh.material('steel');
    mesh.bevelBox(1.7, bodyH, 1.5, {at: [0, bodyBottom + bodyH / 2, 0], bevel: 0.03});
    mesh.material('warning');
    mesh.box(1.72, 0.08, 1.52, {at: [0, baseTop - 0.07, 0]});
    mesh.material('rubber');
    for (const sx of [1, -1]) {
      mesh.box(0.06, bodyH * 0.5, 0.3, {at: [sx * 0.86, bodyBottom + bodyH * 0.45, 0]});
    }
    if (rails) {
      for (const z of [0.62, -0.62]) {
        for (const x of [0.55, -0.55]) {
          mesh.material('steel');
          mesh.box(0.3, 0.1, 0.2, {at: [x, bodyBottom + 0.02, z]});
          mesh.material('chrome');
          mesh.cylinder(0.1, 0.1, 0.07, {
            at: [x, railH + 0.1, z],
            rotation: {x: Math.PI / 2},
            segments: 14,
          });
        }
      }
    }
    // 주행 감속기 — 대차 위 한쪽 귀퉁이에 낮게 눕힌다(내려온 붐 아래를 지나야 한다).
    mesh.material('housing');
    mesh.cylinder(0.06, 0.06, 0.24, {
      at: [-0.55, baseTop + 0.06, -0.52],
      rotation: {z: Math.PI / 2},
      segments: 12,
    });
    mesh.material('steel');
    mesh.box(0.14, 0.12, 0.14, {at: [-0.36, baseTop + 0.06, -0.52]});

    // 선회 베어링 — 대차와 컬럼 사이의 둥근 단. 볼트 머리가 돌며 선회가 읽힌다.
    const ringR = colW * 0.85;
    mesh.material('steel');
    mesh.cylinder(ringR, ringR * 1.05, 0.08, {
      at: [0, baseTop + 0.04, 0],
      segments: 20,
    });
    mesh.material('chrome');
    for (let i = 0; i < 6; i++) {
      const a = slew + (i * Math.PI) / 3;
      mesh.box(0.03, 0.02, 0.03, {
        at: [Math.cos(a) * ringR * 0.85, baseTop + 0.09, -Math.sin(a) * ringR * 0.85],
        rotation: {y: a},
      });
    }

    // 컬럼 — 모서리를 깎은 상자 기둥. 앞면(붐 쪽)에 가이드 레일 둘과 랙.
    const colBottom = baseTop + 0.08;
    const colTop = baseTop + columnHeight;
    const colLen = colTop - colBottom;
    mesh.material('accent');
    mesh.bevelBox(colW, colLen, colW, {
      at: [0, (colTop + colBottom) / 2, 0],
      rotation: turn,
      bevel: Math.min(0.03, colW * 0.06),
    });
    mesh.material('chrome');
    for (const lat of [colW * 0.32, -colW * 0.32]) {
      mesh.box(0.025, colLen * 0.96, 0.04, {
        at: at(colW / 2 + 0.0125, (colTop + colBottom) / 2, lat),
        rotation: turn,
      });
    }
    mesh.material('steel');
    mesh.box(0.02, colLen * 0.96, 0.05, {
      at: at(colW / 2 + 0.01, (colTop + colBottom) / 2, 0),
      rotation: turn,
    });

    // 컬럼 머리 — 캡과 그 위의 승강 구동부(낮게 눕힌 전동기 + 감속기).
    mesh.material('accent');
    mesh.bevelBox(colW + 0.1, 0.09, colW + 0.1, {
      at: [0, colTop + 0.045, 0],
      rotation: turn,
      bevel: 0.015,
    });
    mesh.material('steel');
    mesh.box(colW * 0.36, 0.075, colW * 0.5, {
      at: at(colW * 0.18, colTop + 0.128),
      rotation: turn,
    });
    mesh.material('housing');
    mesh.cylinder(0.035, 0.035, colW * 0.4, {
      at: at(-colW * 0.18, colTop + 0.125),
      rotation: alongAxis,
      segments: 10,
    });

    // 점검 사다리 — 컬럼 옆에 띄워 세운다. 캐리지 바깥이라 오르내려도 겹치지 않는다.
    const ladderLat = -((colW + 0.22) / 2 + 0.16);
    const ladderTop = colTop - 0.1;
    mesh.material('metal');
    for (const off of [0.15, -0.15]) {
      mesh.box(0.04, ladderTop - baseTop, 0.03, {
        at: at(off, (ladderTop + baseTop) / 2, ladderLat),
        rotation: turn,
      });
    }
    const rungs = Math.min(24, Math.max(2, Math.floor(columnHeight / 0.35)));
    for (let i = 1; i <= rungs; i++) {
      mesh.box(0.3, 0.025, 0.025, {
        at: at(0, baseTop + ((ladderTop - baseTop) * i) / (rungs + 1), ladderLat),
        rotation: turn,
      });
    }
    // 사다리 받침 팔 — 컬럼 옆면에서 사다리까지.
    for (const y of [baseTop + 0.5, ladderTop - 0.2]) {
      mesh.box(0.04, 0.04, -ladderLat - colW / 2, {
        at: at(-0.15, y, (ladderLat - colW / 2) / 2),
        rotation: turn,
      });
    }

    // 승강 캐리지 — 행정의 양 끝은 컬럼 안에 머문다.
    const carH = Math.max(0.5, colW * 1.3);
    const lowY = baseTop + carH * 0.6;
    const highY = baseTop + columnHeight - carH * 0.7;
    const carY = highY - boomLift * Math.max(0, highY - lowY);
    const carW = colW + 0.22;

    mesh.material('housing');
    mesh.bevelBox(carW, carH, carW, {at: [0, carY, 0], rotation: turn, bevel: 0.03});
    // 캐리지 옆(사다리 반대편)의 신축 구동 전동기.
    mesh.cylinder(0.09, 0.09, 0.24, {
      at: at(-carW * 0.15, carY - carH * 0.2, carW / 2 + 0.09),
      rotation: alongAxis,
      segments: 12,
    });
    mesh.material('steel');
    mesh.box(0.14, 0.16, 0.08, {
      at: at(carW * 0.12, carY - carH * 0.2, carW / 2 + 0.04),
      rotation: turn,
    });

    // 붐 — 고정단(외통) 안에서 내통이 밀려 나온다. 도달은 신축에 비례한다.
    const boomH = Math.max(0.22, colW * 0.62);
    const outerLen = boomLength * 0.62;
    const reach = boomLength * (0.55 + 0.45 * boomExtend);
    const rootOffset = colW / 2 + 0.12;
    const innerStart = rootOffset + outerLen * 0.35;
    const innerLen = reach - outerLen * 0.35;

    mesh.material('accent');
    mesh.bevelBox(outerLen, boomH, boomH, {
      at: at(rootOffset + outerLen / 2, carY),
      rotation: turn,
      bevel: Math.min(0.02, boomH * 0.08),
    });
    // 외통 끝의 띠 — 내통이 빠져나오는 입구.
    mesh.material('steel');
    mesh.box(0.05, boomH + 0.02, boomH + 0.02, {
      at: at(rootOffset + outerLen - 0.025, carY),
      rotation: turn,
    });
    mesh.material('housing');
    mesh.bevelBox(innerLen, boomH * 0.76, boomH * 0.76, {
      at: at(innerStart + innerLen / 2, carY),
      rotation: turn,
      bevel: Math.min(0.015, boomH * 0.06),
    });
    // 케이블 덕트 — 외통 윗면을 따라 헤드로 간다.
    mesh.material('rubber');
    mesh.box(outerLen * 0.9, 0.05, boomH * 0.4, {
      at: at(rootOffset + outerLen * 0.5, carY + boomH / 2 + 0.025, -boomH * 0.15),
      rotation: turn,
    });

    // 뒤쪽 균형추 — 붐이 길수록 커진다. 없으면 컬럼이 앞으로 넘어질 물건으로 읽힌다.
    // 판을 겹쳐 쌓은 꼴이라 무게추로 읽힌다.
    const cwLen = Math.min(0.9, boomLength * 0.26);
    const cwAlong = -rootOffset - Math.min(0.45, boomLength * 0.13);
    mesh.material('steel');
    mesh.bevelBox(cwLen, boomH * 1.1, boomH * 1.3, {
      at: at(cwAlong, carY),
      rotation: turn,
      bevel: 0.02,
    });
    mesh.material('accent');
    mesh.box(cwLen + 0.28, boomH * 0.6, boomH * 0.6, {
      at: at(cwAlong + 0.16, carY),
      rotation: turn,
    });
    mesh.material('rubber');
    for (const k of [-0.25, 0, 0.25]) {
      mesh.box(0.012, boomH * 1.12, boomH * 1.32, {
        at: at(cwAlong + k * cwLen, carY),
        rotation: turn,
      });
    }

    // 헤드 — 붐 끝의 크로스 슬라이드 · 와이어 피더와 그 위의 릴 · 플럭스 호퍼.
    const tipAlong = rootOffset + reach;
    mesh.material('steel');
    mesh.box(0.04, boomH * 0.9, boomH * 0.9, {
      at: at(tipAlong - 0.02, carY),
      rotation: turn,
    });
    mesh.material('housing');
    mesh.bevelBox(0.3, 0.3, 0.32, {
      at: at(tipAlong + 0.13, carY),
      rotation: turn,
      bevel: 0.02,
    });
    mesh.material('chrome');
    for (const lat of [0.1, -0.1]) {
      mesh.box(0.34, 0.025, 0.025, {
        at: at(tipAlong + 0.13, carY - 0.16, lat),
        rotation: turn,
      });
    }
    mesh.material('steel');
    mesh.cylinder(0.05, 0.05, 0.14, {
      at: at(tipAlong + 0.13, carY + 0.12, -0.2),
      rotation: lateralAxis,
      segments: 10,
    });

    // 와이어 피더 + 릴. 릴은 옆방향 축의 스풀 — 검은 플랜지 둘 사이에 와이어가 감겼다.
    const reelAlong = tipAlong - 0.3;
    const reelY = carY + boomH * 0.6 + 0.24;
    mesh.material('housing');
    mesh.box(0.2, reelY - 0.06 - (carY + boomH * 0.38), 0.14, {
      at: at(reelAlong, (reelY - 0.06 + carY + boomH * 0.38) / 2, -0.1),
      rotation: turn,
    });
    mesh.material('metal');
    mesh.cylinder(0.19, 0.19, 0.1, {
      at: at(reelAlong, reelY),
      rotation: lateralAxis,
      segments: 16,
    });
    mesh.material('rubber');
    for (const lat of [0.057, -0.057]) {
      mesh.cylinder(0.24, 0.24, 0.014, {
        at: at(reelAlong, reelY, lat),
        rotation: lateralAxis,
        segments: 16,
      });
    }
    mesh.material('chrome');
    mesh.cylinder(0.03, 0.03, 0.2, {
      at: at(reelAlong, reelY, -0.05),
      rotation: lateralAxis,
      segments: 8,
    });

    // 플럭스 호퍼 — SAW 장치를 다른 매니퓰레이터와 갈라 보이게 하는 부분이다. 원뿔 깔때기 위에
    // 원통 몸통과 뚜껑을 얹은 회전체다.
    const hopperBase = carY + 0.15;
    const hopperAlong = tipAlong + 0.12;
    mesh.material('housing');
    mesh.lathe(
      [
        [0, hopperBase],
        [0.05, hopperBase],
        [0.19, hopperBase + 0.17],
        [0.19, hopperBase + 0.31],
        [0.2, hopperBase + 0.31],
        [0.2, hopperBase + 0.34],
        [0, hopperBase + 0.34],
      ],
      {at: at(hopperAlong, 0), segments: 14, crease: 30}
    );
    // 호퍼 → 토치로 내려가는 플럭스 관.
    mesh.material('rubber');
    mesh.cylinderBetween(
      at(hopperAlong, hopperBase),
      at(tipAlong + 0.03, carY - 0.34, 0.04),
      0.018,
      {segments: 6}
    );

    // 토치는 공용 엔드 이펙터를 그대로 쓴다. 옆방향(lateral)은 붐 방향이라,
    // 자세는 {x: π}(아래 보기) 뒤에 {y: slew}(선회)를 얹으면 그대로 맞는다.
    appendEndEffector(mesh, 'welder', {
      at: at(tipAlong, carY - 0.15),
      forward: [0, -1, 0],
      lateral: dir,
      rotation: {x: Math.PI, y: slew},
      scale: 1.4,
    });

    // 조작 펜던트 — 헤드 밑에서 케이블로 늘어진다. 토치 끝보다 높게 둔다.
    const pendantAlong = tipAlong + 0.2;
    const pendantLat = 0.11;
    const pendantTop = carY - 0.3;
    mesh.material('rubber');
    mesh.cylinder(0.008, 0.008, 0.15, {
      at: at(pendantAlong, carY - 0.225, pendantLat),
      segments: 6,
    });
    mesh.material('housing');
    mesh.box(0.08, 0.16, 0.05, {
      at: at(pendantAlong, pendantTop - 0.08, pendantLat),
      rotation: turn,
    });
    mesh.material('signal');
    mesh.box(0.03, 0.02, 0.03, {
      at: at(pendantAlong, pendantTop + 0.008, pendantLat),
      rotation: turn,
    });
    mesh.material('led');
    mesh.box(0.012, 0.012, 0.054, {
      at: at(pendantAlong + 0.04, pendantTop - 0.04, pendantLat),
      rotation: turn,
    });

    return mesh.finish();
  },
};

export default weldingColumnBoom;
