import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num, pick} from '@/lib/twin/parametric/builders/shared';

/**
 * 바닥 표시 — 통로선·빗금 존·출입금지 테두리·횡단보도.
 *
 * `ground-plane` 의 `walkways` 는 부지 전체에 균일하게 깔리는 무늬라 "여기가 통로"
 * 를 말하지 못한다. 실제 현장에서 바닥 도색은 **자리를 지정하는 것**이라 놓는 물건이어야 한다.
 *
 * `floor-zone` 이 색면으로 구역을 칠한다면 이쪽은 선이다 — 둘은 대개 함께 쓰인다.
 */
export const FLOOR_MARKINGS_ID = 'floor-markings';

export const MARKING_PATTERNS = ['walkway', 'hatch', 'keepout', 'crossing'] as const;
export const MARKING_COLORS = ['yellow', 'white', 'red'] as const;

/** 도색 두께(m). 바닥(y = −0.01)보다 위라 겹쳐 깜빡이지 않는다. */
const PAINT_H = 0.005;
const LINE_W = 0.1;

const floorMarkings: ParametricBuilder = {
  id: FLOOR_MARKINGS_ID,
  nameKey: 'floorMarkings',
  category: 'infrastructure',
  tags: ['floor', 'marking', 'safety', 'walkway', 'paint', 'line'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 2,
      min: 0.5,
      max: 30,
      step: 0.1,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 10,
      min: 0.5,
      max: 60,
      step: 0.5,
      unit: 'm',
    },
    pattern: {
      kind: 'enum',
      labelKey: 'pattern',
      default: 'walkway',
      options: MARKING_PATTERNS,
    },
    color: {
      kind: 'enum',
      labelKey: 'color',
      default: 'yellow',
      options: MARKING_COLORS,
    },
  },

  build(params: ParamValues) {
    const width = num(params.width, 2);
    const depth = num(params.depth, 10);
    const pattern = pick(params.pattern, MARKING_PATTERNS, 'walkway');
    const color = pick(params.color, MARKING_COLORS, 'yellow');

    const b = new MeshBuilder();
    // 노랑·빨강은 경고 팔레트, 흰색은 도료. 색을 재질로 고르므로 뷰어의 테마 대응이
    // 그대로 따라온다.
    b.material(color === 'white' ? 'paint' : 'warning');

    const hw = width / 2;
    const hd = depth / 2;
    const y = PAINT_H / 2;

    if (pattern === 'walkway') {
      // 통로 양쪽 실선.
      for (const x of [-hw + LINE_W / 2, hw - LINE_W / 2]) {
        b.box(LINE_W, PAINT_H, depth, {at: [x, y, 0]});
      }
    } else if (pattern === 'keepout') {
      // 출입금지 — 네 변 테두리.
      for (const x of [-hw + LINE_W / 2, hw - LINE_W / 2]) {
        b.box(LINE_W, PAINT_H, depth, {at: [x, y, 0]});
      }
      for (const z of [-hd + LINE_W / 2, hd - LINE_W / 2]) {
        b.box(width - LINE_W * 2, PAINT_H, LINE_W, {at: [0, y, z]});
      }
    } else if (pattern === 'crossing') {
      // 횡단보도 — 진행 방향에 직각인 굵은 띠.
      const band = 0.4;
      const gap = 0.4;
      const bands = Math.max(1, Math.floor(depth / (band + gap)));
      for (let i = 0; i < bands; i += 1) {
        const z = -hd + (band + gap) * i + band / 2;
        b.box(width, PAINT_H, band, {at: [0, y, z]});
      }
    } else {
      // 빗금 존 — 45° 사선. 폭과 길이를 가로지르므로 대각선 길이로 잡는다.
      const diagonal = Math.hypot(width, depth);
      const step = 0.6;
      const lines = Math.max(1, Math.floor(diagonal / step));
      for (let i = 0; i < lines; i += 1) {
        // 사선 하나가 구역 밖으로 나가면 잘라야 하는데, 얇은 판이라 시각적으로
        // 거슬리지 않는 선에서 길이를 줄여 안쪽에 둔다.
        const t = (i + 0.5) / lines;
        const cx = -hw + width * t;
        const cz = -hd + depth * t;
        const span = Math.min(width, depth) * 0.9;
        b.box(LINE_W, PAINT_H, span, {
          at: [cx, y, cz],
          rotation: {y: Math.PI / 4},
        });
      }
    }

    return b.finish();
  },
};

export default floorMarkings;
