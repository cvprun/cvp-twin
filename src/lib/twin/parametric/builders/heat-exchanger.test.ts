import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {MeshData} from '@/lib/twin/parametric/types';

import distillationColumn from '@/lib/twin/parametric/builders/distillation-column';
import heatExchanger from '@/lib/twin/parametric/builders/heat-exchanger';
import horizontalDrum from '@/lib/twin/parametric/builders/horizontal-drum';

/** 지정한 x 구간에서 관 축까지의 최대 반지름. 헤드가 볼록한지 보는 자다. */
function radiusAt(mesh: MeshData, axisY: number, from: number, to: number): number {
  let max = 0;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const x = mesh.positions[i];
    if (x < from || x > to) {
      continue;
    }
    max = Math.max(
      max,
      Math.hypot(mesh.positions[i + 1] - axisY, mesh.positions[i + 2])
    );
  }
  return max;
}

describe('heat-exchanger', () => {
  const base = {
    diameter: 0.8,
    length: 4,
    elevation: 1.2,
    nozzles: true,
    insulation: false,
  };

  it('채널 헤드가 한쪽으로만 자란다', () => {
    const bounds = meshBounds(heatExchanger.build(base));
    // 셸은 원점 대칭이고 채널 헤드는 +X 쪽에만 붙는다.
    expect(bounds.min[0] + bounds.w).toBeGreaterThan(-bounds.min[0]);
  });

  // 발자국은 채널 플랜지가 정하므로 보온재를 감싸도 bbox 는 그대로다. 굵어지는
  // 것은 동체 가운데라, 거기서 재야 한다.
  it('보온재가 동체를 굵게 감싼다', () => {
    const axisY = 1.2;
    const bare = radiusAt(heatExchanger.build(base), axisY, -0.3, 0.3);
    const clad = radiusAt(
      heatExchanger.build({...base, insulation: true}),
      axisY,
      -0.3,
      0.3
    );
    expect(clad).toBeGreaterThan(bare);
    // 안장도 함께 굵어져야 한다 — 보온재가 아니라 셸을 받치면 안장이 파묻힌다.
    expect(
      meshBounds(heatExchanger.build({...base, insulation: true})).min[1]
    ).toBeCloseTo(0, 6);
  });

  it('치수 극단에서도 안장이 바닥에 닿는다', () => {
    for (const diameter of [0.3, 2.5]) {
      for (const length of [1.5, 12]) {
        for (const elevation of [0.3, 4]) {
          const bounds = meshBounds(
            heatExchanger.build({...base, diameter, length, elevation})
          );
          const label = `${diameter}/${length}/${elevation}`;
          expect(bounds.min[1], label).toBeCloseTo(0, 2);
        }
      }
    }
  });
});

describe('horizontal-drum', () => {
  const base = {diameter: 1.6, length: 4, elevation: 1, manway: true, nozzles: true};

  /**
   * 접시형 헤드가 이 용기를 대기압 탱크와 가르는 특징이다. 끝으로 갈수록 반지름이
   * 줄어드는지 — 즉 뚜껑이 볼록한지를 본다.
   */
  it('양 끝 헤드가 볼록하다', () => {
    const mesh = horizontalDrum.build(base);
    const axisY = Math.max(1, 0.8 + 0.3);
    const bounds = meshBounds(mesh);
    const end = bounds.min[0] + bounds.w;
    const middle = radiusAt(mesh, axisY, -0.3, 0.3);
    const tip = radiusAt(mesh, axisY, end - 0.12, end);
    expect(middle).toBeGreaterThan(0.79);
    expect(tip).toBeLessThan(middle * 0.6);
  });

  // 맨홀은 사람이 드나드는 구멍이라 규격품이다. 지름도 목 길이도 용기 크기를
  // 따라 키우면 큰 드럼에서 굴뚝처럼 솟아 축척 감각이 무너진다.
  it('맨홀이 용기 크기를 따라 커지지 않는다', () => {
    for (const diameter of [0.5, 1.6, 4]) {
      const withMan = meshBounds(horizontalDrum.build({...base, diameter}));
      const without = meshBounds(
        horizontalDrum.build({...base, diameter, manway: false})
      );
      expect(withMan.h - without.h, `diameter=${diameter}`).toBeLessThan(0.6);
    }
  });

  it('치수 극단에서도 안장이 바닥에 닿는다', () => {
    for (const diameter of [0.5, 4]) {
      for (const length of [1, 12]) {
        for (const elevation of [0.3, 4]) {
          const bounds = meshBounds(
            horizontalDrum.build({...base, diameter, length, elevation})
          );
          const label = `${diameter}/${length}/${elevation}`;
          expect(bounds.min[1], label).toBeCloseTo(0, 2);
        }
      }
    }
  });
});

describe('distillation-column', () => {
  const base = {
    diameter: 1.6,
    height: 14,
    platforms: 3,
    skirtHeight: 1.2,
    ladder: true,
  };

  it('전체 높이가 파라미터를 따른다', () => {
    for (const height of [4, 14, 40]) {
      const bounds = meshBounds(distillationColumn.build({...base, height}));
      // 상부 노즐이 헤드 위로 조금 더 나간다.
      expect(bounds.min[1] + bounds.h, `height=${height}`).toBeGreaterThan(
        height * 0.95
      );
      expect(bounds.min[1] + bounds.h).toBeLessThan(height + 2.5);
    }
  });

  // 플랫폼 0 개가 유효한 값이다 — `int()` 헬퍼는 하한이 1 이라 여기 쓰면 안 된다.
  it('플랫폼 0 개도 만들어진다', () => {
    const none = distillationColumn.build({...base, platforms: 0});
    const three = distillationColumn.build({...base, platforms: 3});
    expect(none.positions.length).toBeGreaterThan(0);
    expect(none.positions.length).toBeLessThan(three.positions.length);
    expect(meshBounds(none).d).toBeLessThan(meshBounds(three).d);
  });

  it('플랫폼을 늘리면 정점이 는다', () => {
    const counts = [0, 2, 4, 6].map(
      platforms => distillationColumn.build({...base, platforms}).positions.length
    );
    for (let i = 1; i < counts.length; i++) {
      expect(counts[i]).toBeGreaterThan(counts[i - 1]);
    }
  });

  it('가장 큰 탑도 정점 예산 안이다', () => {
    const mesh = distillationColumn.build({
      ...base,
      diameter: 5,
      height: 40,
      platforms: 6,
    });
    expect(mesh.positions.length / 3).toBeLessThan(15000);
  });

  it('치수 극단에서도 스커트가 바닥에 선다', () => {
    for (const diameter of [0.6, 5]) {
      for (const height of [4, 40]) {
        for (const skirtHeight of [0.3, 4]) {
          for (const ladder of [false, true]) {
            const bounds = meshBounds(
              distillationColumn.build({...base, diameter, height, skirtHeight, ladder})
            );
            const label = `${diameter}/${height}/${skirtHeight}/${ladder}`;
            expect(bounds.min[1], label).toBeCloseTo(0, 2);
          }
        }
      }
    }
  });
});
