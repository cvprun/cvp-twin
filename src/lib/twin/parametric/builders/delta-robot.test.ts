import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {MeshData} from '@/lib/twin/parametric/types';

import deltaRobot from '@/lib/twin/parametric/builders/delta-robot';

function build(overrides: Record<string, number | string> = {}) {
  return deltaRobot.build({
    width: 1.6,
    height: 2.2,
    armLength: 0.45,
    lift: 0.3,
    tool: 'suction',
    ...overrides,
  });
}

/** 중심축 근처(이펙터 플랫폼·도구)의 최저 정점. 프레임 기둥과 분리해서 잰다. */
function lowestNearAxis(mesh: MeshData, radius: number): number {
  let lowest = Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const x = mesh.positions[i];
    const z = mesh.positions[i + 2];
    if (x * x + z * z <= radius * radius) {
      lowest = Math.min(lowest, mesh.positions[i + 1]);
    }
  }
  return lowest;
}

describe('delta-robot', () => {
  it('lift 채널 하나를 선언하고 파라미터와 이름이 맞는다', () => {
    const channels = deltaRobot.anim ?? [];
    expect(channels.map(channel => `${channel.name}:${channel.kind}`)).toEqual([
      'lift:lift',
    ]);
    expect(deltaRobot.params).toHaveProperty('lift');
  });

  // 행정이 실제로 이펙터를 내리는지 — 중심축 표본의 최저점이 lift 에 대해
  // 단조 감소해야 한다.
  it('lift 가 이펙터를 단조로 하강시킨다', () => {
    const depths = [0, 0.25, 0.5, 0.75, 1].map(lift =>
      lowestNearAxis(build({lift}), 0.2)
    );
    for (let i = 1; i < depths.length; i++) {
      expect(depths[i], `lift=${i * 0.25}`).toBeLessThan(depths[i - 1]);
    }
  });

  // 프레임이 짧고 암이 긴 극단 조합은 행정 창이 바닥 여유에 잠식되는
  // 경로(depthFloor 클램프)까지 들어간다 — 전 조합에서 바닥 위여야 한다.
  it('치수·행정 극단 조합에서도 바닥을 뚫지 않는다', () => {
    for (const width of [1, 3]) {
      for (const height of [1.5, 3.5]) {
        for (const armLength of [0.3, 0.8]) {
          for (const lift of [0, 1]) {
            for (const tool of ['suction', 'gripper'] as const) {
              const bounds = meshBounds(build({width, height, armLength, lift, tool}));
              expect(
                bounds.min[1],
                `w=${width} h=${height} arm=${armLength} lift=${lift} tool=${tool}`
              ).toBeGreaterThan(-0.05);
            }
          }
        }
      }
    }
  });

  // 발자국을 벗어날 수 있는 것은 기둥 앵커 패드(기둥의 1.6배 폭)뿐이어야 한다 —
  // 이펙터·암·로드가 프레임 밖으로 나오면 스냅 배치가 이웃 설비와 겹친다.
  it('이펙터와 도구가 프레임 발자국(+패드 여유) 밖으로 나가지 않는다', () => {
    const padOverhang = 2 * (0.05 * 1.6 * 0.3);
    const bounds = meshBounds(build({lift: 1}));
    expect(bounds.w).toBeLessThanOrEqual(1.6 + padOverhang + 1e-6);
    expect(bounds.d).toBeLessThanOrEqual(1.6 + padOverhang + 1e-6);
  });

  it('프레임 높이가 곧 에셋 높이다', () => {
    const bounds = meshBounds(build({height: 2.2}));
    expect(bounds.min[1] + bounds.h).toBeCloseTo(2.2, 6);
  });
});
