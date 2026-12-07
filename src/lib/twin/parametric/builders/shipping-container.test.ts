import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';

import drumStack from '@/lib/twin/parametric/builders/drum-stack';
import ibcTote from '@/lib/twin/parametric/builders/ibc-tote';
import shippingContainer from '@/lib/twin/parametric/builders/shipping-container';

describe('shipping-container', () => {
  it('규격 치수를 지킨다', () => {
    const twenty = meshBounds(
      shippingContainer.build({size: '20ft', doorOpen: 0, stack: 1})
    );
    const forty = meshBounds(
      shippingContainer.build({size: '40ft', doorOpen: 0, stack: 1})
    );
    // ISO 668 외경 — 폭·높이는 규격이 같고 길이만 다르다.
    expect(twenty.w).toBeCloseTo(6.058, 3);
    expect(forty.w).toBeCloseTo(12.192, 3);
    for (const bounds of [twenty, forty]) {
      expect(bounds.d).toBeCloseTo(2.438, 3);
      expect(bounds.min[1] + bounds.h).toBeCloseTo(2.591, 3);
    }
  });

  it('적층이 높이만 정확히 배로 늘린다', () => {
    const one = meshBounds(shippingContainer.build({size: '20ft', stack: 1}));
    for (const stack of [2, 3, 4]) {
      const many = meshBounds(shippingContainer.build({size: '20ft', stack}));
      expect(many.h).toBeCloseTo(one.h * stack, 6);
      expect(many.w).toBeCloseTo(one.w, 6);
      expect(many.d).toBeCloseTo(one.d, 6);
    }
  });

  // 문이 열리면 통행 폭을 차지한다 — 배치 검토에서 이 값이 요점이라
  // 실제로 발자국이 늘어나야 한다.
  it('문을 열면 뒤쪽 발자국이 늘어난다', () => {
    const closed = meshBounds(shippingContainer.build({doorOpen: 0}));
    const open = meshBounds(shippingContainer.build({doorOpen: 1}));
    expect(open.w).toBeGreaterThan(closed.w);
    // 문은 −X 로만 열린다: 앞쪽(+X) 끝은 그대로다.
    expect(open.min[0] + open.w).toBeCloseTo(closed.min[0] + closed.w, 6);
  });
});

describe('적재형 보관 에셋', () => {
  it.each([
    ['ibc-tote', ibcTote, 3],
    ['drum-stack', drumStack, 8],
  ] as const)('%s 는 단수를 올려도 바닥에 선다', (_id, builder, max) => {
    for (let n = 1; n <= max; n++) {
      const key = builder === ibcTote ? 'stack' : 'count';
      const bounds = meshBounds(builder.build({[key]: n, withPallet: true}));
      expect(bounds.min[1], `${_id} n=${n}`).toBeGreaterThan(-0.05);
    }
  });

  it('드럼은 넉 통까지 한 단, 그다음부터 위로 쌓는다', () => {
    const four = meshBounds(drumStack.build({count: 4, withPallet: true}));
    const five = meshBounds(drumStack.build({count: 5, withPallet: true}));
    expect(five.h).toBeGreaterThan(four.h);
    // 다섯 통째가 위로 올라갔으므로 발자국은 그대로다.
    expect(five.w).toBeCloseTo(four.w, 6);
    expect(five.d).toBeCloseTo(four.d, 6);
  });
});
