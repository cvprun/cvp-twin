import {describe, expect, it} from 'vitest';

import {defaultParams} from '@/lib/twin/parametric';
import treeline from '@/lib/twin/parametric/builders/treeline';
import {materialOrder} from '@/lib/twin/parametric/geometry';
import {meshBounds} from '@/lib/twin/parametric/mesh';

function build(params: Record<string, number | string | boolean> = {}) {
  return treeline.build({...defaultParams(treeline), ...params});
}

describe('treeline', () => {
  it('길이와 간격이 나무 수를 정한다', () => {
    const sparse = build({length: 40, spacing: 10}).positions.length;
    const dense = build({length: 40, spacing: 4}).positions.length;
    expect(dense).toBeGreaterThan(sparse);
  });

  it('줄을 늘리면 그만큼 는다', () => {
    const one = build({rows: 1}).positions.length;
    const three = build({rows: 3}).positions.length;
    expect(three).toBeCloseTo(one * 3, -3);
  });

  it('같은 시드는 같은 배열을 만든다', () => {
    expect(build({seed: 9}).positions).toEqual(build({seed: 9}).positions);
  });

  // 설비 팔레트(슬레이트·강철)로 나무를 칠하면 배경이 회색 덩어리가 된다.
  it('잎에 foliage 재질을 쓴다', () => {
    expect(materialOrder(build())).toContain('foliage');
  });

  it('줄의 중심이 원점이다', () => {
    const bounds = meshBounds(build({length: 40, spacing: 5, rows: 1}));
    expect(bounds.min[0]).toBeCloseTo(-bounds.w / 2, 0);
  });

  it('바닥 위에 선다', () => {
    expect(meshBounds(build()).min[1]).toBeGreaterThan(-0.05);
  });
});
