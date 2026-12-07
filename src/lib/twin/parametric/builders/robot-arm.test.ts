import {describe, expect, it} from 'vitest';

import {resolveParams} from '@/lib/twin/parametric';
import {meshBounds} from '@/lib/twin/parametric/mesh';

import robotArm from '@/lib/twin/parametric/builders/robot-arm';

/**
 * 관절 극단 스윕은 메시를 수백 번 짓는다. 주물 외형(모서리 깎은 상자 · 회전체)으로
 * 정점이 늘어 병렬 시험 부하에서는 기본 5 초를 넘길 수 있다 — 단언은 그대로 두고
 * 시간 한도만 늘린다.
 */
const SWEEP_TIMEOUT = 30_000;

describe('robot-arm', () => {
  it('여섯 관절 전부를 joint 채널로 선언한다', () => {
    const names = (robotArm.anim ?? []).map(channel => channel.name);
    expect(names).toEqual(['j1', 'j2', 'j3', 'j4', 'j5', 'j6']);
    for (const channel of robotArm.anim ?? []) {
      expect(channel.kind).toBe('joint');
      // 채널명 == 파라미터명 규약 — 표가 없으므로 이것이 어긋나면 값이 조용히
      // 버려진다.
      expect(robotArm.params).toHaveProperty(channel.name);
    }
  });

  // 옛 씬 문서는 gripper(bool) 를 들고 있다. 이관이 없으면 resolveParams 가
  // 그 키를 버려, 그리퍼를 끈 씬이 기본값(그리퍼)으로 되돌아간다.
  it('gripper 불리언을 tool enum 으로 이관한다', () => {
    expect(resolveParams(robotArm, {gripper: true}).tool).toBe('gripper');
    expect(resolveParams(robotArm, {gripper: false}).tool).toBe('none');
  });

  it('tool 이 이미 있으면 이관이 덮지 않는다', () => {
    const resolved = resolveParams(robotArm, {gripper: false, tool: 'welder'});
    expect(resolved.tool).toBe('welder');
    expect(resolved).not.toHaveProperty('gripper');
  });

  // 바닥 리밋 2단(J3 접기 + 손목 굽힘 접기)의 실측 검증. 관절 극단 조합을
  // 스윕해도 최저점이 바닥 아래로 내려가면 안 된다. j1 은 Y 축 선회라 높이에
  // 영향이 없고, j6 은 도구 축 롤이라 마찬가지다.
  it(
    '관절 극단 조합에서도 바닥을 뚫지 않는다',
    () => {
      for (const reach of [1.4, 3.5]) {
        for (const j2 of [-90, -45, 0, 45, 90]) {
          for (const j3 of [-160, -80, 0, 80, 160]) {
            for (const j4 of [-180, -90, 0, 90]) {
              for (const j5 of [-120, -60, 0, 60, 120]) {
                const bounds = meshBounds(
                  robotArm.build({
                    reach,
                    baseRadius: 0.28,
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

  // 곧게 편 자세(모든 관절 0)에서 팔 끝이 어깨 오프셋 + 링크 합 = reach 근방에
  // 닿아야 한다. 링크 비율을 고치다 합이 1 에서 어긋나면 여기서 잡힌다.
  it('완전히 폈을 때 도달 높이가 reach 와 맞는다', () => {
    const reach = 2;
    const bounds = meshBounds(
      robotArm.build({
        reach,
        baseRadius: 0.28,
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
    const shoulderY = 0.03 + 0.22 * reach + 0.16 * reach;
    // 위로 곧게 편 팔: 어깨 높이 + (링크 합 − 어깨 오프셋) ⇒ 지오메트리 여유
    // (플랜지 캡·너클 반지름) 안에서 일치해야 한다.
    expect(top).toBeGreaterThan(shoulderY + 0.9 * reach - 0.05 * reach);
    expect(top).toBeLessThan(shoulderY + 0.9 * reach + 0.1 * reach);
  });
});
