import {describe, expect, it} from 'vitest';

import {defaultParams} from '@/lib/twin/parametric';
import highBayLight from '@/lib/twin/parametric/builders/high-bay-light';
import {materialOrder} from '@/lib/twin/parametric/geometry';
import {meshBounds} from '@/lib/twin/parametric/mesh';

function build(params: Record<string, number | string | boolean> = {}) {
  return highBayLight.build({...defaultParams(highBayLight), ...params});
}

describe('high-bay-light', () => {
  it('개수만큼 등을 단다', () => {
    const one = build({count: 1}).positions.length;
    const four = build({count: 4}).positions.length;
    expect(four).toBe(one * 4);
  });

  // 노드를 놓은 자리가 줄 한쪽 끝이면 천장 가운데에 달려던 줄이 어긋난다.
  it('줄의 중심이 원점이다', () => {
    const bounds = meshBounds(build({count: 4, spacing: 6}));
    expect(bounds.min[2]).toBeCloseTo(-bounds.d / 2, 1);
  });

  it('간격이 줄 길이를 정한다', () => {
    expect(meshBounds(build({count: 4, spacing: 10})).d).toBeGreaterThan(
      meshBounds(build({count: 4, spacing: 3})).d
    );
  });

  it('lamp 재질로 켜져 보인다', () => {
    expect(materialOrder(build())).toContain('lamp');
  });

  it('개수에 비례해 실내 보정을 낸다', () => {
    expect(build({count: 2}).environment?.interior?.ambient).toBeCloseTo(0.08);
    expect(build({count: 12}).environment?.interior?.ambient).toBeCloseTo(0.48);
  });

  it('바닥 위에 선다', () => {
    expect(meshBounds(build()).min[1]).toBeGreaterThan(-0.05);
  });
});
