import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';

import coolingTower from '@/lib/twin/parametric/builders/cooling-tower';
import exhaustStack from '@/lib/twin/parametric/builders/exhaust-stack';
import switchgearRow from '@/lib/twin/parametric/builders/switchgear-row';
import weighbridge from '@/lib/twin/parametric/builders/weighbridge';

describe('exhaust-stack', () => {
  // 세장비가 큰 물건이라 높이가 파라미터 그대로여야 한다 — 정상부 난간·레인캡이
  // 위로 삐져나오면 건물 높이 검토에서 굴뚝만 계산이 달라진다.
  it('전고가 파라미터와 일치한다', () => {
    for (const height of [3, 8, 25]) {
      for (const diameter of [0.3, 2]) {
        const bounds = meshBounds(exhaustStack.build({height, diameter, ladder: true}));
        expect(bounds.min[1] + bounds.h, `${height}/${diameter}`).toBeCloseTo(
          height,
          2
        );
        expect(bounds.min[1]).toBeGreaterThan(-0.05);
      }
    }
  });

  it('사다리를 빼도 몸통 치수는 그대로다', () => {
    const withLadder = meshBounds(
      exhaustStack.build({height: 8, diameter: 0.7, ladder: true})
    );
    const without = meshBounds(
      exhaustStack.build({height: 8, diameter: 0.7, ladder: false})
    );
    expect(without.h).toBeCloseTo(withLadder.h, 6);
    // 사다리는 +Z 쪽에만 붙으므로 그쪽 깊이만 줄어든다.
    expect(without.d).toBeLessThanOrEqual(withLadder.d + 1e-6);
  });
});

describe('cooling-tower', () => {
  // 용량이 커지면 탑이 커지는 것이 아니라 셀이 옆에 붙는다 — 그 전제가 지오메트리에
  // 반영되어야 기계실 배치를 셀 수로 셀 수 있다.
  it('셀 수가 폭이 아니라 길이만 늘린다', () => {
    const size = 2.4;
    const one = meshBounds(coolingTower.build({cells: 1, size}));
    for (const cells of [2, 4, 6]) {
      const many = meshBounds(coolingTower.build({cells, size}));
      // 수조 여백은 셀 수와 무관한 상수라 증가분으로 잰다.
      expect(many.d - one.d, `cells=${cells}`).toBeCloseTo((cells - 1) * size, 5);
      expect(many.w, `cells=${cells}`).toBeCloseTo(one.w, 6);
      expect(many.h, `cells=${cells}`).toBeCloseTo(one.h, 6);
    }
  });
});

describe('switchgear-row', () => {
  it('면 수가 열 길이를 정한다', () => {
    const one = meshBounds(switchgearRow.build({panels: 1, height: 2.2, depth: 0.8}));
    for (const panels of [2, 6, 12]) {
      const many = meshBounds(switchgearRow.build({panels, height: 2.2, depth: 0.8}));
      // 면 폭은 규격 고정(0.8 m)이라, 늘어난 폭이 곧 추가된 면 수다.
      expect(many.w - one.w, `panels=${panels}`).toBeCloseTo((panels - 1) * 0.8, 6);
      expect(many.d, `panels=${panels}`).toBeCloseTo(one.d, 6);
    }
  });

  it('상부 덕트를 포함한 전고가 높이 파라미터를 넘지 않게 잡힌다', () => {
    for (const height of [1.6, 2.2, 2.6]) {
      const bounds = meshBounds(switchgearRow.build({panels: 4, height, depth: 0.8}));
      // 덕트가 지붕 위에 얹히므로 전고는 height 보다 크지만, 그 여유가 0.2 m
      // 안이어야 전기실 천장 검토가 성립한다.
      expect(bounds.min[1] + bounds.h).toBeGreaterThan(height);
      expect(bounds.min[1] + bounds.h).toBeLessThan(height + 0.2);
    }
  });
});

describe('weighbridge', () => {
  // 램프까지가 점유 길이다 — 데크 길이만 보고 배치하면 진입로가 모자란다.
  it('램프가 점유 길이를 늘린다', () => {
    for (const length of [6, 12, 24]) {
      const bounds = meshBounds(weighbridge.build({length, width: 3}));
      expect(bounds.w, `L=${length}`).toBeGreaterThan(length);
      expect(bounds.min[1]).toBeGreaterThan(-0.05);
    }
  });
});
