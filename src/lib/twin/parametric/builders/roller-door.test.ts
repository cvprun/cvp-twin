import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {MeshData} from '@/lib/twin/parametric/types';

import catwalkBridge from '@/lib/twin/parametric/builders/catwalk-bridge';
import officeContainer from '@/lib/twin/parametric/builders/office-container';
import rollerDoor from '@/lib/twin/parametric/builders/roller-door';
import verticalLadder from '@/lib/twin/parametric/builders/vertical-ladder';

/**
 * 개구부 안의 최저 정점 = 커튼 아랫단. 커튼은 개구부 폭에 꽉 차므로 판별
 * 범위를 그보다 좁히면 정점이 하나도 안 잡힌다(상자는 면에만 정점이 있다).
 * 바닥 문턱(y ≈ 0.03)만 y 로 걸러 낸다.
 */
function curtainLow(mesh: MeshData, halfWidth: number): number {
  let low = Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const x = mesh.positions[i];
    const y = mesh.positions[i + 1];
    if (Math.abs(x) <= halfWidth + 0.01 && y > 0.1) {
      low = Math.min(low, y);
    }
  }
  return low;
}

describe('roller-door', () => {
  const base = {width: 3, height: 3.5, open: 0};

  it('open 채널이 파라미터에 물려 있다', () => {
    expect((rollerDoor.anim ?? []).map(c => `${c.name}:${c.kind}`)).toEqual([
      'open:lift',
    ]);
    expect(rollerDoor.params.open.kind).toBe('number');
  });

  // 커튼이 걷히는 만큼 아랫단이 올라가야 개구부가 실제로 열린다.
  it('개도가 커튼 아랫단을 올린다', () => {
    const lows = [0, 0.3, 0.6, 0.9].map(open =>
      curtainLow(rollerDoor.build({...base, open}), base.width / 2)
    );
    for (let i = 1; i < lows.length; i++) {
      expect(lows[i], `open=${i}`).toBeGreaterThan(lows[i - 1]);
    }
  });

  // 걷힌 천은 어딘가로 가야 한다 — 배럴이 굵어지지 않으면 천이 사라진 셈이다.
  it('열릴수록 배럴이 굵어진다', () => {
    const closed = meshBounds(rollerDoor.build({...base, open: 0}));
    const open = meshBounds(rollerDoor.build({...base, open: 1}));
    expect(open.h).toBeGreaterThan(closed.h);
  });

  it('치수 극단에서도 바닥에 선다', () => {
    for (const width of [1.2, 8]) {
      for (const height of [2, 7]) {
        for (const open of [0, 1]) {
          const bounds = meshBounds(rollerDoor.build({width, height, open}));
          expect(bounds.min[1], `${width}/${height}/${open}`).toBeGreaterThan(-0.05);
        }
      }
    }
  });
});

describe('office-container', () => {
  it('2층이면 높이가 배가 되고 계단이 붙는다', () => {
    const one = meshBounds(
      officeContainer.build({length: 6, width: 2.4, stack: 1, window: true})
    );
    const two = meshBounds(
      officeContainer.build({length: 6, width: 2.4, stack: 2, window: true})
    );
    expect(two.h).toBeGreaterThan(one.h * 1.8);
    // 계단이 옆(+Z)으로 붙으므로 깊이가 늘어난다 — 2층에 올라갈 방법이 있어야 한다.
    expect(two.d).toBeGreaterThan(one.d);
  });

  it('창을 빼도 몸통 치수는 그대로다', () => {
    const withWindow = meshBounds(
      officeContainer.build({length: 6, width: 2.4, stack: 1, window: true})
    );
    const without = meshBounds(
      officeContainer.build({length: 6, width: 2.4, stack: 1, window: false})
    );
    expect(without.w).toBeCloseTo(withWindow.w, 6);
    expect(without.h).toBeCloseTo(withWindow.h, 6);
  });
});

describe('catwalk-bridge', () => {
  // 다리 아래로 설비가 지나가는 것이 존재 이유라, 기둥 사이가 비어 있어야 한다.
  it('설치 높이 아래에는 기둥 말고 아무것도 없다', () => {
    const elevation = 3;
    const span = 6;
    const mesh = catwalkBridge.build({span, elevation, width: 0.9});
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const x = mesh.positions[i];
      const y = mesh.positions[i + 1];
      if (y < elevation - 0.3) {
        // 기둥은 양 끝 0.3 m 안쪽에만 있다.
        expect(Math.abs(x)).toBeGreaterThan(span / 2 - 0.3);
      }
    }
  });

  it('스팬·높이 극단에서도 바닥에 선다', () => {
    for (const span of [2, 16]) {
      for (const elevation of [1.5, 8]) {
        const bounds = meshBounds(catwalkBridge.build({span, elevation, width: 0.9}));
        expect(bounds.min[1], `${span}/${elevation}`).toBeGreaterThan(-0.05);
      }
    }
  });
});

describe('vertical-ladder', () => {
  // 케이지가 벽에서 띄워야 하는 거리를 정한다 — 없으면 발자국이 크게 줄어든다.
  it('케이지가 발자국을 만든다', () => {
    const caged = meshBounds(verticalLadder.build({height: 4, caged: true}));
    const bare = meshBounds(verticalLadder.build({height: 4, caged: false}));
    expect(caged.w).toBeGreaterThan(bare.w);
  });

  // 2.8 m 이하에서는 케이지를 그리지 않는다(시작 높이 2.2 m + 최소 구간).
  it('짧은 사다리에는 케이지가 생기지 않는다', () => {
    const short = meshBounds(verticalLadder.build({height: 2.5, caged: true}));
    const bare = meshBounds(verticalLadder.build({height: 2.5, caged: false}));
    expect(short.w).toBeCloseTo(bare.w, 6);
  });
});
