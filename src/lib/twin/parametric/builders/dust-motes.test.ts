import {describe, expect, it} from 'vitest';

import {defaultParams} from '@/lib/twin/parametric';
import dustMotes from '@/lib/twin/parametric/builders/dust-motes';
import {meshBounds} from '@/lib/twin/parametric/mesh';

function build(params: Record<string, number | string | boolean> = {}) {
  return dustMotes.build({...defaultParams(dustMotes), ...params});
}

describe('dust-motes', () => {
  it('파라미터를 파티클 명세로 싣는다', () => {
    const mesh = build({count: 1500, radius: 40, height: 12, size: 0.08, speed: 0.5});

    expect(mesh.environment?.particles).toEqual({
      count: 1500,
      radius: 40,
      height: 12,
      size: 0.08,
      speed: 0.5,
    });
  });

  // 실제 알갱이는 스테이지가 뿌린다. 여기 메시는 "먼지가 켜져 있다" 를 알리는
  // 편집 도구라, 현장에 떠 있으면 안 된다.
  it('기즈모다', () => {
    expect(build().environment?.gizmo).toBe(true);
  });

  it('개수를 바꿔도 기즈모 크기는 그대로다', () => {
    expect(meshBounds(build({count: 100})).h).toBeCloseTo(
      meshBounds(build({count: 3000})).h
    );
  });

  it('바닥 위에 선다', () => {
    expect(meshBounds(build()).min[1]).toBeGreaterThan(-0.05);
  });
});
