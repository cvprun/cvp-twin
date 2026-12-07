import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int} from '@/lib/twin/parametric/builders/shared';

/**
 * IBC 톤 컨테이너(1000 L).
 *
 * 규격품이라 치수를 열지 않고 단수만 고른다. 팔레트 위 강관 케이지 안에 흰
 * 통이 든 것이 이 물건의 전부이고, 그 격자가 없으면 평범한 흰 상자다 — 그래서
 * 정점의 대부분을 격자에 쓴다.
 */
const ibcTote: ParametricBuilder = {
  id: 'ibc-tote',
  nameKey: 'ibcTote',
  category: 'storage',
  tags: ['ibc', 'tote', 'liquid', 'chemical', 'container'],
  params: {
    stack: {kind: 'integer', labelKey: 'stack', default: 1, min: 1, max: 3},
  },
  build(params: ParamValues) {
    const stack = Math.min(3, int(params.stack, 1));

    // 표준 IBC: 1.2 × 1.0 × 1.16 m.
    const w = 1.2;
    const d = 1;
    const h = 1.16;
    const palletH = 0.14;

    const mesh = new MeshBuilder();
    const tube = 0.011;
    const post = 0.034;
    const hx = w / 2 - post / 2;
    const hz = d / 2 - post / 2;

    for (let level = 0; level < stack; level++) {
      const y0 = level * h;
      const cageY0 = y0 + palletH;
      const cageH = h - palletH;

      // 팔레트 베이스 — IBC 는 팔레트와 한 몸이라 따로 놓지 않는다. 검은 합성수지 팔레트에 강재 상판을 얹은
      // 흔한 꼴로, 네 방향 포크 포켓이 뚫린다.
      mesh.material('rubber');
      for (const z of [-(d / 2 - 0.05), 0, d / 2 - 0.05]) {
        mesh.box(w, 0.022, 0.1, {at: [0, y0 + 0.011, z]});
      }
      for (const sx of [1, 0, -1]) {
        for (const sz of [1, 0, -1]) {
          mesh.box(0.13, palletH - 0.052, 0.1, {
            at: [
              sx * (w / 2 - 0.065),
              y0 + 0.022 + (palletH - 0.052) / 2,
              sz * (d / 2 - 0.05),
            ],
          });
        }
      }
      mesh.material('steel');
      mesh.box(w, 0.03, d, {at: [0, y0 + palletH - 0.015, 0]});

      // 흰 HDPE 통 — 모서리가 둥근 블로 성형품이라 깎은 상자가 맞다. 격자 뒤로 흰 덩어리가 보이는 것이 IBC 의
      // 첫인상이다.
      const bottleH = cageH - 0.06;
      mesh.bevelBox(w - 0.07, bottleH, d - 0.07, {
        at: [0, cageY0 + bottleH / 2 + 0.005, 0],
        bevel: 0.07,
        material: 'paint',
      });
      // 주입구 캡(DN150 나사 뚜껑).
      const bottleTop = cageY0 + bottleH + 0.005;
      mesh.lathe(
        [
          [0.095, 0],
          [0.095, 0.035],
          [0.085, 0.045],
          [0, 0.045],
        ],
        {at: [0, bottleTop - 0.005, 0], segments: 16, material: 'accent'}
      );

      // 배출 밸브(+X 아래) — 통에서 나온 밸브 몸통 · 레버 · 노란 먼지 캡. 지게차가 다가오는 쪽에서 IBC 의 앞을
      // 알아보게 하는 자리다.
      const valveY = cageY0 + 0.1;
      const valveX0 = w / 2 - 0.035 - 0.01;
      mesh.cylinder(0.05, 0.05, 0.1, {
        at: [valveX0 + 0.05, valveY, 0],
        rotation: {z: Math.PI / 2},
        segments: 12,
        material: 'metal',
      });
      mesh.cylinder(0.065, 0.065, 0.016, {
        at: [valveX0 + 0.02, valveY, 0],
        rotation: {z: Math.PI / 2},
        segments: 12,
        material: 'metal',
      });
      mesh.cylinder(0.042, 0.042, 0.05, {
        at: [valveX0 + 0.125, valveY, 0],
        rotation: {z: Math.PI / 2},
        segments: 12,
        material: 'warning',
      });
      mesh.box(0.03, 0.025, 0.2, {
        at: [valveX0 + 0.06, valveY + 0.06, 0.07],
        material: 'rubber',
      });

      // 아연 도금 강관 케이지 — 모서리 각관 넷, 둘레 가로관 다섯 단, 면마다 세로관. 격자가 없으면 평범한 흰
      // 상자라 정점의 대부분을 여기에 쓴다. 관은 둥글게 그려야 빛이 줄로 맺혀 철망으로 읽힌다.
      mesh.material('metal');
      for (const sx of [1, -1]) {
        for (const sz of [1, -1]) {
          mesh.box(post, cageH, post, {at: [sx * hx, cageY0 + cageH / 2, sz * hz]});
        }
      }
      for (const y of [cageY0 + cageH - post / 2]) {
        for (const sz of [1, -1]) {
          mesh.box(w - post * 2, post, post, {at: [0, y, sz * hz]});
        }
        for (const sx of [1, -1]) {
          mesh.box(post, post, d - post * 2, {at: [sx * hx, y, 0]});
        }
      }
      const rings = 5;
      for (let i = 0; i < rings; i++) {
        const y = cageY0 + 0.07 + (i * (cageH - post - 0.12)) / (rings - 1);
        for (const sz of [1, -1]) {
          mesh.cylinder(tube, tube, w - post * 2, {
            at: [0, y, sz * hz],
            rotation: {z: Math.PI / 2},
            segments: 6,
            caps: false,
          });
        }
        for (const sx of [1, -1]) {
          mesh.cylinder(tube, tube, d - post * 2, {
            at: [sx * hx, y, 0],
            rotation: {x: Math.PI / 2},
            segments: 6,
            caps: false,
          });
        }
      }
      const vertical = (x: number, z: number) =>
        mesh.cylinder(tube, tube, cageH - post, {
          at: [x, cageY0 + (cageH - post) / 2, z],
          segments: 6,
          caps: false,
        });
      for (let i = 1; i < 5; i++) {
        const x = -hx + (i * hx * 2) / 5;
        for (const sz of [1, -1]) {
          vertical(x, sz * hz);
        }
      }
      for (let i = 1; i < 4; i++) {
        const z = -hz + (i * hz * 2) / 4;
        for (const sx of [1, -1]) {
          // 밸브 앞은 세로관을 비운다 — 실물도 밸브를 조작할 수 있게 그 칸을 틔운다.
          if (sx > 0 && Math.abs(z) < 0.1) {
            continue;
          }
          vertical(sx * hx, z);
        }
      }
      // 윗면 가로관 둘 — 주입구를 피해 지나간다.
      for (const sz of [1, -1]) {
        mesh.cylinder(tube, tube, w - post * 2, {
          at: [0, cageY0 + cageH - post / 2, sz * d * 0.17],
          rotation: {z: Math.PI / 2},
          segments: 6,
          caps: false,
        });
      }
      // 명판 — 케이지 긴 면 위쪽에 매단 표찰.
      mesh.box(0.26, 0.18, 0.004, {
        at: [-w * 0.22, cageY0 + cageH * 0.72, hz + tube + 0.002],
        material: 'metal',
      });
    }

    return mesh.finish();
  },
};

export default ibcTote;
