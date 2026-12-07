import {describe, expect, it} from 'vitest';

import {defaultParams} from '@/lib/twin/parametric';
import skylineBackdrop from '@/lib/twin/parametric/builders/skyline-backdrop';
import {meshBounds} from '@/lib/twin/parametric/mesh';

function build(params: Record<string, number | string | boolean> = {}) {
  return skylineBackdrop.build({...defaultParams(skylineBackdrop), ...params});
}

describe('skyline-backdrop', () => {
  // 프레임마다 새로 뽑으면 지평선이 끓고, 저장하지 않으면 새로 고칠 때마다 다른
  // 도시가 된다.
  it('같은 시드는 같은 지평선을 만든다', () => {
    expect(build({seed: 42}).positions).toEqual(build({seed: 42}).positions);
    expect(build({seed: 42}).positions.length).not.toBe(
      build({seed: 43}).positions.length
    );
  });

  it('양식마다 다른 실루엣을 만든다', () => {
    const sizes = ['industrial', 'urban', 'hills'].map(
      style => build({style}).positions.length
    );
    expect(new Set(sizes).size).toBeGreaterThan(1);
  });

  it('밀도를 올리면 실루엣이 는다', () => {
    expect(build({density: 1}).positions.length).toBeGreaterThan(
      build({density: 0.2}).positions.length
    );
  });

  // 빈 메시는 노드가 사라진 것처럼 보인다 — 트리에는 남아 있는데 화면에 없다.
  it('none·밀도 0 은 표시만 남기고 기즈모가 된다', () => {
    const cases: Record<string, string | number | boolean>[] = [
      {style: 'none'},
      {density: 0},
    ];
    for (const params of cases) {
      const mesh = build(params);
      expect(mesh.positions.length).toBeGreaterThan(0);
      expect(mesh.environment?.gizmo).toBe(true);
    }
  });

  it('반경이 링 크기를 정하고 명세에 실린다', () => {
    const near = build({radius: 150});
    const far = build({radius: 700});

    expect(near.environment?.backdrop?.radius).toBe(150);
    expect(far.environment?.backdrop?.radius).toBe(700);
    expect(meshBounds(far).w).toBeGreaterThan(meshBounds(near).w);
  });

  it('링이 원점을 둘러싼다', () => {
    const bounds = meshBounds(build({radius: 300}));
    // 사방으로 뻗어야 배경막이 아니라 지평선이다.
    expect(bounds.min[0]).toBeLessThan(-200);
    expect(bounds.min[2]).toBeLessThan(-200);
    expect(bounds.w).toBeGreaterThan(400);
  });

  it('바닥 위에 선다', () => {
    for (const style of ['industrial', 'urban', 'hills']) {
      expect(meshBounds(build({style})).min[1]).toBeGreaterThan(-0.05);
    }
  });
});
