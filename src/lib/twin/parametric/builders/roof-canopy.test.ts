import {describe, expect, it} from 'vitest';

import {defaultParams} from '@/lib/twin/parametric';
import roofCanopy from '@/lib/twin/parametric/builders/roof-canopy';
import {meshBounds} from '@/lib/twin/parametric/mesh';

function build(params: Record<string, number | string | boolean> = {}) {
  return roofCanopy.build({...defaultParams(roofCanopy), ...params});
}

describe('roof-canopy', () => {
  it('파라미터가 실제 치수를 정한다', () => {
    const bounds = meshBounds(build({width: 12, depth: 9, height: 6, pitch: 0}));

    expect(bounds.w).toBeCloseTo(12, 0);
    expect(bounds.d).toBeCloseTo(9, 0);
    expect(bounds.h).toBeGreaterThan(6);
  });

  // 덮개만 있고 받치는 것이 없으면 지붕이 허공에 뜬 판으로 읽힌다.
  it('기둥을 끄면 정점이 준다', () => {
    const withColumns = build({columns: true}).positions.length;
    const without = build({columns: false}).positions.length;
    expect(without).toBeLessThan(withColumns);
  });

  it('물매를 주면 지붕이 기운다', () => {
    expect(meshBounds(build({pitch: 30})).h).toBeGreaterThan(
      meshBounds(build({pitch: 0})).h
    );
  });

  // 지붕을 놓았는데 그 밑이 검어지면 놓지 않느니만 못하다.
  it('덮개 아래를 밝히는 실내 보정을 낸다', () => {
    expect(build().environment?.interior?.ambient).toBeGreaterThan(0);
    expect(build().environment?.interior?.shafts).toBeUndefined();
  });

  it('바닥 위에 선다', () => {
    expect(meshBounds(build({pitch: 30})).min[1]).toBeGreaterThan(-0.05);
  });

  // 물매만큼 판을 올리지 않으면 깊은 지붕의 낮은 쪽이 바닥을 뚫고, 기둥이 음수 높이로 뒤집힌다.
  it('깊고 물매가 큰 지붕도 바닥 위에 서고 기둥이 선다', () => {
    expect(
      meshBounds(build({depth: 40, height: 2.2, pitch: 30})).min[1]
    ).toBeGreaterThan(-0.05);
  });

  it('물매를 주어도 낮은 쪽 처마는 물매가 없을 때의 높이 아래로 내려가지 않는다', () => {
    for (const depth of [6, 20, 40]) {
      const flat = meshBounds(build({depth, pitch: 0, columns: false})).min[1];
      for (const pitch of [8, 15, 30]) {
        expect(
          meshBounds(build({depth, pitch, columns: false})).min[1],
          `depth ${depth} pitch ${pitch}`
        ).toBeGreaterThan(flat - 0.05);
      }
    }
  });
});
