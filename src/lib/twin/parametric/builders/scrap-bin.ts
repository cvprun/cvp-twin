import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 스크랩 빈(셀프 덤핑 호퍼).
 *
 * 지게차 포크가 들어가는 포켓과 위가 넓은 사다리꼴 통이 이 물건의 전부다.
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
    const topHalf = size / 2;
    const bottomHalf = size * 0.36;
    const depthTop = size * 0.66;
    const depthBottom = size * 0.48;
    const unitH = skidH + binH;

    const mesh = new MeshBuilder();

    for (let level = 0; level < stack; level++) {
      const y0 = level * unitH;

      // 스키드 — 포크 포켓이 뚫린 받침.
      mesh.material('frame');
      for (const sz of [1, -1]) {
        mesh.box(size * 0.9, skidH, size * 0.12, {
          at: [0, y0 + skidH / 2, sz * depthBottom * 0.62],
        });
      }
      mesh.material('metal');
      for (const sx of [1, -1]) {
        mesh.box(size * 0.08, skidH, depthBottom * 1.24, {
          at: [sx * size * 0.4, y0 + skidH / 2, 0],
        });
      }

      // 통 — 사다리꼴 단면을 Z 로 압출한다(위가 넓어야 부어 담기고 비우기 쉽다).
      mesh.material('accent');
      mesh.extrude(
        [
          [-bottomHalf, -binH / 2],
          [bottomHalf, -binH / 2],
          [topHalf, binH / 2],
          [-topHalf, binH / 2],
        ],
        depthBottom * 1.2,
        {at: [0, y0 + skidH + binH / 2, 0]}
      );
      // 앞뒤 경사면 대신 상단 테두리로 폭 차이를 표현한다.
      mesh.material('metal');
      mesh.box(size * 1.02, 0.05, depthTop * 1.02, {
        at: [0, y0 + skidH + binH, 0],
      });

      // 적재 표시와 손잡이.
      mesh.material('warning');
      mesh.box(size * 0.4, size * 0.12, 0.02, {
        at: [0, y0 + skidH + binH * 0.62, depthBottom * 0.6 + 0.01],
      });
      mesh.material('metal');
      for (const sx of [1, -1]) {
        mesh.cylinder(0.018, 0.018, size * 0.22, {
          at: [sx * size * 0.5, y0 + skidH + binH * 0.7, 0],
          rotation: {x: Math.PI / 2},
          segments: 8,
        });
      }
    }

    return mesh.finish();
  },
};

export default scrapBin;
