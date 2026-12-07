import {describe, expect, it} from 'vitest';

import {defaultParams} from '@/lib/twin/parametric';
import floorMarkings from '@/lib/twin/parametric/builders/floor-markings';
import {materialOrder} from '@/lib/twin/parametric/geometry';
import {meshBounds} from '@/lib/twin/parametric/mesh';

function build(params: Record<string, number | string | boolean> = {}) {
  return floorMarkings.build({...defaultParams(floorMarkings), ...params});
}

describe('floor-markings', () => {
  it('무늬 네 가지가 서로 다른 그림을 낸다', () => {
    const sizes = ['walkway', 'hatch', 'keepout', 'crossing'].map(
      pattern => build({pattern}).positions.length
    );
    expect(new Set(sizes).size).toBe(4);
  });

  it('흰색은 도료, 노랑은 경고, 빨강은 신호 적색 재질을 쓴다', () => {
    expect(materialOrder(build({color: 'white'}))).toEqual(['paint']);
    expect(materialOrder(build({color: 'yellow'}))).toEqual(['warning']);
    expect(materialOrder(build({color: 'red'}))).toEqual(['signal']);
  });

  // 바닥(`ground-plane`)이 y = −0.01 에 깔린다. 도색이 그보다 낮거나 두꺼우면
  // 겹쳐 깜빡인다.
  it('바닥 위에 얇게 얹힌다', () => {
    for (const pattern of ['walkway', 'hatch', 'keepout', 'crossing']) {
      const bounds = meshBounds(build({pattern}));
      expect(bounds.min[1]).toBeGreaterThanOrEqual(0);
      expect(bounds.h).toBeLessThan(0.02);
    }
  });

  it('치수가 표시 범위를 정한다', () => {
    const bounds = meshBounds(build({pattern: 'keepout', width: 6, depth: 12}));
    expect(bounds.w).toBeCloseTo(6, 1);
    expect(bounds.d).toBeCloseTo(12, 1);
  });

  it('횡단보도는 길이를 늘리면 띠가 는다', () => {
    expect(build({pattern: 'crossing', depth: 20}).positions.length).toBeGreaterThan(
      build({pattern: 'crossing', depth: 4}).positions.length
    );
  });
});
