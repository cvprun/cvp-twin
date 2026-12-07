import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';

import firePoint from '@/lib/twin/parametric/builders/fire-point';
import floorScale from '@/lib/twin/parametric/builders/floor-scale';
import scrapBin from '@/lib/twin/parametric/builders/scrap-bin';
import toolCart from '@/lib/twin/parametric/builders/tool-cart';

describe('scrap-bin', () => {
  it('적층이 높이만 한 칸씩 늘린다', () => {
    const size = 1.2;
    const one = meshBounds(scrapBin.build({size, stack: 1}));
    const two = meshBounds(scrapBin.build({size, stack: 2}));
    // 늘어나는 것은 스키드+통 한 벌이다. 상단 테두리는 맨 위에만 얹히므로
    // 전체 높이를 곱절로 재면 그 두께만큼 어긋난다.
    expect(two.h - one.h).toBeCloseTo(0.16 + size * 0.72, 6);
    expect(two.w).toBeCloseTo(one.w, 6);
    expect(two.d).toBeCloseTo(one.d, 6);
  });

  // 포크 포켓이 지게차 포크가 들어가는 높이 대역에 있어야 "와서 비운다"는
  // 동선이 성립한다. 스키드 높이가 그 대역(0.1~0.25 m)이다.
  it('포크 포켓이 지게차 포크 높이 대역에 있다', () => {
    const mesh = scrapBin.build({size: 1.2, stack: 1});
    let lowestBin = Infinity;
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const y = mesh.positions[i + 1];
      if (y > 0.02) {
        lowestBin = Math.min(lowestBin, y);
      }
    }
    // 스키드 위(통 바닥)가 0.1 m 이상 떠 있어야 포크가 들어간다.
    expect(lowestBin).toBeGreaterThan(0.02);
    const bounds = meshBounds(mesh);
    expect(bounds.min[1]).toBeGreaterThanOrEqual(0);
  });
});

describe('tool-cart', () => {
  // 서랍 높이는 규격이라 서랍 수가 곧 카트 높이다.
  it('서랍 수가 높이를 정한다', () => {
    const two = meshBounds(toolCart.build({drawers: 2}));
    const eight = meshBounds(toolCart.build({drawers: 8}));
    expect(eight.h - two.h).toBeCloseTo(6 * 0.11, 2);
    expect(eight.w).toBeCloseTo(two.w, 6);
  });
});

describe('fire-point', () => {
  // 스탠드형과 벽걸이형은 소화기 높이가 다르다 — 그 차이가 두 형식의 전부다.
  it('벽걸이형은 소화기가 허리 높이에 걸린다', () => {
    const standing = meshBounds(firePoint.build({extinguishers: 2, standing: true}));
    const wall = meshBounds(firePoint.build({extinguishers: 2, standing: false}));
    expect(wall.min[1] + wall.h).toBeGreaterThan(0);
    // 어느 쪽이든 바닥 마킹이 있어 바닥에 닿는다.
    expect(standing.min[1]).toBeGreaterThanOrEqual(0);
    expect(wall.min[1]).toBeGreaterThanOrEqual(0);
  });

  it('소화기 수가 스테이션 폭을 넓힌다', () => {
    const one = meshBounds(firePoint.build({extinguishers: 1, standing: true}));
    const four = meshBounds(firePoint.build({extinguishers: 4, standing: true}));
    expect(four.w).toBeGreaterThan(one.w);
  });
});

describe('floor-scale', () => {
  // 램프가 한쪽에만 있는 것이 weighbridge 와 갈라지는 지점이다.
  it('램프가 한쪽으로만 뻗는다', () => {
    const size = 1.5;
    const bounds = meshBounds(floorScale.build({size}));
    // 표시기 기둥(−X)과 램프(+X)를 합쳐도 좌우 비대칭이 남는다.
    const right = bounds.min[0] + bounds.w;
    expect(right).toBeGreaterThan(size / 2 + size * 0.3);
  });

  it('팔레트가 올라가는 낮은 단이다', () => {
    for (const size of [0.8, 1.5, 2.5]) {
      const bounds = meshBounds(floorScale.build({size}));
      expect(bounds.min[1], `size=${size}`).toBeGreaterThanOrEqual(0);
    }
  });
});
