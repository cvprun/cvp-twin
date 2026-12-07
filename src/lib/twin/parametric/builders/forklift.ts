import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {PATROL_PARAMS, bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * Z 축 바퀴 하나 — 어깨를 굴린 고무 타이어(회전체)와 그 안으로 들어간 접시꼴 림.
 * 원기둥 하나로 두면 타이어 단면이 판처럼 각져 장난감 바퀴로 읽힌다. 림은 타이어
 * 옆면보다 안으로 물러나 있어, 비스듬히 볼 때 타이어 두께가 드러난다.
 */
function wheel(
  mesh: MeshBuilder,
  at: Vec3,
  radius: number,
  width: number,
  segments: number
): void {
  const hw = width / 2;
  const shoulder = Math.min(radius * 0.2, hw * 0.6);
  const rim = radius * 0.62;
  const dish = hw * 0.3;
  const rotation = {x: Math.PI / 2};
  mesh.lathe(
    [
      [rim, -hw],
      [radius - shoulder, -hw],
      [radius, -hw + shoulder],
      [radius, hw - shoulder],
      [radius - shoulder, hw],
      [rim, hw],
    ],
    {at, rotation, segments, crease: 50, material: 'rubber'}
  );
  mesh.lathe(
    [
      [0, -hw + dish * 0.3],
      [rim * 0.4, -hw + dish * 0.3],
      [rim, -hw + dish],
      [rim, hw - dish],
      [rim * 0.4, hw - dish * 0.3],
      [0, hw - dish * 0.3],
    ],
    {at, rotation, segments: Math.max(8, segments - 4), crease: 30, material: 'metal'}
  );
}

/**
 * 카운터밸런스 지게차.
 *
 * 진행 방향 +X · 폭 Z · 바닥 y = 0 의 차량 규약(agv-cart 와 같다)을 따르고,
 * 마스트와 포크를 앞(+X)에 몰아 두어 진행도를 걸었을 때 앞이 어느 쪽인지
 * 지오메트리만으로 읽힌다. 치수는 전장 하나로 전부 비례시킨다 — 지게차는
 * 등급(1.5 t · 2.5 t …)이 곧 크기라, 폭·바퀴·운전석을 따로 노출하면 실물에
 * 없는 조합이 만들어진다. 마스트 높이만 독립인데, 같은 차체에 마스트만 높은
 * 사양이 실제로 팔린다.
 *
 * 모습은 노란 차체 · 짙은 강철 평형추와 오버헤드 가드 · C 형강 마스트다. 평형추가
 * 차체보다 높이 솟고 뒤가 둥글게 깎인 것, 가드 앞기둥이 뒤로 기운 것, 마스트 가운데의
 * 리프트 실린더와 체인이 "지게차" 를 상자 더미와 가르는 실루엣이다.
 */
const forklift: ParametricBuilder = {
  id: 'forklift',
  nameKey: 'forklift',
  category: 'vehicle',
  tags: ['forklift', 'lift-truck', 'logistics', 'transport', 'pallet'],
  anim: [
    {name: 'position', kind: 'travel'},
    {name: 'fork', kind: 'lift'},
  ],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 2.4,
      min: 1.6,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    mastHeight: {
      kind: 'number',
      labelKey: 'mastHeight',
      default: 3,
      min: 2,
      max: 6,
      step: 0.1,
      unit: 'm',
    },
    fork: {
      kind: 'number',
      labelKey: 'fork',
      default: 0,
      min: 0,
      max: 1,
      step: 0.01,
    },
    beacon: {kind: 'boolean', labelKey: 'beacon', default: true},
    // 바인딩이 없을 때 스스로 오간다. 값이 오면 물러난다.
    ...PATROL_PARAMS,
  },
  build(params: ParamValues) {
    const length = num(params.length, 2.4);
    const mastHeight = num(params.mastHeight, 3);
    const fork = Math.min(1, Math.max(0, num(params.fork, 0)));
    const beacon = bool(params.beacon, true);

    // 2.4 m 급을 1 로 두고 전부 비례시킨다.
    const s = length / 2.4;
    const width = 1.2 * s;
    const hx = length / 2;
    const hz = width / 2;

    const driveR = 0.26 * s;
    const steerR = 0.19 * s;
    const wheelW = 0.18 * s;
    const deckY = 0.2 * s;
    const hoodY = 0.74 * s;
    const guardY = 2.1 * s;

    const mastX = hx + 0.1 * s;
    const forkLen = 1.15 * s;
    const bladeT = 0.045 * s;
    // 포크가 완전히 내려온 자세가 기본이다 — 바닥에서 블레이드 두께만큼만 뜬다.
    const forkLow = 0.02 * s;
    // 마스트 꼭대기에 캐리지와 백레스트가 들어갈 자리(0.77 s)를 남긴다. 이 여유가
    // 없으면 최고 행정에서 백레스트가 마스트 위로 솟아, 마스트에 매달린 물건이
    // 아니라 허공에 뜬 판으로 보인다. 마스트가 낮으면 행정이 0 으로 접히는데,
    // 그때도 포크는 바닥 자세를 지킨다.
    const forkHigh = Math.max(forkLow, mastHeight - 0.85 * s);
    const forkY = forkLow + fork * (forkHigh - forkLow);

    const driveX = hx * 0.55;
    const steerX = -hx * 0.7;
    const driveZ = hz - wheelW / 2;

    const mesh = new MeshBuilder();

    // ── 차체 ──────────────────────────────────────────────
    // 하부 섀시. 바퀴 사이를 채워 차체가 바퀴 위에 얹힌 것이 아니라 축을 품은 것으로
    // 읽힌다.
    mesh.material('steel');
    mesh.box(1.9 * s, 0.24 * s, 0.8 * s, {at: [0.04 * s, 0.24 * s, 0]});
    // 마스트 받침 — 마스트가 차체에 매달린 자리다.
    mesh.box(mastX - 0.04 * s - 0.96 * s, 0.24 * s, 0.76 * s, {
      at: [(mastX - 0.04 * s + 0.96 * s) / 2, 0.36 * s, 0],
    });

    // 평형추 — 뒤가 둥글게 깎이고 차체보다 높이 솟는다. 볼록 단면을 Z 로 압출한다.
    mesh.extrude(
      [
        [-hx + 0.07 * s, 0.16 * s],
        [-0.6 * s, 0.16 * s],
        [-0.6 * s, 1.0 * s],
        [-0.98 * s, 1.0 * s],
        [-hx + 0.08 * s, 0.92 * s],
        [-hx, 0.76 * s],
        [-hx, 0.28 * s],
      ],
      1.04 * s
    );

    // 본체 — 노란 판금. 모서리를 깎아 빛이 한 줄 맺히게 한다.
    mesh.material('warning');
    mesh.bevelBox(1.6 * s, hoodY - deckY, 1.0 * s, {
      at: [0.18 * s, (deckY + hoodY) / 2, 0],
      bevel: 0.04 * s,
    });
    // 배터리 후드(좌석이 얹히는 뚜껑)와 계기 카울. 본체와 따로 두어 이음매가 진다.
    mesh.bevelBox(0.8 * s, 0.12 * s, 0.88 * s, {
      at: [-0.2 * s, hoodY + 0.06 * s, 0],
      bevel: 0.03 * s,
    });
    mesh.bevelBox(0.26 * s, 0.3 * s, 0.88 * s, {
      at: [0.73 * s, hoodY + 0.15 * s, 0],
      bevel: 0.04 * s,
    });

    // 앞바퀴 펜더 — 타이어 위를 덮는 반원 띠.
    mesh.material('steel');
    for (const z of [driveZ, -driveZ]) {
      mesh.arcBand(driveR + 0.02 * s, driveR + 0.05 * s, wheelW + 0.02 * s, 180, {
        at: [driveX, driveR, z],
        rotation: {x: -Math.PI / 2},
        segments: 8,
      });
    }

    // 운전석 바닥 매트 · 좌석 · 등받이.
    mesh.material('rubber');
    mesh.box(0.4 * s, 0.015 * s, 0.84 * s, {at: [0.4 * s, hoodY + 0.0075 * s, 0]});
    mesh.bevelBox(0.4 * s, 0.09 * s, 0.46 * s, {
      at: [-0.2 * s, hoodY + 0.165 * s, 0],
      bevel: 0.03 * s,
    });
    mesh.bevelBox(0.09 * s, 0.42 * s, 0.46 * s, {
      at: [-0.43 * s, hoodY + 0.42 * s, 0],
      rotation: {z: 0.12},
      bevel: 0.03 * s,
    });
    // 스티어링 — 카울에서 뒤로 기운 칼럼과 핸들 고리.
    const wheelHub: Vec3 = [0.5 * s, hoodY + 0.44 * s, 0];
    mesh.cylinderBetween([0.66 * s, hoodY + 0.26 * s, 0], wheelHub, 0.025 * s, {
      segments: 8,
    });
    mesh.torus(0.15 * s, 0.016 * s, {
      at: wheelHub,
      rotation: {z: Math.PI / 4},
      segments: 14,
      tubeSegments: 5,
    });
    // 유압 레버 셋 — 카울 위에 나란히 선다.
    for (let i = 0; i < 3; i++) {
      mesh.box(0.035 * s, 0.035 * s, 0.035 * s, {
        at: [0.74 * s, hoodY + 0.45 * s, (0.12 + i * 0.07) * s],
      });
    }
    mesh.material('chrome');
    for (let i = 0; i < 3; i++) {
      const z = (0.12 + i * 0.07) * s;
      mesh.cylinderBetween(
        [0.74 * s, hoodY + 0.3 * s, z],
        [0.74 * s, hoodY + 0.44 * s, z],
        0.008 * s,
        {
          segments: 6,
          caps: false,
        }
      );
    }
    // 후드 손잡이.
    mesh.box(0.02 * s, 0.02 * s, 0.24 * s, {at: [0.21 * s, hoodY + 0.08 * s, 0]});

    // 후미등과 견인 핀 자리.
    mesh.material('signal');
    for (const z of [0.38 * s, -0.38 * s]) {
      mesh.box(0.012 * s, 0.07 * s, 0.1 * s, {at: [-hx - 0.004 * s, 0.68 * s, z]});
    }
    mesh.material('rubber');
    mesh.box(0.012 * s, 0.1 * s, 0.2 * s, {at: [-hx - 0.004 * s, 0.42 * s, 0]});

    // ── 오버헤드 가드 ─────────────────────────────────────
    // 앞기둥은 카울에서 뒤로 기울고 뒷기둥은 평형추 위에 곧게 선다. 지붕은 틀 + 슬랫 —
    // 슬랫 사이가 비어야 가드로 읽히고, 판으로 덮으면 캐빈 트럭처럼 보인다.
    const postZ = hz - 0.12 * s;
    const roofFront = 0.66 * s;
    const roofRear = -0.86 * s;
    const railH = 0.05 * s;
    mesh.material('steel');
    for (const z of [postZ, -postZ]) {
      mesh.beam(
        [0.84 * s, hoodY + 0.2 * s, z],
        [roofFront - 0.03 * s, guardY, z],
        0.065 * s
      );
      mesh.beam(
        [roofRear + 0.06 * s, 0.98 * s, z],
        [roofRear + 0.06 * s, guardY, z],
        0.07 * s
      );
      mesh.box(roofFront - roofRear, railH, 0.07 * s, {
        at: [(roofFront + roofRear) / 2, guardY, z],
      });
    }
    for (const x of [roofFront - 0.03 * s, roofRear + 0.03 * s]) {
      mesh.box(0.06 * s, railH, postZ * 2, {at: [x, guardY, 0]});
    }
    for (let i = 0; i < 5; i++) {
      const x = roofRear + 0.18 * s + (i * (roofFront - roofRear - 0.36 * s)) / 4;
      mesh.box(0.05 * s, railH * 0.8, postZ * 2, {at: [x, guardY, 0]});
    }
    // 앞 작업등 — 지붕 앞 가로대 밑에 매달린다.
    for (const z of [postZ * 0.7, -postZ * 0.7]) {
      mesh.box(0.08 * s, 0.07 * s, 0.1 * s, {
        at: [roofFront - 0.03 * s, guardY - 0.06 * s, z],
      });
    }
    mesh.material('lamp');
    for (const z of [postZ * 0.7, -postZ * 0.7]) {
      mesh.box(0.006 * s, 0.05 * s, 0.08 * s, {
        at: [roofFront + 0.013 * s, guardY - 0.06 * s, z],
      });
    }

    if (beacon) {
      // 경광등 — 지붕 뒤쪽 위. 돔은 회전체로 둥글게 깎는다.
      const bx = roofRear + 0.22 * s;
      mesh.material('steel');
      mesh.cylinder(0.05 * s, 0.055 * s, 0.03 * s, {
        at: [bx, guardY + 0.04 * s, 0],
        segments: 12,
      });
      mesh.material('warning');
      mesh.lathe(
        [
          [0.045 * s, guardY + 0.055 * s],
          [0.045 * s, guardY + 0.115 * s],
          [0.032 * s, guardY + 0.138 * s],
          [0, guardY + 0.145 * s],
        ],
        {at: [bx, 0, 0], segments: 12}
      );
    }

    // ── 마스트 ────────────────────────────────────────────
    // 고정 레일은 안쪽으로 열린 C 형강 한 쌍. 웨브와 앞뒤 플랜지로 나눠야 레일
    // 사이로 롤러가 타는 홈이 읽힌다.
    const railZ = 0.32 * s;
    mesh.material('steel');
    for (const sign of [1, -1]) {
      mesh.box(0.09 * s, mastHeight, 0.025 * s, {
        at: [mastX, mastHeight / 2, sign * (railZ + 0.0525 * s)],
      });
      for (const dx of [0.035 * s, -0.035 * s]) {
        mesh.box(0.02 * s, mastHeight, 0.11 * s, {
          at: [mastX + dx, mastHeight / 2, sign * railZ],
        });
      }
    }
    for (const y of [0.18 * s, mastHeight * 0.55, mastHeight - 0.06 * s]) {
      mesh.box(0.07 * s, 0.09 * s, railZ * 2, {at: [mastX - 0.01 * s, y, 0]});
    }

    // 틸트 실린더 — 카울에서 마스트로 뻗는다. 마스트가 차체에 붙어 있다는 것을
    // 보여 주는 파트다.
    for (const z of [railZ + 0.06 * s, -(railZ + 0.06 * s)]) {
      mesh.cylinderBetween(
        [0.86 * s, hoodY + 0.12 * s, z],
        [1.06 * s, hoodY + 0.17 * s, z],
        0.04 * s,
        {segments: 10}
      );
    }

    // 리프트 실린더 + 크로스헤드 + 체인. 체인은 고정점에서 크로스헤드 도르래를 넘어
    // 캐리지로 내려간다 — 도르래가 캐리지 위에 있어야 포크를 "매단" 구조가 읽힌다.
    const carriageTop = forkY + 0.45 * s;
    const barrelTop = 0.15 * s + (mastHeight - 0.15 * s) * 0.42;
    const sheaveR = 0.05 * s;
    const sheaveY = Math.min(
      mastHeight - 0.12 * s,
      Math.max(carriageTop + 0.15 * s, barrelTop + 0.12 * s)
    );
    mesh.cylinder(0.045 * s, 0.045 * s, barrelTop - 0.12 * s, {
      at: [mastX, (barrelTop + 0.12 * s) / 2, 0],
      segments: 12,
    });
    mesh.box(0.08 * s, 0.06 * s, 0.34 * s, {
      at: [mastX, sheaveY + sheaveR + 0.03 * s, 0],
    });

    mesh.material('chrome');
    mesh.cylinder(0.025 * s, 0.025 * s, sheaveY - barrelTop + sheaveR, {
      at: [mastX, (sheaveY + sheaveR + barrelTop) / 2, 0],
      segments: 10,
      caps: false,
    });
    for (const z of [railZ + 0.06 * s, -(railZ + 0.06 * s)]) {
      mesh.cylinderBetween(
        [1.06 * s, hoodY + 0.17 * s, z],
        [mastX - 0.05 * s, hoodY + 0.22 * s, z],
        0.02 * s,
        {segments: 8}
      );
    }

    mesh.material('metal');
    const chainZ = 0.12 * s;
    for (const z of [chainZ, -chainZ]) {
      mesh.cylinder(sheaveR, sheaveR, 0.04 * s, {
        at: [mastX, sheaveY, z],
        rotation: {x: Math.PI / 2},
        segments: 10,
      });
      mesh.beam(
        [mastX + sheaveR, carriageTop, z],
        [mastX + sheaveR, sheaveY, z],
        0.018 * s,
        {
          depth: 0.03 * s,
        }
      );
      mesh.beam(
        [mastX - sheaveR, barrelTop - 0.1 * s, z],
        [mastX - sheaveR, sheaveY, z],
        0.018 * s,
        {
          depth: 0.03 * s,
        }
      );
    }

    // ── 캐리지 · 백레스트 · 포크 — 여기부터가 fork 행정을 따라 오르내린다 ──
    mesh.material('steel');
    mesh.box(0.06 * s, 0.42 * s, railZ * 2 + 0.1 * s, {
      at: [mastX + 0.08 * s, forkY + 0.24 * s, 0],
    });
    // 포크가 걸리는 위아래 걸이 바.
    for (const y of [forkY + 0.08 * s, forkY + 0.4 * s]) {
      mesh.box(0.04 * s, 0.06 * s, railZ * 2 + 0.1 * s, {
        at: [mastX + 0.125 * s, y, 0],
      });
    }
    // 백레스트 — 테두리 + 세로 살. 짐이 마스트 쪽으로 넘어오지 않게 막는 격자다.
    const backX = mastX + 0.085 * s;
    const backLow = forkY + 0.45 * s;
    const backTop = forkY + 0.77 * s;
    for (const z of [railZ + 0.03 * s, -(railZ + 0.03 * s)]) {
      mesh.box(0.04 * s, backTop - backLow, 0.04 * s, {
        at: [backX, (backLow + backTop) / 2, z],
      });
    }
    mesh.box(0.04 * s, 0.04 * s, railZ * 2 + 0.1 * s, {
      at: [backX, backTop - 0.02 * s, 0],
    });
    for (let i = 0; i < 4; i++) {
      const z = -railZ * 0.66 + (i * railZ * 1.32) / 3;
      mesh.box(0.025 * s, backTop - backLow, 0.025 * s, {
        at: [backX, (backLow + backTop) / 2, z],
      });
    }

    const tineZ = 0.28 * s;
    const tineW = 0.12 * s;
    const heelX = mastX + 0.13 * s;
    mesh.material('metal');
    for (const z of [tineZ, -tineZ]) {
      // 수직 힐(캐리지에 걸리는 부분) · 걸이 갈고리 · 끝이 얇아지는 블레이드.
      mesh.box(0.05 * s, 0.44 * s, tineW, {at: [heelX, forkY + 0.22 * s, z]});
      mesh.box(0.07 * s, 0.03 * s, tineW, {
        at: [heelX - 0.01 * s, forkY + 0.445 * s, z],
      });
      mesh.extrude(
        [
          [heelX, forkY],
          [heelX + forkLen, forkY],
          [heelX + forkLen, forkY + bladeT * 0.35],
          [heelX + forkLen - 0.2 * s, forkY + bladeT],
          [heelX, forkY + bladeT],
        ],
        tineW,
        {at: [0, 0, z]}
      );
    }

    // ── 바퀴 ──────────────────────────────────────────────
    // 앞(구동)이 크고 뒤(조향)가 작으며 뒤는 안쪽으로 모인다. 지게차가 제자리에서
    // 도는 이유가 이 배치라, 위에서 봤을 때 드러나야 한다.
    for (const z of [driveZ, -driveZ]) {
      wheel(mesh, [driveX, driveR, z], driveR, wheelW, 16);
    }
    for (const z of [hz * 0.45, -hz * 0.45]) {
      wheel(mesh, [steerX, steerR, z], steerR, wheelW * 0.85, 12);
    }

    return mesh.finish();
  },
};

export default forklift;
