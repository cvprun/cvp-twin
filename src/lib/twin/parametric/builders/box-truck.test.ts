import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {MeshData} from '@/lib/twin/parametric/types';

import boxTruck from '@/lib/twin/parametric/builders/box-truck';

function build(overrides: Record<string, number> = {}) {
  return boxTruck.build({length: 7.5, height: 3.4, doorOpen: 0, ...overrides});
}

/**
 * 셔터 커튼 아랫단의 높이. 커튼 **바깥면 평면**(x = rearX − 0.02 + 0.025)에
 * 정확히 놓인 정점만 본다 — 상자는 면에만 정점이 있으므로 두께 있는 창으로
 * 떠 내면 뒤쪽 타이어 둘레가 함께 딸려 온다(타이어는 이 평면에 정확히 닿지
 * 않는다). 커튼이 다 걷히면 Infinity.
 */
function curtainLow(mesh: MeshData, rearX: number): number {
  let low = Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    if (Math.abs(mesh.positions[i] - (rearX + 0.005)) < 1e-4) {
      low = Math.min(low, mesh.positions[i + 1]);
    }
  }
  return low;
}

describe('box-truck', () => {
  it('travel 채널 하나를 선언한다', () => {
    expect(
      (boxTruck.anim ?? []).map(channel => `${channel.name}:${channel.kind}`)
    ).toEqual(['position:travel']);
  });

  it('전장을 늘려도 폭은 도로 규격에 고정된다', () => {
    for (const length of [4.5, 7.5, 13]) {
      expect(meshBounds(build({length})).d).toBeCloseTo(2.5, 6);
    }
  });

  // 후문 개도가 커튼을 실제로 걷어 올리는지 — 커튼 아랫단이 올라가고, 다 열면
  // 커튼 자체가 사라져야 개구부가 드러난다.
  it('doorOpen 이 커튼을 걷어 올린다', () => {
    const rearX = -7.5 / 2;
    const closed = curtainLow(build({doorOpen: 0}), rearX);
    const half = curtainLow(build({doorOpen: 0.5}), rearX);
    expect(Number.isFinite(closed)).toBe(true);
    expect(half).toBeGreaterThan(closed);
    expect(curtainLow(build({doorOpen: 1}), rearX)).toBe(Infinity);
  });

  it('치수·개도 극단에서도 바닥을 뚫지 않는다', () => {
    for (const length of [4.5, 13]) {
      for (const height of [2.4, 4.2]) {
        for (const doorOpen of [0, 0.5, 1]) {
          const bounds = meshBounds(build({length, height, doorOpen}));
          expect(
            bounds.min[1],
            `L=${length} H=${height} door=${doorOpen}`
          ).toBeGreaterThan(-0.05);
          // 적재함 상단이 곧 전고여야 도크 셸터 높이 검토가 성립한다.
          expect(bounds.min[1] + bounds.h).toBeCloseTo(height, 6);
        }
      }
    }
  });
});
