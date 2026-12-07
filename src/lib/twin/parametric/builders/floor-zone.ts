import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 도색된 바닥 구역. 작업 구역·통로·팔레트 자리를 표시한다.
 *
 * 씬을 "빈 평면에 떠 있는 설비"가 아니라 배치가 끝난 현장으로 읽히게 만드는 물건이라
 * 도색선이 핵심인데, 슬래브와 같은 높이의 면을 색만 바꿔 그리면 깊이값이 서로를 이겨
 * 얼룩(z-fighting)이 된다. 그래서 도색선은 1 mm 띄운 별도 파트다.
 */
const floorZone: ParametricBuilder = {
  id: 'floor-zone',
  nameKey: 'floorZone',
  category: 'infrastructure',
  tags: ['floor', 'zone', 'marking', 'safety'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 4,
      min: 0.5,
      max: 40,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 3,
      min: 0.5,
      max: 40,
      step: 0.1,
      unit: 'm',
    },
    stripeWidth: {
      kind: 'number',
      labelKey: 'stripeWidth',
      default: 0.1,
      min: 0.02,
      max: 0.5,
      step: 0.01,
      unit: 'm',
    },
    hatched: {kind: 'boolean', labelKey: 'hatched', default: false},
  },
  build(params: ParamValues) {
    const length = num(params.length, 4);
    const width = num(params.width, 3);
    const stripeWidth = num(params.stripeWidth, 0.1);
    const hatched = bool(params.hatched, false);

    const mesh = new MeshBuilder();
    const slab = 0.012;
    const paint = 0.003;
    // 작은 구역에 굵은 선을 넣으면 네 변이 서로를 덮어 다시 같은 평면이 겹친다.
    const stripe = Math.min(stripeWidth, Math.min(length, width) * 0.22);
    const paintY = slab + 0.001 + paint / 2;

    mesh.material('floor');
    mesh.box(length, slab, width, {at: [0, slab / 2, 0]});

    // 테두리 도색. 짧은 변을 선 굵기만큼 물려 모서리에서 두 선이 겹치지 않게 한다.
    mesh.material('warning');
    for (const sz of [-1, 1]) {
      mesh.box(length, paint, stripe, {
        at: [0, paintY, sz * (width / 2 - stripe / 2)],
      });
    }
    const sideLength = width - stripe * 2;
    if (sideLength > 0.01) {
      for (const sx of [-1, 1]) {
        mesh.box(stripe, paint, sideLength, {
          at: [sx * (length / 2 - stripe / 2), paintY, 0],
        });
      }
    }

    if (hatched) {
      // 45도 코너 빗금. 모서리 안쪽 직각삼각형을 빗변과 나란한 띠로 채운다. 띠의 양 끝은
      // 테두리의 안쪽 가장자리에서 잘려 테두리에 맞닿는다 — 같은 재질 · 같은 높이라 맞닿아
      // 겹친 자리는 보이지 않고, 끝이 허공에서 끊긴 띠보다 칠한 자국으로 읽힌다.
      const zone = Math.min(0.9, Math.min(length, width) * 0.3 - stripe);
      if (zone > 0.12) {
        const bars = Math.max(2, Math.floor(zone / 0.16));
        const bar = 0.05;
        // 띠 끝은 45° 로 테두리를 만나므로, 끝면 전체가 테두리에 묻히게 띠 반 폭만큼 더
        // 늘인다(가는 테두리를 뚫고 나가지 않는 한에서).
        const reachOut = Math.min(bar / 2, stripe * 0.7) / Math.SQRT2;
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const cx = sx * (length / 2 - stripe);
            const cz = sz * (width / 2 - stripe);
            for (let i = 0; i < bars; i++) {
              const reach = zone * ((i + 1) / bars);
              mesh.beam(
                [cx - sx * (reach + reachOut), paintY, cz + sz * reachOut],
                [cx + sx * reachOut, paintY, cz - sz * (reach + reachOut)],
                bar,
                {depth: paint}
              );
            }
          }
        }
      }
    }

    return mesh.finish();
  },
};

export default floorZone;
