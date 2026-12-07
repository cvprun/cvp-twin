import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {MeshData} from '@/lib/twin/parametric/types';

import forklift from '@/lib/twin/parametric/builders/forklift';

function build(overrides: Record<string, number | boolean> = {}) {
  return forklift.build({
    length: 2.4,
    mastHeight: 3,
    fork: 0,
    beacon: true,
    ...overrides,
  });
}

/**
 * 포크 블레이드 구간의 y 범위. 경계는 마스트 레일보다 앞이라 차체·마스트가
 * 섞이지 않는다(전장 2.4 m 기준 마스트는 x ≈ 1.3, 블레이드는 1.43 부터다).
 */
function bladeSpan(mesh: MeshData, fromX: number): {low: number; high: number} {
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    if (mesh.positions[i] > fromX) {
      low = Math.min(low, mesh.positions[i + 1]);
      high = Math.max(high, mesh.positions[i + 1]);
    }
  }
  return {low, high};
}

describe('forklift', () => {
  it('구동 채널이 파라미터 규약을 지킨다', () => {
    const channels = forklift.anim ?? [];
    expect(channels.map(channel => `${channel.name}:${channel.kind}`)).toEqual([
      'position:travel',
      'fork:lift',
    ]);
    // lift 는 같은 이름의 number 파라미터를 덮어써야 값이 반영된다.
    expect(forklift.params.fork.kind).toBe('number');
    // travel 은 노드를 옮기는 채널이라 파라미터가 없다(agv-cart 전례).
    expect(forklift.params).not.toHaveProperty('position');
  });

  it('전 행정·전 치수에서 바닥을 뚫지 않는다', () => {
    for (const length of [1.6, 2.4, 4]) {
      for (const mastHeight of [2, 3, 6]) {
        for (const fork of [0, 0.5, 1]) {
          const bounds = meshBounds(build({length, mastHeight, fork}));
          expect(
            bounds.min[1],
            `L=${length} mast=${mastHeight} fork=${fork}`
          ).toBeGreaterThan(-0.05);
        }
      }
    }
  });

  // 행정이 실제로 포크를 올리는지 — 마스트 앞 구간의 최저점이 fork 에 대해
  // 단조 증가해야 한다. 캐리지가 마스트에 안 물려 있으면 여기서 드러난다.
  it('fork 행정이 포크를 단조로 들어 올린다', () => {
    const heights = [0, 0.25, 0.5, 0.75, 1].map(
      fork => bladeSpan(build({fork}), 1.5).low
    );
    for (let i = 1; i < heights.length; i++) {
      expect(heights[i], `fork=${i * 0.25}`).toBeGreaterThan(heights[i - 1]);
    }
  });

  // 캐리지는 마스트에 매달린 물건이다 — 최고 행정에서 포크·백레스트가 마스트
  // 위로 솟으면 허공에 뜬 판으로 보인다. 마스트가 낮아 행정이 접힐 때도 같다.
  it('최고 행정에서도 포크 어셈블리가 마스트를 넘지 않는다', () => {
    for (const mastHeight of [2, 3, 6]) {
      for (const length of [1.6, 2.4, 4]) {
        const {high} = bladeSpan(
          build({mastHeight, length, fork: 1}),
          length / 2 + 0.3
        );
        expect(high, `mast=${mastHeight} L=${length}`).toBeLessThanOrEqual(mastHeight);
      }
    }
  });

  it('포크가 마스트보다 앞(+X)에 있다', () => {
    const bounds = meshBounds(build());
    // 전장 2.4 m 차체 앞으로 포크가 1.1 m 이상 더 나간다.
    expect(bounds.min[0] + bounds.w).toBeGreaterThan(2.4 / 2 + 1.1);
  });
});
