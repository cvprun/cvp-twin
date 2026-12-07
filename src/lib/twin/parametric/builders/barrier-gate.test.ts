import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';

import barrierGate from '@/lib/twin/parametric/builders/barrier-gate';
import bollard from '@/lib/twin/parametric/builders/bollard';
import cctvMast from '@/lib/twin/parametric/builders/cctv-mast';

describe('barrier-gate', () => {
  it('각도가 joint 채널이고 같은 이름의 파라미터를 갖는다', () => {
    expect((barrierGate.anim ?? []).map(c => `${c.name}:${c.kind}`)).toEqual([
      'angle:joint',
    ]);
    expect(barrierGate.params.angle.kind).toBe('number');
  });

  // 닫히면 붐이 차로를 가로지르고, 열리면 그 길이가 높이로 바뀐다. 이 교환이
  // 성립해야 "차가 지나갈 수 있는가"를 씬에서 눈으로 판단할 수 있다.
  it('붐이 서면 길이가 줄고 높이가 는다', () => {
    const closed = meshBounds(barrierGate.build({boomLength: 3.5, angle: 0}));
    const open = meshBounds(barrierGate.build({boomLength: 3.5, angle: 90}));
    expect(open.w).toBeLessThan(closed.w);
    expect(open.h).toBeGreaterThan(closed.h);
  });

  it('어느 각도에서도 붐이 바닥을 뚫지 않는다', () => {
    for (const boomLength of [1.5, 3.5, 6]) {
      for (const angle of [0, 15, 45, 75, 90]) {
        const bounds = meshBounds(barrierGate.build({boomLength, angle}));
        expect(bounds.min[1], `${boomLength}/${angle}`).toBeGreaterThan(-0.05);
      }
    }
  });
});

describe('bollard', () => {
  it('개수와 간격이 열 길이를 정한다', () => {
    for (const count of [1, 3, 12]) {
      for (const spacing of [0.5, 1.2, 3]) {
        const bounds = meshBounds(
          bollard.build({count, postSpacing: spacing, height: 0.9})
        );
        const expected = (count - 1) * spacing;
        // 볼라드 자체 지름(베이스 플랜지)만큼 여유가 붙는다.
        expect(bounds.w, `${count}/${spacing}`).toBeGreaterThanOrEqual(expected);
        expect(bounds.w).toBeLessThan(expected + 0.5);
      }
    }
  });

  it('높이를 바꿔도 바닥에 선다', () => {
    for (const height of [0.4, 0.9, 1.6]) {
      const bounds = meshBounds(bollard.build({count: 3, postSpacing: 1.2, height}));
      expect(bounds.min[1], `h=${height}`).toBeGreaterThan(-0.05);
      // 둥근 머리가 얹히므로 전고는 height 보다 조금 높다.
      expect(bounds.min[1] + bounds.h).toBeGreaterThan(height);
      expect(bounds.min[1] + bounds.h).toBeLessThan(height + height * 0.2);
    }
  });
});

describe('cctv-mast', () => {
  // 폴 하나에 여러 대를 다는 이유가 "여러 방향을 본다"이므로, 대수가 늘면
  // 카메라가 폴 둘레로 퍼져야 한다.
  it('카메라가 늘면 둘레로 퍼진다', () => {
    const one = meshBounds(cctvMast.build({height: 4.5, cameras: 1, dome: false}));
    const four = meshBounds(cctvMast.build({height: 4.5, cameras: 4, dome: false}));
    // 한 대는 한쪽으로만 뻗고, 네 대는 사방으로 뻗어 발자국이 넓어진다.
    expect(four.d).toBeGreaterThan(one.d);
  });

  it('돔형과 불릿형 모두 폴 높이를 지킨다', () => {
    for (const dome of [true, false]) {
      for (const height of [2.5, 10]) {
        const bounds = meshBounds(cctvMast.build({height, cameras: 3, dome}));
        expect(bounds.min[1], `${height}/${dome}`).toBeGreaterThan(-0.05);
        expect(bounds.min[1] + bounds.h).toBeCloseTo(height, 1);
      }
    }
  });
});
