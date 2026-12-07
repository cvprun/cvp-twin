import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 스크랩 빈(셀프 덤핑 호퍼).
 *
 * 지게차 포크가 들어가는 포켓과 앞이 비스듬히 내민 통이 이 물건의 전부다.
 * 포켓을 그리는 이유는 장식이 아니라 "지게차가 와서 비운다"는 동선을 뜻하기
 * 때문이고, 그래서 포켓 높이를 forklift 의 포크 높이 대역에 맞춘다.
 */
const scrapBin: ParametricBuilder = {
  id: 'scrap-bin',
  nameKey: 'scrapBin',
  category: 'prop',
  tags: ['bin', 'scrap', 'hopper', 'waste', 'container'],
  params: {
    size: {
      kind: 'number',
      labelKey: 'size',
      default: 1.2,
      min: 0.6,
      max: 2.2,
      step: 0.1,
      unit: 'm',
    },
    stack: {kind: 'integer', labelKey: 'stack', default: 1, min: 1, max: 2},
  },
  build(params: ParamValues) {
    const size = num(params.size, 1.2);
    const stack = Math.min(2, int(params.stack, 1));

    const skidH = 0.16;
    const binH = size * 0.72;
    const unitH = skidH + binH;
    // 옆에서 본 통의 단면. 뒤는 거의 수직이고 앞(+X)이 비스듬히 내밀어, 걸쇠를 풀면 앞으로 굴러 쏟아지는
    // 셀프 덤핑 호퍼의 꼴이다. 바닥은 뒤로 물려 무게중심이 받침 위에 오게 한다.
    const profile: [number, number][] = [
      [-size * 0.4, 0],
      [size * 0.22, 0],
      [size * 0.42, binH * 0.3],
      [size * 0.5, binH],
      [-size * 0.46, binH],
    ];
    const bodyD = size * 0.64;
    const rim = size * 0.04;

    const mesh = new MeshBuilder();

    for (let level = 0; level < stack; level++) {
      const y0 = level * unitH;
      const binY = y0 + skidH;

      // 받침 — 통을 얹는 레일 둘과 가로재, 그 밑의 포크 포켓 두 줄. 포켓은 속이 빈 각관으로 그려 끝에서 구멍이
      // 보이게 한다 — 그것이 "지게차가 와서 비운다" 는 동선의 표시다.
      mesh.material('steel');
      const railZ = bodyD * 0.42;
      for (const sz of [1, -1]) {
        mesh.box(size * 0.8, 0.04, 0.06, {at: [-size * 0.06, binY - 0.02, sz * railZ]});
      }
      for (const sx of [1, -1]) {
        mesh.box(0.06, 0.04, railZ * 2 + 0.06, {
          at: [-size * 0.06 + sx * size * 0.3, binY - 0.02, 0],
        });
      }
      const pocketW = Math.min(0.22, size * 0.2);
      const pocketH = skidH - 0.04;
      const wall = 0.012;
      const pocketL = size * 0.8;
      for (const sz of [1, -1]) {
        const z = sz * size * 0.2;
        const cx = -size * 0.06;
        for (const y of [y0 + wall / 2, y0 + pocketH - wall / 2]) {
          mesh.box(pocketL, wall, pocketW, {at: [cx, y, z]});
        }
        for (const side of [1, -1]) {
          mesh.box(pocketL, pocketH - wall * 2, wall, {
            at: [cx, y0 + pocketH / 2, z + side * (pocketW / 2 - wall / 2)],
          });
        }
      }

      // 통 — 단면을 Z 로 압출한다.
      mesh.material('accent');
      mesh.extrude(profile, bodyD, {at: [0, binY, 0]});
      // 말아 올린 윗 테두리 — 통 입구를 한 바퀴 두르는 보강 띠.
      const top = binY + binH;
      const x0 = -size * 0.46;
      const x1 = size * 0.5;
      for (const sz of [1, -1]) {
        mesh.box(x1 - x0 + rim, rim, rim, {
          at: [(x0 + x1) / 2, top, sz * (bodyD / 2 + rim / 2)],
        });
      }
      for (const x of [x0 - rim / 2, x1 + rim / 2]) {
        mesh.box(rim, rim, bodyD + rim * 2, {at: [x, top, 0]});
      }
      // 트인 입구 — 테두리 안쪽을 어두운 판으로 덮어, 뚜껑 닫힌 상자가 아니라 속이 빈 통으로 읽히게 한다.
      mesh.box(x1 - x0, 0.002, bodyD, {
        at: [(x0 + x1) / 2, top + 0.001, 0],
        material: 'steel',
      });
      // 옆판 세로 보강 리브 — 넓은 판이 출렁이지 않게 잡는다.
      for (const x of [-size * 0.26, size * 0.1]) {
        for (const sz of [1, -1]) {
          mesh.box(0.05, binH - rim, 0.024, {
            at: [x, binY + (binH - rim) / 2, sz * (bodyD / 2 + 0.012)],
          });
        }
      }

      // 적재 표시 — 리브 사이 옆판.
      mesh.material('warning');
      mesh.box(size * 0.24, size * 0.11, 0.004, {
        at: [-size * 0.08, binY + binH * 0.62, bodyD / 2 + 0.002],
      });

      // 뒤쪽 걸쇠 해제 레버 — 지게차 운전석에서 당기는 손잡이다.
      mesh.material('steel');
      mesh.box(0.03, binH * 0.35, 0.03, {
        at: [x0 - 0.02, binY + binH * 0.25, bodyD * 0.3],
        rotation: {z: -0.25},
      });
      mesh.box(0.04, 0.04, 0.12, {
        at: [x0 - 0.02 - binH * 0.04, binY + binH * 0.42, bodyD * 0.3],
        material: 'rubber',
      });
    }

    return mesh.finish();
  },
};

export default scrapBin;
