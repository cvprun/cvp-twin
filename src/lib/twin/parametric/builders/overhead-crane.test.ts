import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {MeshData, ParametricBuilder} from '@/lib/twin/parametric/types';

import asrsCrane from '@/lib/twin/parametric/builders/asrs-crane';
import dockLeveler from '@/lib/twin/parametric/builders/dock-leveler';
import jibCrane from '@/lib/twin/parametric/builders/jib-crane';
import overheadCrane from '@/lib/twin/parametric/builders/overhead-crane';

/** 지정한 x 구간 안의 최저 정점. 후크·캐리지를 구조물과 분리해서 잰다. */
function lowestBetween(mesh: MeshData, from: number, to: number): number {
  let low = Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const x = mesh.positions[i];
    if (x >= from && x <= to) {
      low = Math.min(low, mesh.positions[i + 1]);
    }
  }
  return low;
}

/**
 * lift 채널은 같은 이름의 number 파라미터를 덮어써야 값이 반영된다. 이름이
 * 어긋나면 바인딩을 걸어도 아무 일이 없고, 화면만 보고는 알 수 없다.
 */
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

describe('overhead-crane', () => {
  const base = {span: 12, runway: 16, height: 7, bridge: 0.5, trolley: 0.5, hoist: 0.3};

  it('세 축이 전부 파라미터에 물려 있다', () => {
    expect((overheadCrane.anim ?? []).map(c => c.name)).toEqual([
      'bridge',
      'trolley',
      'hoist',
    ]);
    expectChannelsBackedByParams(overheadCrane);
  });

  // 런웨이를 포함하므로, 브리지가 어디에 있든 전체 발자국은 그대로여야 한다 —
  // 크레인이 움직일 때마다 스냅 격자가 달라지면 배치를 신뢰할 수 없다.
  it('브리지·트롤리가 움직여도 발자국이 그대로다', () => {
    const at0 = meshBounds(overheadCrane.build({...base, bridge: 0, trolley: 0}));
    const at1 = meshBounds(overheadCrane.build({...base, bridge: 1, trolley: 1}));
    expect(at1.w).toBeCloseTo(at0.w, 6);
    expect(at1.d).toBeCloseTo(at0.d, 6);
    expect(at1.h).toBeCloseTo(at0.h, 6);
  });

  it('hoist 가 후크를 단조로 내린다', () => {
    const hooks = [0, 0.5, 1].map(hoist => {
      const mesh = overheadCrane.build({...base, hoist});
      // 브리지가 가운데(bridge 0.5)라 그 근처만 본다.
      return lowestBetween(mesh, -1.5, 1.5);
    });
    expect(hooks[1]).toBeLessThan(hooks[0]);
    expect(hooks[2]).toBeLessThan(hooks[1]);
    expect(hooks[2]).toBeGreaterThan(0);
  });

  it('치수 극단에서도 바닥에 선다', () => {
    for (const span of [4, 30]) {
      for (const runway of [6, 60]) {
        for (const height of [3.5, 14]) {
          const bounds = meshBounds(
            overheadCrane.build({...base, span, runway, height, hoist: 1})
          );
          expect(bounds.min[1], `${span}/${runway}/${height}`).toBeGreaterThan(-0.05);
        }
      }
    }
  });
});

describe('jib-crane', () => {
  it('선회·트롤리·인양이 전부 파라미터에 물려 있다', () => {
    expect((jibCrane.anim ?? []).map(c => `${c.name}:${c.kind}`)).toEqual([
      'slew:joint',
      'trolley:lift',
      'hoist:lift',
    ]);
    expectChannelsBackedByParams(jibCrane);
  });

  // 선회는 기둥을 축으로 도는 것이라 발자국의 지름이 변하면 안 된다.
  it('선회해도 도달 반경이 일정하다', () => {
    const radii = [-180, -90, 0, 90, 180].map(slew => {
      const bounds = meshBounds(
        jibCrane.build({boomLength: 3, height: 3.4, slew, trolley: 1, hoist: 0.4})
      );
      return Math.max(bounds.w, bounds.d);
    });
    for (const r of radii) {
      expect(r).toBeCloseTo(radii[0], 1);
    }
  });

  it('붐·높이 극단에서도 후크가 바닥 위에 있다', () => {
    for (const boomLength of [1.5, 8]) {
      for (const height of [2, 7]) {
        const bounds = meshBounds(
          jibCrane.build({boomLength, height, slew: 30, trolley: 1, hoist: 1})
        );
        expect(bounds.min[1], `${boomLength}/${height}`).toBeGreaterThan(-0.05);
      }
    }
  });
});

describe('asrs-crane', () => {
  it('주행·승강이 파라미터에 물려 있다', () => {
    expect((asrsCrane.anim ?? []).map(c => c.name)).toEqual(['aisle', 'carriage']);
    expectChannelsBackedByParams(asrsCrane);
  });

  it('통로를 달려도 레일 길이가 발자국을 정한다', () => {
    for (const aisle of [0, 0.5, 1]) {
      const bounds = meshBounds(
        asrsCrane.build({railLength: 20, height: 8, aisle, carriage: 0.5})
      );
      expect(bounds.w, `aisle=${aisle}`).toBeCloseTo(20, 1);
    }
  });

  it('캐리지가 마스트 안에서만 오르내린다', () => {
    const height = 8;
    for (const carriage of [0, 0.5, 1]) {
      const bounds = meshBounds(
        asrsCrane.build({railLength: 20, height, aisle: 0.4, carriage})
      );
      expect(bounds.min[1] + bounds.h, `carriage=${carriage}`).toBeLessThanOrEqual(
        height + 0.2
      );
    }
  });
});

describe('dock-leveler', () => {
  it('램프가 단조로 올라가고 바닥 아래로 내려가지 않는다', () => {
    const tops = [0, 0.5, 1].map(ramp => {
      const bounds = meshBounds(dockLeveler.build({width: 2, length: 2.5, ramp}));
      expect(bounds.min[1], `ramp=${ramp}`).toBeGreaterThan(-0.05);
      return bounds.min[1] + bounds.h;
    });
    expect(tops[1]).toBeGreaterThan(tops[0]);
    expect(tops[2]).toBeGreaterThan(tops[1]);
  });
});
