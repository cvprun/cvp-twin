import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 수목 띠 — 부지 경계를 따라 심은 나무 줄.
 *
 * 원경(`skyline-backdrop`)이 지평선을 채운다면 이쪽은 **중경**이다. 하늘과 바닥
 * 사이에 아무것도 없으면 거리감이 서지 않는다 — 멀리 있는 것과 발밑 사이에 무언가
 * 있어야 400 m 가 400 m 로 읽힌다.
 *
 * 놓고 옮겨야 하는 물건이라 `environment` 가 아니라 `infrastructure` 다. 부지 남쪽
 * 경계에 한 줄, 주차장 옆에 한 줄 하는 식으로 여러 개가 선다.
 */
export const TREELINE_ID = 'treeline';

const TRUNK_R = 0.14;
/** 잎 덩어리는 원뿔 두 단. 하나면 크리스마스 트리처럼 뾰족하다. */
const CANOPY_SEGMENTS = 6;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const treeline: ParametricBuilder = {
  id: TREELINE_ID,
  nameKey: 'treeline',
  category: 'infrastructure',
  tags: ['tree', 'green', 'landscape', 'boundary', 'outdoor'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 40,
      min: 5,
      max: 200,
      step: 1,
      unit: 'm',
    },
    rows: {kind: 'integer', labelKey: 'rows', default: 1, min: 1, max: 3},
    spacing: {
      kind: 'number',
      labelKey: 'spacing',
      default: 6,
      min: 2,
      max: 20,
      step: 0.5,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 7,
      min: 2,
      max: 20,
      step: 0.5,
      unit: 'm',
    },
    seed: {kind: 'integer', labelKey: 'seed', default: 3, min: 1, max: 999},
  },

  build(params: ParamValues) {
    const length = num(params.length, 40);
    const rows = int(params.rows, 1);
    const spacing = num(params.spacing, 6);
    const height = num(params.height, 7);
    const random = mulberry32(int(params.seed, 3) * 2654435761);

    const b = new MeshBuilder();
    const perRow = Math.max(1, Math.floor(length / spacing) + 1);
    // 줄의 중심이 원점이다 — 노드를 놓은 자리가 줄 한쪽 끝이면 배치가 어긋난다.
    const startX = -((perRow - 1) * spacing) / 2;
    const startZ = -((rows - 1) * spacing) / 2;

    for (let r = 0; r < rows; r += 1) {
      for (let i = 0; i < perRow; i += 1) {
        // 같은 나무가 줄지어 서면 울타리로 보인다. 키·자리를 조금씩 흩는다.
        const h = height * (0.8 + random() * 0.4);
        const jitterX = (random() - 0.5) * spacing * 0.3;
        const jitterZ = (random() - 0.5) * spacing * 0.3;
        const x = startX + spacing * i + jitterX;
        const z = startZ + spacing * r + jitterZ;

        const trunkH = h * 0.35;
        b.material('rubber').cylinder(TRUNK_R, TRUNK_R * 1.3, trunkH, {
          at: [x, trunkH / 2, z],
          segments: 5,
        });

        const canopyH = h - trunkH;
        const spread = h * 0.3;
        b.material('foliage')
          .cylinder(spread * 0.55, spread, canopyH * 0.6, {
            at: [x, trunkH + canopyH * 0.3, z],
            segments: CANOPY_SEGMENTS,
            caps: false,
          })
          .cylinder(0, spread * 0.7, canopyH * 0.55, {
            at: [x, trunkH + canopyH * 0.72, z],
            segments: CANOPY_SEGMENTS,
            caps: false,
          });
      }
    }

    return b.finish();
  },
};

export default treeline;
