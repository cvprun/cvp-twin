import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {
  MaterialKey,
  MeshData,
  ParametricBuilder,
} from '@/lib/twin/parametric/types';

import turningRoller from '@/lib/twin/parametric/builders/turning-roller';
import weldingColumnBoom from '@/lib/twin/parametric/builders/welding-column-boom';
import weldingPositioner from '@/lib/twin/parametric/builders/welding-positioner';

function expectChannelsBackedByParams(builder: ParametricBuilder): void {
  for (const channel of builder.anim ?? []) {
    if (channel.kind !== 'lift' && channel.kind !== 'joint') {
      continue;
    }
    const def = builder.params[channel.name];
    expect(def, `${builder.id}.${channel.name}`).toBeDefined();
    expect(def.kind).toBe('number');
  }
}

/**
 * 한 재질이 차지하는 정점들의 무게중심. 회전 연출은 "무엇이 어디로 갔는가"로만
 * 검증되는데, 표식(warning)은 이 설비들에서 회전각을 읽는 눈금 그 자체라 재질로
 * 집어내는 것이 가장 곧다.
 */
function centroidOf(mesh: MeshData, material: MaterialKey): [number, number, number] {
  const sum = [0, 0, 0];
  let count = 0;
  for (const group of mesh.groups) {
    if (group.material !== material) {
      continue;
    }
    for (let v = group.start; v < group.start + group.count; v++) {
      sum[0] += mesh.positions[v * 3];
      sum[1] += mesh.positions[v * 3 + 1];
      sum[2] += mesh.positions[v * 3 + 2];
      count++;
    }
  }
  return count === 0 ? [0, 0, 0] : [sum[0] / count, sum[1] / count, sum[2] / count];
}

function lowestBeyondX(mesh: MeshData, from: number): number {
  let low = Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    if (mesh.positions[i] >= from) {
      low = Math.min(low, mesh.positions[i + 1]);
    }
  }
  return low;
}

function extentX(mesh: MeshData): number {
  let max = -Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    max = Math.max(max, mesh.positions[i]);
  }
  return max;
}

describe('welding-column-boom', () => {
  const base = {
    columnHeight: 4,
    boomLength: 3,
    slew: 0,
    boomLift: 0.4,
    boomExtend: 0.5,
    rails: false,
  };

  it('선회·승강·신축이 전부 파라미터에 물려 있다', () => {
    expect((weldingColumnBoom.anim ?? []).map(c => `${c.name}:${c.kind}`)).toEqual([
      'slew:joint',
      'boomLift:lift',
      'boomExtend:lift',
    ]);
    expectChannelsBackedByParams(weldingColumnBoom);
  });

  // 선회는 컬럼 축을 도는 것이라 도달 반경이 변하면 안 된다.
  it('선회해도 도달 반경이 일정하다', () => {
    const radii = [-180, -90, 0, 90, 180].map(slew => {
      const bounds = meshBounds(weldingColumnBoom.build({...base, slew}));
      return Math.max(bounds.w, bounds.d);
    });
    for (const radius of radii) {
      expect(radius).toBeCloseTo(radii[0], 1);
    }
  });

  it('신축이 도달을 늘린다', () => {
    const reaches = [0, 0.5, 1].map(boomExtend =>
      extentX(weldingColumnBoom.build({...base, boomExtend}))
    );
    expect(reaches[1]).toBeGreaterThan(reaches[0]);
    expect(reaches[2]).toBeGreaterThan(reaches[1]);
  });

  // 승강은 크레인 hoist 와 같은 방향이다 — 값이 커질수록 내려간다.
  it('boomLift 가 커질수록 헤드가 내려간다', () => {
    const heads = [0, 0.5, 1].map(boomLift =>
      lowestBeyondX(weldingColumnBoom.build({...base, boomLift}), 1.2)
    );
    expect(heads[1]).toBeLessThan(heads[0]);
    expect(heads[2]).toBeLessThan(heads[1]);
    expect(heads[2]).toBeGreaterThan(0);
  });

  it('치수 극단에서도 토치가 바닥 위에 있다', () => {
    for (const columnHeight of [2, 4, 9]) {
      for (const boomLength of [1, 7]) {
        for (const slew of [0, 45, 180]) {
          const mesh = weldingColumnBoom.build({
            ...base,
            columnHeight,
            boomLength,
            slew,
            boomLift: 1,
            boomExtend: 1,
          });
          const label = `${columnHeight}/${boomLength}/${slew}`;
          expect(meshBounds(mesh).min[1], label).toBeGreaterThan(-0.05);
        }
      }
    }
  });
});

describe('welding-positioner', () => {
  const base = {diameter: 1.2, height: 0.9, tilt: 30, rotate: 0, chuck: false};

  it('틸트·회전이 파라미터에 물려 있다', () => {
    expect((weldingPositioner.anim ?? []).map(c => `${c.name}:${c.kind}`)).toEqual([
      'tilt:joint',
      'rotate:joint',
    ]);
    expectChannelsBackedByParams(weldingPositioner);
  });

  /**
   * 회전은 **기울어진 테이블 축** 둘레다. 세계 축 둘레로 잘못 합성하면 기운
   * 상태에서 표식이 원이 아닌 타원을 그리며 축을 벗어난다 — 그래서 기운 채로 잰다.
   */
  it('회전이 표식을 테이블 축 둘레로 돌린다', () => {
    const marks = [0, 90, 180, 270].map(rotate =>
      centroidOf(weldingPositioner.build({...base, rotate}), 'warning')
    );
    const pivot = [0, Math.max(base.height, base.diameter / 2 + 0.3), 0];
    const radius = (m: number[]) =>
      Math.hypot(m[0] - pivot[0], m[1] - pivot[1], m[2] - pivot[2]);

    for (const mark of marks) {
      expect(radius(mark)).toBeCloseTo(radius(marks[0]), 3);
    }
    // 반 바퀴 돌면 축을 사이에 두고 반대편으로 간다.
    expect(marks[2][0]).toBeLessThan(marks[0][0]);
    expect(marks[1][2]).not.toBeCloseTo(marks[3][2], 2);
  });

  it('틸트가 테이블을 세운다', () => {
    const top = (tilt: number) => {
      const bounds = meshBounds(weldingPositioner.build({...base, tilt}));
      return bounds.min[1] + bounds.h;
    };
    expect(top(90)).toBeGreaterThan(top(0));
  });

  /**
   * 90° 넘게 눕히면 테이블이 피벗 아래로 내려온다. 피벗 높이를 반지름보다 낮게
   * 잡으면 어떤 파라미터 조합으로도 바닥을 뚫으므로, 극단 조합 전부를 훑는다.
   */
  it('어떤 틸트·지름에서도 바닥을 뚫지 않는다', () => {
    for (const diameter of [0.4, 1.2, 3]) {
      for (const height of [0.4, 2.2]) {
        for (const tilt of [0, 45, 90, 135]) {
          for (const chuck of [false, true]) {
            const bounds = meshBounds(
              weldingPositioner.build({...base, diameter, height, tilt, chuck})
            );
            expect(
              bounds.min[1],
              `${diameter}/${height}/${tilt}/${chuck}`
            ).toBeGreaterThan(-0.05);
          }
        }
      }
    }
  });
});

describe('turning-roller', () => {
  const base = {
    rollerDiameter: 0.35,
    spacing: 0.6,
    width: 0.2,
    rotate: 0,
    driven: true,
    rails: true,
  };

  it('회전이 파라미터에 물려 있다', () => {
    expect((turningRoller.anim ?? []).map(c => `${c.name}:${c.kind}`)).toEqual([
      'rotate:joint',
    ]);
    expectChannelsBackedByParams(turningRoller);
  });

  it('벌림이 롤러 간격을 정한다', () => {
    const depths = [0.2, 0.6, 1.8].map(
      spacing => meshBounds(turningRoller.build({...base, spacing})).d
    );
    expect(depths[1]).toBeGreaterThan(depths[0]);
    expect(depths[2]).toBeGreaterThan(depths[1]);
  });

  // 민무늬 원기둥은 돌아도 도는 것으로 보이지 않는다. 림 마커가 그 표시라,
  // 마커가 실제로 림을 따라 도는지가 이 채널이 살아 있다는 증거다.
  it('회전각이 림 마커를 돌린다', () => {
    const heights = [0, 90, 180].map(
      rotate => centroidOf(turningRoller.build({...base, rotate}), 'warning')[1]
    );
    expect(heights[1]).toBeLessThan(heights[0]);
    expect(heights[2]).toBeLessThan(heights[1]);
  });

  it('구동을 끄면 프레임이 줄어든다', () => {
    const driven = turningRoller.build({...base, driven: true});
    const idle = turningRoller.build({...base, driven: false});
    expect(idle.positions.length).toBeLessThan(driven.positions.length);
    expect(meshBounds(idle).w).toBeLessThanOrEqual(meshBounds(driven).w);
  });

  it('치수 극단에서도 바닥에 앉는다', () => {
    for (const rollerDiameter of [0.15, 0.9]) {
      for (const spacing of [0.2, 1.8]) {
        for (const rails of [false, true]) {
          const bounds = meshBounds(
            turningRoller.build({...base, rollerDiameter, spacing, rails})
          );
          const label = `${rollerDiameter}/${spacing}/${rails}`;
          expect(bounds.min[1], label).toBeGreaterThan(-0.05);
        }
      }
    }
  });
});
