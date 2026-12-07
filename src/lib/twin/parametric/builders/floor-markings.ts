import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {num, pick} from '@/lib/twin/parametric/builders/shared';

/**
 * 바닥 표시 — 통로선·빗금 존·출입금지 테두리·횡단보도.
 *
 * `ground-plane` 의 `walkways` 는 부지 전체에 균일하게 깔리는 무늬라 "여기가 통로"
 * 를 말하지 못한다. 실제 현장에서 바닥 도색은 **자리를 지정하는 것**이라 놓는 물건이어야 한다.
 *
 * `floor-zone` 이 색면으로 구역을 칠한다면 이쪽은 선이다 — 둘은 대개 함께 쓰인다.
 *
 * 무늬마다 현장의 도색 규칙을 따른다: 통로는 양쪽 실선 사이에 보행자 그림, 빗금 존은
 * 테두리 안을 45° 사선으로 채우고(사선은 테두리에서 잘린다), 출입금지는 테두리와
 * 대각 X, 횡단보도는 길이 가운데에 맞춘 굵은 띠다. 모두 한 재질이라 뷰어의 드로우콜이
 * 하나로 끝난다.
 */
export const FLOOR_MARKINGS_ID = 'floor-markings';

export const MARKING_PATTERNS = ['walkway', 'hatch', 'keepout', 'crossing'] as const;
export const MARKING_COLORS = ['yellow', 'white', 'red'] as const;

/** 도색 두께(m). 바닥(y = −0.01)보다 위라 겹쳐 깜빡이지 않는다. */
const PAINT_H = 0.005;
const LINE_W = 0.1;
/** 빗금 띠의 굵기와, 띠에 직각으로 잰 간격. */
const HATCH_W = 0.12;
const HATCH_PITCH = 0.5;
/** 보행자 그림 사이 간격(m). */
const FIGURE_PITCH = 8;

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
    // 노랑은 경고, 빨강은 신호 적색(소화 설비 앞 · 금지 구역), 흰색은 도료. 색을 재질로 고르므로 뷰어의 테마
    // 대응이 그대로 따라온다.
    b.material(color === 'white' ? 'paint' : color === 'red' ? 'signal' : 'warning');

    const hw = width / 2;
    const hd = depth / 2;
    const y = PAINT_H / 2;
    /**
     * 바닥 위에 눕힌 띠 — 두 점(XZ)을 잇는다. 눕히는 회전의 반올림 오차로 밑면이 y = 0 아래로 스치지 않게
     * 0.2 mm 올린다.
     */
    const stroke = (x0: number, z0: number, x1: number, z1: number, w: number) => {
      const from: Vec3 = [x0, y + 0.0002, z0];
      const to: Vec3 = [x1, y + 0.0002, z1];
      b.beam(from, to, w, {depth: PAINT_H});
    };
    const border = () => {
      for (const x of [-hw + LINE_W / 2, hw - LINE_W / 2]) {
        b.box(LINE_W, PAINT_H, depth, {at: [x, y, 0]});
      }
      for (const z of [-hd + LINE_W / 2, hd - LINE_W / 2]) {
        b.box(Math.max(0.01, width - LINE_W * 2), PAINT_H, LINE_W, {at: [0, y, z]});
      }
    };

    if (pattern === 'walkway') {
      // 통로 양쪽 실선.
      for (const x of [-hw + LINE_W / 2, hw - LINE_W / 2]) {
        b.box(LINE_W, PAINT_H, depth, {at: [x, y, 0]});
      }
      // 보행자 그림 — 걷는 사람을 획 몇 개로 그린다. 머리가 -Z(진행 방향)를 본다.
      // 선 사이가 좁으면 그림이 선을 덮으므로 들어갈 자리가 있을 때만 그린다.
      const scale = Math.min(1, (width - LINE_W * 2 - 0.2) / 0.9, (depth - 0.2) / 1.2);
      if (scale > 0.35) {
        const figures = Math.max(1, Math.floor(depth / FIGURE_PITCH));
        for (let i = 0; i < figures; i++) {
          const cz = -hd + (depth * (i + 0.5)) / figures;
          // 그림 좌표(u: 옆, v: 앞)를 바닥 좌표로. 앞은 -Z 다.
          const at = (u: number, v: number): [number, number] => [
            u * scale,
            cz - v * scale,
          ];
          const line = (a: [number, number], c: [number, number], w: number) => {
            const [x0, z0] = at(...a);
            const [x1, z1] = at(...c);
            stroke(x0, z0, x1, z1, w * scale);
          };
          const [hx, hz] = at(0.04, 0.46);
          b.cylinder(0.1 * scale, 0.1 * scale, PAINT_H, {
            at: [hx, y + 0.0002, hz],
            segments: 10,
          });
          line([0.02, 0.32], [-0.04, -0.02], 0.13); // 몸통
          line([-0.04, -0.02], [0.14, -0.26], 0.09); // 앞다리
          line([0.14, -0.26], [0.12, -0.46], 0.08);
          line([-0.04, -0.02], [-0.2, -0.24], 0.09); // 뒷다리
          line([-0.2, -0.24], [-0.32, -0.42], 0.08);
          line([0.01, 0.26], [0.2, 0.08], 0.07); // 팔
          line([0.01, 0.26], [-0.18, 0.1], 0.07);
        }
      }
    } else if (pattern === 'keepout') {
      // 출입금지 — 네 변 테두리와 모서리를 잇는 대각 X. "비워 둘 자리" 의 현장 표기다.
      border();
      const ix = hw - LINE_W / 2;
      const iz = hd - LINE_W / 2;
      if (ix > LINE_W && iz > LINE_W) {
        stroke(-ix, -iz, ix, iz, LINE_W);
        stroke(-ix, iz, ix, -iz, LINE_W);
      }
    } else if (pattern === 'crossing') {
      // 횡단보도 — 진행 방향에 직각인 굵은 띠. 남는 길이를 양 끝에 고루 나눠 가운데에 맞춘다(한쪽
      // 끝에 몰리면 구역 표시가 한쪽으로 쏠려 보인다).
      const band = 0.4;
      const gap = 0.4;
      const bands = Math.max(1, Math.floor(depth / (band + gap)));
      const run = bands * band + (bands - 1) * gap;
      const size = Math.min(band, depth);
      for (let i = 0; i < bands; i += 1) {
        const z = -run / 2 + (band + gap) * i + band / 2;
        b.box(width, PAINT_H, size, {at: [0, y, z]});
      }
    } else {
      // 빗금 존 — 테두리 안을 45° 사선으로 채운다. 사선은 테두리의 중심선에서 잘라
      // 끝이 테두리 안에 묻힌다(같은 재질이라 겹쳐도 보이지 않는다).
      border();
      const x0 = -hw + LINE_W / 2;
      const x1 = hw - LINE_W / 2;
      const z0 = -hd + LINE_W / 2;
      const z1 = hd - LINE_W / 2;
      // 사선 z = x + c. c 를 띠에 직각인 간격(√2 배)으로 늘어놓는다.
      const step = HATCH_PITCH * Math.SQRT2;
      const low = z0 - x1;
      const high = z1 - x0;
      const lines = Math.max(1, Math.floor((high - low) / step));
      const offset = (high - low - (lines - 1) * step) / 2;
      for (let i = 0; i < lines; i += 1) {
        const c = low + offset + step * i;
        const start = Math.max(x0, z0 - c);
        const end = Math.min(x1, z1 - c);
        if (end - start > HATCH_W) {
          stroke(start, start + c, end, end + c, HATCH_W);
        }
      }
    }

    return b.finish();
  },
};

export default floorMarkings;
