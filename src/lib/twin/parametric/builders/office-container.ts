import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 현장 사무실 컨테이너. 짙은 강철 골조(모서리 기둥 · 상하 레일) 안에 골판 리브가 진 밝은 판 벽이 서고, 알루미늄
 * 창틀 · 강철문 · 문 위 차양 · 끝벽의 에어컨 실외기가 붙는다.
 *
 * shipping-container 와 달리 **규격이 아니라 치수를 연다** — 현장 사무동은
 * 모듈을 이어 붙여 쓰는 물건이라 길이·폭이 실제로 달라지고, 창과 문의 배치가
 * 그에 따라간다. 2층으로 쌓으면 외부 계단이 함께 생긴다(안 그리면 2층에
 * 올라갈 방법이 없는 건물이 된다).
 */
const officeContainer: ParametricBuilder = {
  id: 'office-container',
  nameKey: 'officeContainer',
  category: 'infrastructure',
  tags: ['office', 'container', 'cabin', 'site', 'modular'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 6,
      min: 3,
      max: 12,
      step: 0.5,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 2.4,
      min: 2,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    stack: {kind: 'integer', labelKey: 'stack', default: 1, min: 1, max: 2},
    window: {kind: 'boolean', labelKey: 'window', default: true},
  },
  build(params: ParamValues) {
    const length = num(params.length, 6);
    const width = num(params.width, 2.4);
    const stack = Math.min(2, int(params.stack, 1));
    const withWindow = bool(params.window, true);

    const hx = length / 2;
    const hz = width / 2;
    const floorH = 2.6;
    const cornerT = 0.12;
    const railH = 0.12;

    const mesh = new MeshBuilder();

    // 창 · 문 배치 — 앞면(+Z). 리브가 창과 문을 피해 가야 하므로 먼저 정한다.
    const doorW = 0.9;
    const doorX = hx - doorW * 0.8;
    const windowW = 1.1;
    const windows = withWindow ? Math.max(1, Math.round((length - 1.6) / 1.6)) : 0;
    const windowXs = Array.from(
      {length: windows},
      (_, i) => -hx + 0.7 + (i * (length - 2.6)) / Math.max(1, windows - 1)
    );
    const backWindowX = -hx * 0.4;
    const blocked = (x: number, front: boolean) =>
      front
        ? Math.abs(x - doorX) < doorW / 2 + 0.12 ||
          windowXs.some(w => Math.abs(x - w) < windowW / 2 + 0.1)
        : withWindow && Math.abs(x - backWindowX) < 0.5;

    for (let level = 0; level < stack; level++) {
      const y0 = level * floorH;
      const wallY0 = y0 + railH;
      const wallY1 = y0 + floorH - railH;

      // 벽 판 — 모서리 기둥 · 상하 레일 안쪽으로 1 cm 들인다. 같은 면에 두면 기둥과 판이 깊이값을 다툰다.
      mesh.material('housing');
      mesh.box(length - 0.02, wallY1 - wallY0, width - 0.02, {
        at: [0, (wallY0 + wallY1) / 2, 0],
      });
      // 골판 리브 — 긴 벽의 세로 주름. 창 · 문 자리는 비운다.
      const ribs = Math.min(30, Math.max(4, Math.round(length / 0.4)));
      for (let i = 1; i < ribs; i++) {
        const x = -hx + (length * i) / ribs;
        for (const sz of [1, -1]) {
          if (blocked(x, sz > 0)) {
            continue;
          }
          mesh.box(0.06, wallY1 - wallY0 - 0.13, 0.02, {
            at: [x, (wallY0 + wallY1 - 0.11) / 2, sz * (hz - 0.002)],
          });
        }
      }

      // 골조 — 모서리 기둥과 상 · 하 레일. 컨테이너를 상자가 아니라 짜인 틀로 읽게 하는 짙은 선이다.
      mesh.material('steel');
      for (const sx of [1, -1]) {
        for (const sz of [1, -1]) {
          mesh.box(cornerT, floorH, cornerT, {
            at: [sx * (hx - cornerT / 2), y0 + floorH / 2, sz * (hz - cornerT / 2)],
          });
        }
      }
      for (const y of [y0 + railH / 2, y0 + floorH - railH / 2]) {
        for (const sz of [1, -1]) {
          mesh.box(length - cornerT * 2, railH, 0.08, {at: [0, y, sz * (hz - 0.04)]});
        }
        for (const sx of [1, -1]) {
          mesh.box(0.08, railH, width - cornerT * 2, {at: [sx * (hx - 0.04), y, 0]});
        }
      }
      // 처마 띠 — 위 레일 바로 밑의 브랜드색 줄.
      mesh.material('accent');
      for (const sz of [1, -1]) {
        mesh.box(length - cornerT * 2, 0.1, 0.012, {
          at: [0, y0 + floorH - railH - 0.05, sz * (hz - 0.004)],
        });
      }

      // 출입문 — 한쪽 끝(+X 쪽 앞면)에 하나. 문틀 · 문짝 · 손잡이 · 문 위 차양.
      const doorTop = y0 + railH + 2.05;
      const face = hz;
      mesh.material('steel');
      for (const side of [-1, 1]) {
        mesh.box(0.05, 2.05, 0.04, {
          at: [doorX + side * (doorW / 2 + 0.025), y0 + railH + 1.025, face + 0.02],
        });
      }
      mesh.box(doorW + 0.1, 0.05, 0.04, {at: [doorX, doorTop + 0.025, face + 0.02]});
      mesh.material('metal');
      mesh.box(doorW, 2.04, 0.03, {at: [doorX, y0 + railH + 1.02, face + 0.015]});
      // 문짝의 위아래 판 나눔 — 강철문 특유의 두 판.
      mesh.box(doorW - 0.1, 0.03, 0.01, {at: [doorX, y0 + railH + 1.2, face + 0.034]});
      mesh.material('chrome');
      mesh.box(0.03, 0.14, 0.04, {
        at: [doorX - doorW / 2 + 0.1, y0 + railH + 1.0, face + 0.045],
      });
      mesh.material('steel');
      // 문 위 물끊기 차양. 발자국이 벽선에서 크게 나가지 않게 얕게 낸다.
      mesh.box(doorW + 0.3, 0.04, 0.12, {at: [doorX, doorTop + 0.12, face + 0.06]});
      if (level === 0) {
        // 문 앞 발판 — 컨테이너 바닥은 지면보다 레일 높이만큼 높다.
        mesh.box(doorW + 0.2, 0.1, 0.12, {at: [doorX, 0.05, face + 0.06]});
      }

      // 창 — 앞면에 균등 배치. 사무동임을 보여 주는 유일한 단서라 넓게 잡는다. 알루미늄 틀 · 미서기 문틀 ·
      // 창대가 있어야 판에 붙은 유리 조각이 아니라 창으로 읽힌다.
      const glassY = y0 + 1.55;
      for (const x of windowXs) {
        mesh.material('glass');
        mesh.box(windowW, 0.9, 0.04, {at: [x, glassY, face + 0.01]});
        mesh.material('metal');
        for (const side of [-1, 1]) {
          mesh.box(0.04, 0.98, 0.05, {
            at: [x + side * (windowW / 2 + 0.02), glassY, face + 0.015],
          });
        }
        mesh.box(windowW + 0.08, 0.04, 0.05, {at: [x, glassY + 0.47, face + 0.015]});
        mesh.box(0.03, 0.9, 0.05, {at: [x, glassY, face + 0.02]});
        mesh.box(windowW + 0.14, 0.05, 0.08, {at: [x, glassY - 0.475, face + 0.03]});
      }
      if (withWindow) {
        // 뒷면에도 작은 창 하나.
        mesh.material('glass');
        mesh.box(0.8, 0.7, 0.04, {at: [backWindowX, y0 + 1.6, -face - 0.01]});
        mesh.material('metal');
        mesh.box(0.88, 0.05, 0.07, {at: [backWindowX, y0 + 1.22, -face - 0.025]});
        mesh.box(0.88, 0.04, 0.05, {at: [backWindowX, y0 + 1.97, -face - 0.015]});
      }
    }

    // 지붕 — 맨 위에만. 레일 위로 판을 조금 내밀고, 둘레에 물끊기 테를 두른다.
    const roofY = stack * floorH;
    mesh.material('metal');
    mesh.box(length + 0.12, 0.05, width + 0.12, {at: [0, roofY + 0.025, 0]});
    mesh.material('steel');
    for (const sz of [1, -1]) {
      mesh.box(length + 0.12, 0.03, 0.03, {at: [0, roofY + 0.065, sz * (hz + 0.045)]});
    }

    // 에어컨 실외기 — 뒤 끝벽(−X)에 받침 브래킷으로 건다. 현장 사무동을 창고와 가르는 가장 흔한 단서다.
    // 깊이는 길이에 묶어 짧은 동에서도 발자국이 크게 늘지 않게 한다.
    const acD = Math.min(0.24, 0.06 + length * 0.03);
    const acW = Math.min(0.8, width * 0.36);
    const acH = 0.55;
    const acX = -hx - acD / 2;
    const acY = 0.75;
    mesh.material('housing');
    mesh.bevelBox(acD, acH, acW, {at: [acX, acY + acH / 2, hz * 0.3], bevel: 0.015});
    mesh.material('steel');
    mesh.cylinder(acH * 0.36, acH * 0.36, 0.01, {
      at: [acX - acD / 2 - 0.004, acY + acH / 2, hz * 0.3 + acW * 0.1],
      rotation: {z: Math.PI / 2},
      segments: 16,
    });
    for (const sz of [-1, 1]) {
      mesh.box(acD + 0.02, 0.04, 0.04, {
        at: [acX + 0.01, acY - 0.02, hz * 0.3 + sz * acW * 0.35],
      });
    }
    // 냉매 배관 — 실외기에서 벽으로 들어간다.
    mesh.material('rubber');
    mesh.box(0.05, 0.3, 0.05, {
      at: [-hx - 0.03, acY + acH + 0.15, hz * 0.3 - acW * 0.3],
    });

    if (stack === 2) {
      // 외부 계단과 2층 통로 — 없으면 올라갈 방법이 없는 건물이 된다. 통로는 앞면(+Z)을 따라 붙고, 계단은
      // 통로 끝에서 −X 로 내려간다.
      const stairW = 0.9;
      const stairZ = hz + stairW / 2 + 0.05;
      const walkX0 = hx - length * 0.5;
      const steps = 10;
      const run = 0.26;
      const stairX0 = walkX0 - 0.15 - (steps - 1) * run - run / 2;
      const tube = 0.022;

      // 통로 데크와 받침 기둥.
      mesh.material('metal');
      mesh.box(length * 0.5, 0.08, stairW, {
        at: [hx - length * 0.25, floorH - 0.04, stairZ],
      });
      mesh.material('steel');
      for (const x of [walkX0 + 0.06, hx - 0.06]) {
        mesh.box(0.08, floorH - 0.08, 0.08, {
          at: [x, (floorH - 0.08) / 2, stairZ + stairW / 2 - 0.04],
        });
      }
      // 계단 — 옆판 둘과 디딤판.
      const rise = floorH;
      for (const sz of [stairZ + stairW / 2, stairZ - stairW / 2]) {
        // 밑동이 바닥 아래로 내려가지 않게 판 깊이만큼 띄워 시작한다.
        mesh.beam([stairX0 + 0.1, 0.14, sz], [walkX0, floorH - 0.1, sz], 0.03, {
          depth: 0.16,
        });
      }
      mesh.material('metal');
      for (let i = 0; i < steps; i++) {
        const t = (i + 1) / steps;
        mesh.box(0.26, 0.04, stairW, {
          at: [
            walkX0 - 0.15 - i * run,
            floorH * (1 - t) + floorH / steps - 0.02,
            stairZ,
          ],
        });
      }
      // 난간 — 노란 강관. 바깥쪽 한 줄은 통로를 따라 수평, 계단을 따라 기운다.
      mesh.material('warning');
      const outerZ = stairZ + stairW / 2;
      const railY = floorH + 1.0;
      mesh.cylinder(tube, tube, length * 0.5, {
        at: [hx - length * 0.25, railY, outerZ],
        rotation: {z: Math.PI / 2},
        segments: 8,
      });
      for (let i = 0; i < 3; i++) {
        mesh.cylinder(tube * 0.9, tube * 0.9, 1, {
          at: [hx - length * 0.1 - i * length * 0.18, floorH + 0.5, outerZ],
          segments: 8,
          caps: false,
        });
      }
      for (const sz of [outerZ, stairZ - stairW / 2]) {
        mesh.cylinderBetween(
          [stairX0 + 0.1, 1.0 + rise * 0.04, sz],
          [walkX0, railY, sz],
          tube,
          {
            segments: 8,
          }
        );
        mesh.cylinder(tube * 0.9, tube * 0.9, 1, {
          at: [stairX0 + 0.1, 0.5 + rise * 0.04, sz],
          segments: 8,
          caps: false,
        });
      }
    }

    return mesh.finish();
  },
};

export default officeContainer;
