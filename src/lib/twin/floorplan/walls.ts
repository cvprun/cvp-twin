import type {DxfPoint} from '@/lib/dxf';

import {headingOf, length} from '@/lib/twin/floorplan/segments';

import type {Segment, Wall} from '@/lib/twin/floorplan/types';

export interface PairOptions {
  /** 이 미만이면 같은 벽의 두 면으로 보지 않는다(meter). */
  minThickness: number;
  /** 이 초과면 두 벽이지 한 벽의 두 면이 아니다(meter). */
  maxThickness: number;
  /** 투영 겹침이 이 비율 미만이면 짝이 아니다. */
  minOverlap: number;
  /** 짝을 못 찾은 선분의 두께(meter). */
  defaultThickness: number;
}

export const DEFAULT_PAIR_OPTIONS: PairOptions = {
  minThickness: 0.05,
  maxThickness: 0.6,
  minOverlap: 0.5,
  defaultThickness: 0.15,
};

/** 사잇각 허용치(라디안). 도면의 벽은 평행하게 그려지되 손끝이 흔들린다. */
const PARALLEL_TOLERANCE = (2 * Math.PI) / 180;

interface Projected {
  segment: Segment;
  heading: number;
  /** 방향 단위 벡터. */
  dir: DxfPoint;
  /** 법선 단위 벡터(dir 을 90° 돌린 것). */
  normal: DxfPoint;
}

function project(segment: Segment): Projected {
  const heading = headingOf(segment.a, segment.b);
  const dir: DxfPoint = [Math.cos(heading), Math.sin(heading)];
  return {segment, heading, dir, normal: [-dir[1], dir[0]]};
}

function dot(p: DxfPoint, q: DxfPoint): number {
  return p[0] * q[0] + p[1] * q[1];
}

/**
 * 이중선 벽을 한 장으로 합친다.
 *
 * **건축 도면은 벽을 두 줄로 그린다.** 그대로 읽으면 벽이 두 장씩 서고, 두께는
 * 기본값이 되어 도면의 실제 두께를 잃는다. 여기서 평행·간격·겹침 세 조건으로
 * 짝을 찾아 중심선 하나와 두께 하나로 접는다.
 *
 * 휴리스틱이라는 점을 숨기지 않는다 — 두께가 `maxThickness`(0.6 m)를 넘는 벽
 * (옹벽·이중 슬래브)은 두 장으로 선다. 상한을 화면 옵션으로 열지 않은 이유는,
 * 옵션이 늘면 사용자가 무엇을 만져야 하는지 모르게 되기 때문이다.
 */
export function pairDoubleLines(
  segments: readonly Segment[],
  options: PairOptions = DEFAULT_PAIR_OPTIONS
): Wall[] {
  const items = segments.map(project);
  const used = new Array<boolean>(items.length).fill(false);
  const walls: Wall[] = [];

  for (let i = 0; i < items.length; i++) {
    if (used[i]) {
      continue;
    }
    const left = items[i];

    let bestIndex = -1;
    let bestGap = Infinity;
    let bestOverlap: {from: number; to: number} | null = null;

    for (let j = i + 1; j < items.length; j++) {
      if (used[j]) {
        continue;
      }
      const right = items[j];

      const delta = Math.abs(left.heading - right.heading);
      if (Math.min(delta, Math.PI - delta) > PARALLEL_TOLERANCE) {
        continue;
      }

      // 법선 방향 거리 = 벽 두께 후보.
      const offset: DxfPoint = [
        right.segment.a[0] - left.segment.a[0],
        right.segment.a[1] - left.segment.a[1],
      ];
      const gap = Math.abs(dot(offset, left.normal));
      if (gap < options.minThickness || gap > options.maxThickness) {
        continue;
      }

      // 방향 축에 투영해 겹치는 구간을 잰다. 겹치지 않으면 나란한 다른 벽이다.
      const base = dot(left.segment.a, left.dir);
      const leftFrom = 0;
      const leftTo = dot(left.segment.b, left.dir) - base;
      const rightFrom = dot(right.segment.a, left.dir) - base;
      const rightTo = dot(right.segment.b, left.dir) - base;

      const l0 = Math.min(leftFrom, leftTo);
      const l1 = Math.max(leftFrom, leftTo);
      const r0 = Math.min(rightFrom, rightTo);
      const r1 = Math.max(rightFrom, rightTo);
      const from = Math.max(l0, r0);
      const to = Math.min(l1, r1);
      const overlap = to - from;
      if (overlap <= 0) {
        continue;
      }
      const ratio = overlap / Math.min(l1 - l0, r1 - r0);
      if (ratio < options.minOverlap) {
        continue;
      }

      // 가장 가까운 짝을 고른다 — 벽 세 줄(단열재 표기 등)에서 바깥 둘이
      // 엮이면 두께가 두 배가 된다.
      if (gap < bestGap) {
        bestGap = gap;
        bestIndex = j;
        bestOverlap = {from, to};
      }
    }

    used[i] = true;

    if (bestIndex < 0 || !bestOverlap) {
      walls.push({
        a: left.segment.a,
        b: left.segment.b,
        thickness: options.defaultThickness,
      });
      continue;
    }

    used[bestIndex] = true;
    const right = items[bestIndex];

    // 중심선 = 두 면의 가운데. 평행한 두 선 위의 **아무 점 둘**의 중점은 늘
    // 중심선 위에 있다(법선 성분이 정확히 간격의 절반이다). 그래서 두 시작점의
    // 중점 하나로 선이 정해진다.
    const mid: DxfPoint = [
      (left.segment.a[0] + right.segment.a[0]) / 2,
      (left.segment.a[1] + right.segment.a[1]) / 2,
    ];
    // 길이는 겹치는 구간만 쓴다 — 한쪽이 길게 뻗어 있으면(모서리에서 이어지는
    // 벽) 그 꼬리는 이 벽의 것이 아니다. 겹침 구간은 left.a 를 원점으로 잰
    // 좌표라, mid 의 좌표만큼 빼서 옮겨야 제자리에 온다.
    const midOffset = dot(mid, left.dir) - dot(left.segment.a, left.dir);
    const shift = bestOverlap.from - midOffset;
    const origin: DxfPoint = [
      mid[0] + left.dir[0] * shift,
      mid[1] + left.dir[1] * shift,
    ];
    const span = bestOverlap.to - bestOverlap.from;

    walls.push({
      a: origin,
      b: [origin[0] + left.dir[0] * span, origin[1] + left.dir[1] * span],
      thickness: bestGap,
    });
  }

  return walls.filter(wall => length(wall.a, wall.b) > 0.05);
}
