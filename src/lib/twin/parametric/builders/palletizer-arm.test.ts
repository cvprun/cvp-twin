import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {MeshData} from '@/lib/twin/parametric/types';

import palletizerArm from '@/lib/twin/parametric/builders/palletizer-arm';

const RAD = Math.PI / 180;

function build(overrides: Record<string, number | string> = {}) {
  return palletizerArm.build({
    reach: 2.4,
    j1: 0,
    j2: -35,
    j3: 55,
    wrist: 0,
    tool: 'suction',
    ...overrides,
  });
}

/** 빌더와 같은 링크 비율로 계산한 손목 위치. j1=0 가정(x-y 평면). */
function wristOf(reach: number, j2: number, j3: number): {x: number; y: number} {
  const a2 = -j2 * RAD;
  const a3 = a2 + j3 * RAD;
  const shoulderY = 0.04 + 0.28 * reach + 0.1 * reach;
  return {
    x: 0.08 * reach + Math.sin(a2) * 0.42 * reach + Math.sin(a3) * 0.4 * reach,
    y: shoulderY + Math.cos(a2) * 0.42 * reach + Math.cos(a3) * 0.4 * reach,
  };
}

/** 손목 XZ 반경 안(도구·손목 조립부)의 최저 정점. 베이스와 분리해서 잰다. */
function lowestNear(mesh: MeshData, x: number, z: number, radius: number): number {
  let lowest = Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const dx = mesh.positions[i] - x;
    const dz = mesh.positions[i + 2] - z;
    if (dx * dx + dz * dz <= radius * radius) {
      lowest = Math.min(lowest, mesh.positions[i + 1]);
    }
  }
  return lowest;
}

describe('palletizer-arm', () => {
  it('네 채널 전부 joint 이고 파라미터와 이름이 맞는다', () => {
    const channels = palletizerArm.anim ?? [];
    expect(channels.map(channel => channel.name)).toEqual(['j1', 'j2', 'j3', 'wrist']);
    for (const channel of channels) {
      expect(channel.kind).toBe('joint');
      expect(palletizerArm.params).toHaveProperty(channel.name);
    }
  });

  // 평행 링크의 정체성 검증 — 어깨·팔꿈치가 어떻게 꺾여도 도구 최저점과 손목의
  // 거리(드롭 + 도구 길이)가 변하지 않아야 손목이 수평을 유지한 것이다.
  it('손목이 항상 수평을 유지한다(도구 깊이 불변)', () => {
    const reach = 2.4;
    const poses = [
      {j2: -20, j3: 30},
      {j2: -50, j3: 70},
      {j2: -35, j3: 10},
    ];
    const depths = poses.map(pose => {
      const wrist = wristOf(reach, pose.j2, pose.j3);
      const mesh = build({...pose, tool: 'suction'});
      // 반경 0.2·reach — 도구·손목 조립부는 다 들어오고 터릿 림은 걸리지 않는다.
      return wrist.y - lowestNear(mesh, wrist.x, 0, 0.2 * reach);
    });
    for (const depth of depths.slice(1)) {
      expect(depth).toBeCloseTo(depths[0], 6);
    }
  });

  it('관절 극단 조합에서도 바닥을 뚫지 않는다', () => {
    for (const reach of [1.2, 4]) {
      for (const j2 of [-85, -40, 0, 40, 85]) {
        for (const j3 of [-120, -60, 0, 60, 120]) {
          for (const tool of ['suction', 'gripper', 'welder'] as const) {
            const bounds = meshBounds(build({reach, j2, j3, tool}));
            expect(
              bounds.min[1],
              `reach=${reach} j2=${j2} j3=${j3} tool=${tool}`
            ).toBeGreaterThan(-0.05);
          }
        }
      }
    }
  });

  it('손목 요는 도구 방향만 돌리고 높이를 바꾸지 않는다', () => {
    const flat = meshBounds(build({wrist: 0}));
    const turned = meshBounds(build({wrist: 90}));
    expect(turned.min[1]).toBeCloseTo(flat.min[1], 6);
    expect(turned.h).toBeCloseTo(flat.h, 6);
  });
});
