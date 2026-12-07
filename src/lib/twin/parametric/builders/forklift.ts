import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {PATROL_PARAMS, bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 카운터밸런스 지게차.
 *
 * 진행 방향 +X · 폭 Z · 바닥 y = 0 의 차량 규약(agv-cart 와 같다)을 따르고,
 * 마스트와 포크를 앞(+X)에 몰아 두어 진행도를 걸었을 때 앞이 어느 쪽인지
 * 지오메트리만으로 읽힌다. 치수는 전장 하나로 전부 비례시킨다 — 지게차는
 * 등급(1.5 t · 2.5 t …)이 곧 크기라, 폭·바퀴·운전석을 따로 노출하면 실물에
 * 없는 조합이 만들어진다. 마스트 높이만 독립인데, 같은 차체에 마스트만 높은
 * 사양이 실제로 팔린다.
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
    const hoodY = 0.78 * s;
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

    const mesh = new MeshBuilder();

    // 차체 — 뒤쪽이 무거운 카운터웨이트, 앞쪽이 낮은 발판. 이 비대칭이 지게차의
    // 옆모습 전부다.
    mesh.material('accent');
    mesh.box(length * 0.62, hoodY - deckY, width * 0.92, {
      at: [-hx * 0.18, (deckY + hoodY) / 2, 0],
    });
    mesh.material('frame');
    mesh.box(length * 0.3, hoodY - deckY + 0.12 * s, width * 0.96, {
      at: [-hx + length * 0.15, (deckY + hoodY) / 2 + 0.06 * s, 0],
    });
    // 앞쪽 발판(운전자가 올라서는 자리)은 차체보다 낮다.
    mesh.material('metal');
    mesh.box(length * 0.34, 0.06 * s, width * 0.8, {
      at: [hx * 0.55, deckY + 0.03 * s, 0],
    });

    // 좌석과 등받이. 사람 없이도 "탑승형"이라는 것이 읽혀야 도보 운반차와
    // 구별된다.
    mesh.material('rubber');
    mesh.box(0.34 * s, 0.08 * s, 0.42 * s, {at: [-hx * 0.05, hoodY + 0.04 * s, 0]});
    mesh.box(0.09 * s, 0.4 * s, 0.42 * s, {
      at: [-hx * 0.05 - 0.21 * s, hoodY + 0.24 * s, 0],
    });
    // 스티어링 칼럼.
    mesh.material('metal');
    mesh.cylinder(0.03 * s, 0.03 * s, 0.36 * s, {
      at: [hx * 0.42, hoodY + 0.1 * s, 0],
      rotation: {z: 0.3},
      segments: 8,
    });

    // 헤드 가드 — 기둥 넷 + 지붕 슬랫. 슬랫 사이가 비어야 가드로 읽히고,
    // 판으로 덮으면 캐빈 트럭처럼 보인다.
    const postX = [hx * 0.5, -hx * 0.62];
    const postZ = hz - 0.08 * s;
    mesh.material('frame');
    for (const x of postX) {
      for (const z of [postZ, -postZ]) {
        mesh.box(0.07 * s, guardY - hoodY, 0.07 * s, {
          at: [x, (hoodY + guardY) / 2, z],
        });
      }
    }
    const roofLen = postX[0] - postX[1] + 0.2 * s;
    const roofX = (postX[0] + postX[1]) / 2;
    for (const z of [postZ, -postZ]) {
      mesh.box(roofLen, 0.05 * s, 0.08 * s, {at: [roofX, guardY, z]});
    }
    for (let i = 0; i < 4; i++) {
      const x = roofX - roofLen / 2 + 0.1 * s + (i * (roofLen - 0.2 * s)) / 3;
      mesh.box(0.06 * s, 0.045 * s, postZ * 2, {at: [x, guardY, 0]});
    }

    // 마스트 — 고정 레일 한 쌍 + 상하 크로스 멤버. 캐리지가 이 사이를 탄다.
    const railZ = 0.32 * s;
    mesh.material('metal');
    for (const z of [railZ, -railZ]) {
      mesh.box(0.09 * s, mastHeight, 0.13 * s, {
        at: [mastX, mastHeight / 2, z],
      });
    }
    for (const y of [0.18 * s, mastHeight - 0.1 * s]) {
      mesh.box(0.07 * s, 0.09 * s, railZ * 2, {at: [mastX, y, 0]});
    }
    // 틸트 실린더 — 마스트가 차체에 붙어 있다는 것을 보여 주는 유일한 파트다.
    for (const z of [railZ * 0.7, -railZ * 0.7]) {
      mesh.cylinder(0.035 * s, 0.045 * s, 0.5 * s, {
        at: [mastX - 0.28 * s, hoodY * 0.72, z],
        rotation: {z: Math.PI / 2 + 0.35},
        segments: 10,
      });
    }

    // 캐리지 + 백레스트 + 포크 두 갈래. 여기부터가 fork 행정을 따라 오르내린다.
    mesh.material('metal');
    mesh.box(0.06 * s, 0.42 * s, railZ * 2 + 0.1 * s, {
      at: [mastX + 0.08 * s, forkY + 0.24 * s, 0],
    });
    mesh.material('frame');
    for (let i = 0; i < 3; i++) {
      mesh.box(0.05 * s, 0.06 * s, railZ * 2, {
        at: [mastX + 0.06 * s, forkY + 0.42 * s + i * 0.16 * s, 0],
      });
    }
    const tineZ = 0.28 * s;
    mesh.material('metal');
    for (const z of [tineZ, -tineZ]) {
      // 수직 힐(캐리지에 걸리는 부분)과 수평 블레이드.
      mesh.box(0.05 * s, 0.4 * s, 0.16 * s, {
        at: [mastX + 0.13 * s, forkY + 0.2 * s, z],
      });
      mesh.box(forkLen, bladeT, 0.16 * s, {
        at: [mastX + 0.13 * s + forkLen / 2, forkY + bladeT / 2, z],
      });
    }

    // 바퀴 — 앞(구동)이 크고 뒤(조향)가 작으며 뒤는 안쪽으로 모인다. 지게차가
    // 제자리에서 도는 이유가 이 배치라, 위에서 봤을 때 드러나야 한다.
    const driveX = hx * 0.55;
    const steerX = -hx * 0.7;
    mesh.material('rubber');
    for (const z of [hz - wheelW / 2, -(hz - wheelW / 2)]) {
      mesh.cylinder(driveR, driveR, wheelW, {
        at: [driveX, driveR, z],
        rotation: {x: Math.PI / 2},
        segments: 16,
      });
    }
    for (const z of [hz * 0.45, -hz * 0.45]) {
      mesh.cylinder(steerR, steerR, wheelW * 0.85, {
        at: [steerX, steerR, z],
        rotation: {x: Math.PI / 2},
        segments: 14,
      });
    }
    mesh.material('metal');
    for (const z of [hz - wheelW / 2, -(hz - wheelW / 2)]) {
      mesh.cylinder(driveR * 0.45, driveR * 0.45, wheelW + 0.02 * s, {
        at: [driveX, driveR, z],
        rotation: {x: Math.PI / 2},
        segments: 10,
      });
    }

    // 후면 경고 띠와 비콘.
    mesh.material('warning');
    mesh.box(0.02 * s, 0.14 * s, width * 0.9, {
      at: [-hx - 0.01 * s, hoodY * 0.6, 0],
    });
    if (beacon) {
      mesh.material('metal');
      mesh.cylinder(0.05 * s, 0.05 * s, 0.03 * s, {
        at: [roofX, guardY + 0.04 * s, 0],
        segments: 10,
      });
      mesh.material('warning');
      mesh.cylinder(0.045 * s, 0.05 * s, 0.09 * s, {
        at: [roofX, guardY + 0.1 * s, 0],
        segments: 12,
      });
    }

    return mesh.finish();
  },
};

export default forklift;
