import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';

import scaraArm from '@/lib/twin/parametric/builders/scara-arm';

function build(overrides: Record<string, number | string> = {}) {
  return scaraArm.build({
    height: 0.55,
    link1: 0.35,
    link2: 0.3,
    j1: 20,
    j2: 35,
    z: 0.25,
    wrist: 0,
    tool: 'gripper',
    ...overrides,
  });
}

describe('scara-arm', () => {
  it('채널 선언이 파라미터와 이름·종류가 맞는다', () => {
    const channels = scaraArm.anim ?? [];
    expect(channels.map(channel => `${channel.name}:${channel.kind}`)).toEqual([
      'j1:joint',
      'j2:joint',
      'z:lift',
      'wrist:joint',
    ]);
    for (const channel of channels) {
      expect(scaraArm.params).toHaveProperty(channel.name);
    }
  });

  // 퀼 행정 하한이 기둥 높이에 묶여 도구가 바닥에 닿을 수 없는 구조 —
  // 링크·높이·행정 극단 전 조합으로 실측한다.
  it('행정과 링크 극단 조합에서도 바닥을 뚫지 않는다', () => {
    for (const height of [0.3, 1.2]) {
      for (const link1 of [0.15, 0.9]) {
        for (const link2 of [0.15, 0.9]) {
          for (const j1 of [-140, 0, 140]) {
            for (const j2 of [-150, 0, 150]) {
              for (const z of [0, 1]) {
                const bounds = meshBounds(
                  build({height, link1, link2, j1, j2, z, tool: 'gripper'})
                );
                expect(
                  bounds.min[1],
                  `h=${height} l1=${link1} l2=${link2} j1=${j1} j2=${j2} z=${z}`
                ).toBeGreaterThan(-0.05);
              }
            }
          }
        }
      }
    }
  });

  // z=1 이면 퀼과 도구가 내려온 자리(바닥 위 0.05~0.3 대역)에 정점이 생기고,
  // z=0 이면 그 대역이 비어 있어야 한다 — 행정이 실제로 지오메트리를 움직이는지의
  // 실측이다. 대역 하한 0.05 는 바닥 플레이트·기둥 밑단을 걸러 낸다.
  it('z 행정이 퀼을 실제로 승강시킨다', () => {
    const countInBand = (z: number): number => {
      const mesh = build({z, tool: 'welder'});
      let count = 0;
      for (let i = 1; i < mesh.positions.length; i += 3) {
        const y = mesh.positions[i];
        if (y > 0.05 && y < 0.3) {
          count += 1;
        }
      }
      return count;
    };
    expect(countInBand(0)).toBe(0);
    expect(countInBand(1)).toBeGreaterThan(0);
  });

  it('팔을 곧게 펴면 수평 도달이 링크 합과 맞는다', () => {
    const bounds = meshBounds(build({j1: 0, j2: 0, wrist: 0, tool: 'none'}));
    const maxX = bounds.min[0] + bounds.w;
    const armReach = 0.35 + 0.3;
    // 퀼 하우징 반지름(0.055·h)만큼 더 나갈 수 있다.
    expect(maxX).toBeGreaterThan(armReach - 0.01);
    expect(maxX).toBeLessThan(armReach + 0.06 * 0.55);
  });
});
