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
      // 45도 코너 빗금. 구역 안쪽으로만 들어가므로 테두리선과 절대 만나지 않는다.
      const zone = Math.min(0.9, Math.min(length, width) * 0.3 - stripe);
      if (zone > 0.12) {
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const cx = sx * (length / 2 - stripe - 0.04);
            const cz = sz * (width / 2 - stripe - 0.04);
            // 빗금은 모서리를 향한 대각선에 직각이다. 상자의 길이축(X)이 그 방향을
            // 보도록 돌린다.
            const angle = Math.atan2(sx, sz);
            for (const step of [0.35, 0.65, 0.95]) {
              const depth = step * zone;
              mesh.box(depth * 1.3, paint, 0.05, {
                at: [cx - (sx * depth) / 2, paintY, cz - (sz * depth) / 2],
                rotation: {y: angle},
              });
            }
          }
        }
      }
    }

    return mesh.finish();
  },
};

export default floorZone;
