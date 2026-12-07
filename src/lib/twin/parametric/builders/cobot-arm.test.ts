import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';

import cobotArm from '@/lib/twin/parametric/builders/cobot-arm';

/**
 * 관절 극단 스윕은 메시를 수백 번 짓는다. 주물 외형(모서리 깎은 상자 · 회전체)으로
 * 정점이 늘어 병렬 시험 부하에서는 기본 5 초를 넘길 수 있다 — 단언은 그대로 두고
 * 시간 한도만 늘린다.
 */
const SWEEP_TIMEOUT = 30_000;

describe('cobot-arm', () => {
  it('여섯 관절 전부를 joint 채널로 선언하고 파라미터와 이름이 맞는다', () => {
    const names = (cobotArm.anim ?? []).map(channel => channel.name);
    expect(names).toEqual(['j1', 'j2', 'j3', 'j4', 'j5', 'j6']);
    for (const channel of cobotArm.anim ?? []) {
      expect(channel.kind).toBe('joint');
      expect(cobotArm.params).toHaveProperty(channel.name);
    }
  });

  // robot-arm 과 같은 2단 바닥 리밋을 쓰지만 링크 비율·베이스 높이가 달라
  // 리밋 계수가 이 빌더에 맞는지는 따로 실측해야 한다.
  it(
    '관절 극단 조합에서도 바닥을 뚫지 않는다',
    () => {
      for (const reach of [0.9, 1.8]) {
        for (const j2 of [-90, -45, 0, 45, 90]) {
          for (const j3 of [-160, -80, 0, 80, 160]) {
            for (const j4 of [-180, -90, 0, 90]) {
              for (const j5 of [-120, -60, 0, 60, 120]) {
                const bounds = meshBounds(
                  cobotArm.build({
                    reach,
                    j1: 0,
                    j2,
                    j3,
                    j4,
                    j5,
                    j6: 0,
                    tool: 'gripper',
                  })
                );
                expect(
                  bounds.min[1],
                  `reach=${reach} j2=${j2} j3=${j3} j4=${j4} j5=${j5}`
                ).toBeGreaterThan(-0.05);
              }
            }
          }
        }
      }
    },
    SWEEP_TIMEOUT
  );

  // 어깨 오프셋 없는 일렬 체인: 곧게 펴면 어깨 높이 + reach 에 플랜지가 닿는다.
  it('완전히 폈을 때 도달 높이가 reach 와 맞는다', () => {
    const reach = 1.2;
    const bounds = meshBounds(
      cobotArm.build({
        reach,
        j1: 0,
        j2: 0,
        j3: 0,
        j4: 0,
        j5: 0,
        j6: 0,
        tool: 'none',
      })
    );
    const top = bounds.min[1] + bounds.h;
    const shoulderY = 0.02 + 0.1 * reach + 0.065 * reach;
    expect(top).toBeGreaterThan(shoulderY + reach - 0.03 * reach);
    expect(top).toBeLessThan(shoulderY + reach + 0.05 * reach);
  });
});
