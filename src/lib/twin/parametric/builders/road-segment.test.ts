import {describe, expect, it} from 'vitest';

import {defaultParams} from '@/lib/twin/parametric';
import roadSegment from '@/lib/twin/parametric/builders/road-segment';
import {materialOrder} from '@/lib/twin/parametric/geometry';
import {meshBounds} from '@/lib/twin/parametric/mesh';

function build(params: Record<string, number | string | boolean> = {}) {
  return roadSegment.build({...defaultParams(roadSegment), ...params});
}

describe('road-segment', () => {
  it('차로 수가 폭을, 길이가 길이를 정한다', () => {
    const two = meshBounds(build({lanes: 2, length: 40, curb: false}));
    const four = meshBounds(build({lanes: 4, length: 40, curb: false}));

    expect(four.w).toBeCloseTo(two.w * 2, 1);
    expect(two.d).toBeCloseTo(40, 0);
  });

  it('노면 표시를 끄면 도료를 쓰지 않는다', () => {
    expect(materialOrder(build({markings: 'none'}))).not.toContain('paint');
    expect(materialOrder(build({markings: 'center'}))).toContain('paint');
    expect(materialOrder(build({markings: 'parking'}))).toContain('paint');
  });

  it('차로가 늘면 파선이 는다', () => {
    const two = build({lanes: 2, markings: 'center'}).positions.length;
    const four = build({lanes: 4, markings: 'center'}).positions.length;
    expect(four).toBeGreaterThan(two);
  });

  it('연석을 켜면 폭이 넓어진다', () => {
    expect(meshBounds(build({curb: true})).w).toBeGreaterThan(
      meshBounds(build({curb: false})).w
    );
  });

  // 바닥(`ground-plane`)이 y = −0.01 에 깔린다. 길이 그보다 낮으면 겹쳐 깜빡인다.
  it('바닥 위에 얇게 얹힌다', () => {
    const bounds = meshBounds(build({curb: false}));
    expect(bounds.min[1]).toBeGreaterThanOrEqual(0);
    expect(bounds.h).toBeLessThan(0.05);
  });
});
