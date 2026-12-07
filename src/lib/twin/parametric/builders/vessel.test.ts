import {describe, expect, it} from 'vitest';

import {MeshBuilder, meshBounds} from '@/lib/twin/parametric/mesh';
import type {MeshData} from '@/lib/twin/parametric/types';

import pipeRack from '@/lib/twin/parametric/builders/pipe-rack';
import pipeSpool from '@/lib/twin/parametric/builders/pipe-spool';
import {
  ALONG_MINUS_X,
  ALONG_MINUS_Y,
  ALONG_PLUS_X,
  axisOf,
  nozzle,
  saddle,
  tube,
} from '@/lib/twin/parametric/builders/vessel';

/** 관 축(0, axisY, 0)에서 잰 반지름 분포. 중공인지 속이 찼는지가 여기서 갈린다. */
function radialRange(
  mesh: MeshData,
  axisY: number,
  keep: (x: number) => boolean
): {min: number; max: number} {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    if (!keep(mesh.positions[i])) {
      continue;
    }
    const d = Math.hypot(mesh.positions[i + 1] - axisY, mesh.positions[i + 2]);
    min = Math.min(min, d);
    max = Math.max(max, d);
  }
  return {min, max};
}

describe('vessel 공용 파트', () => {
  it('축 방향 상수가 로컬 +Y 를 제 축으로 보낸다', () => {
    expect(axisOf(undefined)[1]).toBeCloseTo(1, 6);
    expect(axisOf(ALONG_PLUS_X)[0]).toBeCloseTo(1, 6);
    expect(axisOf(ALONG_MINUS_X)[0]).toBeCloseTo(-1, 6);
    expect(axisOf(ALONG_MINUS_Y)[1]).toBeCloseTo(-1, 6);
  });

  /**
   * 중공관이 이 모듈의 존재 이유다. 원기둥 두 개로 흉내 내면 안쪽 벽의 법선이
   * 바깥을 향해 관 끝이 막힌 봉으로 보인다 — 내벽 정점이 실제로 있는지 본다.
   */
  it('tube 가 내벽까지 있는 중공관을 만든다', () => {
    const mesh = new MeshBuilder();
    tube(mesh, {at: [0, 1, 0], length: 4, radius: 0.5, wall: 0.05});
    const data = mesh.finish();

    const all = radialRange(data, 1, () => true);
    expect(all.max).toBeCloseTo(0.5, 6);
    expect(all.min).toBeCloseTo(0.45, 6);

    const bounds = meshBounds(data);
    expect(bounds.w).toBeCloseTo(4, 6);
    // 원주는 다각형이라 꼭짓점이 정확히 꼭대기에 놓이지 않는다. 지름을 넘지 않되
    // 거의 닿는 것이 맞는 상태다.
    expect(bounds.h).toBeLessThanOrEqual(1);
    expect(bounds.h).toBeGreaterThan(0.99);
  });

  it('saddle 이 바닥부터 관 아랫면까지 이어진다', () => {
    const mesh = new MeshBuilder();
    saddle(mesh, {x: 0, axisY: 1.2, radius: 0.8, width: 0.3});
    const bounds = meshBounds(mesh.finish());

    expect(bounds.min[1]).toBeCloseTo(0, 6);
    // 호는 아랫면 60° 를 감싼다 — 윗 끝이 축보다 아래(cos150° · r)에 있어야 한다.
    expect(bounds.min[1] + bounds.h).toBeLessThan(1.2);
    expect(bounds.min[1] + bounds.h).toBeGreaterThan(1.2 - 0.8);
  });

  it('nozzle 이 지정한 방향으로 자란다', () => {
    const up = new MeshBuilder();
    nozzle(up, {at: [0, 1, 0], radius: 0.1, length: 0.3});
    expect(meshBounds(up.finish()).min[1]).toBeCloseTo(1, 6);

    const out = new MeshBuilder();
    nozzle(out, {at: [0, 1, 0], rotation: ALONG_PLUS_X, radius: 0.1, length: 0.3});
    const bounds = meshBounds(out.finish());
    expect(bounds.min[0]).toBeCloseTo(0, 6);
    // 목 끝의 플랜지는 두께의 절반만 더 나간다.
    expect(bounds.w).toBeCloseTo(0.315, 3);
  });
});

describe('pipe-spool', () => {
  const base = {
    diameter: 2.4,
    length: 8,
    wall: 0.03,
    ends: 'plain',
    saddles: true,
    rings: false,
  };

  it('지름·길이가 그대로 치수가 된다', () => {
    const bounds = meshBounds(pipeSpool.build(base));
    expect(bounds.w).toBeCloseTo(8, 1);
    expect(bounds.d).toBeCloseTo(2.4, 1);
  });

  it('관 끝이 뚫려 있다', () => {
    const mesh = pipeSpool.build(base);
    const axisY = 1.2 + Math.min(0.6, Math.max(0.2, 1.2 * 0.2));
    // 끝 평면의 정점만 본다 — 거기 있는 것은 관 끝 링뿐이다.
    const ring = radialRange(mesh, axisY, x => Math.abs(x) > 3.999);
    expect(ring.max).toBeCloseTo(1.2, 3);
    expect(ring.min).toBeCloseTo(1.17, 3);
  });

  it('플랜지를 달아도 보어가 남는다', () => {
    const mesh = pipeSpool.build({...base, ends: 'flange'});
    // 플랜지 스풀은 플랜지 반경만큼 더 높이 앉는다.
    const axisY = 1.2 * 1.16 + 0.06;
    const ring = radialRange(mesh, axisY, x => Math.abs(x) > 3.999);
    expect(ring.min).toBeCloseTo(1.17, 3);
    expect(ring.max).toBeGreaterThan(1.2);
  });

  // 플랜지는 관보다 크다. 바닥 직치일 때 관 반지름만으로 높이를 잡으면 플랜지가
  // 바닥을 파고든다.
  it('플랜지 스풀은 플랜지가 닿지 않을 만큼 높이 앉는다', () => {
    const bounds = meshBounds(
      pipeSpool.build({...base, ends: 'flange', saddles: false})
    );
    expect(bounds.min[1]).toBeGreaterThanOrEqual(0);
  });

  it('안장을 끄면 굄목 위에 낮게 앉는다', () => {
    const onSaddles = meshBounds(pipeSpool.build(base));
    const onGround = meshBounds(pipeSpool.build({...base, saddles: false}));
    expect(onGround.h).toBeLessThan(onSaddles.h);
    expect(onGround.min[1]).toBeCloseTo(0, 6);
  });

  it('치수 극단에서도 바닥에 앉는다', () => {
    for (const diameter of [0.3, 6]) {
      for (const length of [1, 20]) {
        for (const saddles of [false, true]) {
          for (const ends of ['plain', 'flange']) {
            const bounds = meshBounds(
              pipeSpool.build({...base, diameter, length, saddles, ends})
            );
            const label = `${diameter}/${length}/${saddles}/${ends}`;
            expect(bounds.min[1], label).toBeGreaterThan(-0.05);
          }
        }
      }
    }
  });
});

describe('pipe-rack', () => {
  const base = {bays: 3, bayWidth: 6, width: 4, height: 5, tiers: 2, pipes: true};

  it('베이 수 × 베이 간격이 전체 길이다', () => {
    for (const bays of [1, 3, 8]) {
      for (const bayWidth of [2, 6, 12]) {
        const bounds = meshBounds(pipeRack.build({...base, bays, bayWidth}));
        // 기둥 베이스 판이 프레임 간격 밖으로 조금 더 나간다(height 5 → 0.66 m).
        expect(bounds.w, `${bays}×${bayWidth}`).toBeCloseTo(bays * bayWidth + 0.66, 2);
      }
    }
  });

  it('단을 늘리면 보와 배관이 함께 늘어난다', () => {
    const counts = [1, 2, 3, 4].map(
      tiers => pipeRack.build({...base, tiers}).positions.length
    );
    for (let i = 1; i < counts.length; i++) {
      expect(counts[i]).toBeGreaterThan(counts[i - 1]);
    }
  });

  it('최상단이 지정한 높이다', () => {
    for (const height of [2, 5, 12]) {
      const bounds = meshBounds(pipeRack.build({...base, height, pipes: false}));
      expect(bounds.min[1] + bounds.h, `height=${height}`).toBeCloseTo(height, 1);
    }
  });

  it('배관을 끄면 트레이까지 사라진다', () => {
    const withPipes = pipeRack.build(base).positions.length;
    const bare = pipeRack.build({...base, pipes: false}).positions.length;
    expect(bare).toBeLessThan(withPipes);
  });

  it('치수 극단에서도 바닥에 선다', () => {
    for (const width of [1.5, 10]) {
      for (const height of [2, 12]) {
        for (const tiers of [1, 4]) {
          const bounds = meshBounds(pipeRack.build({...base, width, height, tiers}));
          expect(bounds.min[1], `${width}/${height}/${tiers}`).toBeGreaterThan(-0.05);
        }
      }
    }
  });
});
