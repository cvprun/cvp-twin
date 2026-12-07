import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';

import conveyorIncline from '@/lib/twin/parametric/builders/conveyor-incline';
import scissorLift from '@/lib/twin/parametric/builders/scissor-lift';
import turntable from '@/lib/twin/parametric/builders/turntable';

describe('scissor-lift', () => {
  const base = {length: 1.6, width: 1, height: 1.6, raise: 0.4};

  it('lift 채널이 파라미터 규약을 지킨다', () => {
    expect(
      (scissorLift.anim ?? []).map(channel => `${channel.name}:${channel.kind}`)
    ).toEqual(['raise:lift']);
    expect(scissorLift.params.raise.kind).toBe('number');
  });

  it('raise 가 상판을 단조로 올린다', () => {
    const tops = [0, 0.25, 0.5, 0.75, 1].map(raise => {
      const bounds = meshBounds(scissorLift.build({...base, raise}));
      return bounds.min[1] + bounds.h;
    });
    for (let i = 1; i < tops.length; i++) {
      expect(tops[i], `raise=${i * 0.25}`).toBeGreaterThan(tops[i - 1]);
    }
  });

  // 상판이 충분히 길면 요청한 높이에 정확히 닿는다. 짧으면 링크를 눕힐 자리가
  // 없어 못 미치는데, 그건 실물의 사정이라 넘치지만 않으면 된다.
  it('최고 행정이 요청 높이를 넘지 않고, 여유가 있으면 도달한다', () => {
    for (const height of [0.6, 1.6, 3]) {
      for (const length of [0.8, 1.6, 3]) {
        const bounds = meshBounds(
          scissorLift.build({...base, height, length, raise: 1})
        );
        const top = bounds.min[1] + bounds.h;
        expect(top, `H=${height} L=${length}`).toBeLessThanOrEqual(height + 1e-6);
        if (length * 0.92 >= (height - 0.28) / 1.9) {
          expect(top, `H=${height} L=${length} 도달`).toBeCloseTo(height, 6);
        }
      }
    }
  });

  // 링크가 눕는 만큼 밑변이 길어진다 — 그 밑변이 상판 밖으로 나가면 지오메트리가
  // 상판에 매달린 것처럼 보인다.
  it('링크가 상판 발자국 안에 머문다', () => {
    for (const raise of [0, 0.5, 1]) {
      const bounds = meshBounds(scissorLift.build({...base, raise}));
      expect(bounds.w, `raise=${raise}`).toBeLessThanOrEqual(base.length + 1e-6);
    }
  });
});

describe('turntable', () => {
  it('각도를 joint 로 선언하고 같은 이름의 파라미터를 갖는다', () => {
    expect(
      (turntable.anim ?? []).map(channel => `${channel.name}:${channel.kind}`)
    ).toEqual(['angle:joint']);
    expect(turntable.params.angle.kind).toBe('number');
  });

  // 데크가 돌아도 원판이라 발자국은 그대로여야 한다 — 커지면 배치 간섭 검토가
  // 각도에 따라 달라진다.
  it('각도를 바꿔도 발자국이 변하지 않는다', () => {
    const at0 = meshBounds(turntable.build({diameter: 1.4, height: 0.8, angle: 0}));
    for (const angle of [45, 90, 180, 360]) {
      const rotated = meshBounds(turntable.build({diameter: 1.4, height: 0.8, angle}));
      expect(rotated.w, `angle=${angle}`).toBeCloseTo(at0.w, 2);
      expect(rotated.d, `angle=${angle}`).toBeCloseTo(at0.d, 2);
      expect(rotated.h, `angle=${angle}`).toBeCloseTo(at0.h, 6);
    }
  });
});

describe('conveyor-incline', () => {
  it('상승분만큼 실제로 높아지고 바닥에 선다', () => {
    for (const rise of [0.5, 2, 8]) {
      for (const length of [2, 6, 20]) {
        const bounds = meshBounds(conveyorIncline.build({length, rise, width: 0.6}));
        expect(bounds.min[1], `L=${length} rise=${rise}`).toBeGreaterThan(-0.05);
        // 낮은 쪽 데크 0.75 + 상승분이 상단 벨트 높이다(드럼·크리트 여유 포함).
        const top = bounds.min[1] + bounds.h;
        expect(top).toBeGreaterThan(0.75 + rise - 0.05);
        expect(top).toBeLessThan(0.75 + rise + 0.25);
      }
    }
  });
});
