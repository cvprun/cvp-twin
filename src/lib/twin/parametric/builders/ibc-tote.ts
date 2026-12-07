import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int} from '@/lib/twin/parametric/builders/shared';

/**
 * IBC 톤 컨테이너(1000 L).
 *
 * 규격품이라 치수를 열지 않고 단수만 고른다. 격자 케이지 안에 반투명 탱크가
 * 든 것이 이 물건의 전부이고, 그 격자가 없으면 평범한 흰 상자다 — 그래서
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
    const bar = 0.028;

    const mesh = new MeshBuilder();

    for (let level = 0; level < stack; level++) {
      const y0 = level * h;
      const cageH = h - palletH;

      // 팔레트 베이스 — IBC 는 팔레트와 한 몸이라 따로 놓지 않는다.
      mesh.material('frame');
      mesh.box(w, 0.03, d, {at: [0, y0 + palletH - 0.015, 0]});
      for (const sx of [1, 0, -1]) {
        for (const sz of [1, -1]) {
          mesh.box(0.12, palletH - 0.03, 0.1, {
            at: [sx * (w / 2 - 0.08), y0 + (palletH - 0.03) / 2, sz * (d / 2 - 0.07)],
          });
        }
      }

      // 탱크 — 케이지보다 약간 작게. 유리 재질이라 안이 비치고, 그래서
      // 격자 뒤로 흰 덩어리가 보이는 실물 인상이 난다.
      mesh.material('glass');
      mesh.box(w - bar * 2.4, cageH - 0.06, d - bar * 2.4, {
        at: [0, y0 + palletH + cageH / 2, 0],
      });

      // 격자 케이지 — 세로 다섯, 가로 여섯 줄.
      mesh.material('metal');
      const cageY0 = y0 + palletH;
      for (let i = 0; i < 6; i++) {
        const y = cageY0 + 0.06 + (i * (cageH - 0.12)) / 5;
        mesh.box(w, bar, bar, {at: [0, y, d / 2 - bar / 2]});
        mesh.box(w, bar, bar, {at: [0, y, -(d / 2 - bar / 2)]});
        mesh.box(bar, bar, d - bar * 2, {at: [w / 2 - bar / 2, y, 0]});
        mesh.box(bar, bar, d - bar * 2, {at: [-(w / 2 - bar / 2), y, 0]});
      }
      for (let i = 0; i < 5; i++) {
        const x = -w / 2 + bar / 2 + (i * (w - bar)) / 4;
        for (const sz of [1, -1]) {
          mesh.box(bar, cageH, bar, {
            at: [x, cageY0 + cageH / 2, sz * (d / 2 - bar / 2)],
          });
        }
      }
      for (let i = 0; i < 4; i++) {
        const z = -d / 2 + bar / 2 + (i * (d - bar)) / 3;
        for (const sx of [1, -1]) {
          mesh.box(bar, cageH, bar, {
            at: [sx * (w / 2 - bar / 2), cageY0 + cageH / 2, z],
          });
        }
      }

      // 주입 캡과 배출 밸브.
      mesh.material('accent');
      mesh.cylinder(0.09, 0.09, 0.06, {
        at: [0, y0 + h - 0.02, 0],
        segments: 12,
      });
      mesh.material('warning');
      mesh.cylinder(0.05, 0.055, 0.14, {
        at: [w / 2 + 0.02, y0 + palletH + 0.12, 0],
        rotation: {z: Math.PI / 2},
        segments: 10,
      });
    }

    return mesh.finish();
  },
};

export default ibcTote;
