import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {MeshData} from '@/lib/twin/parametric/types';

import centrifugalPump from '@/lib/twin/parametric/builders/centrifugal-pump';
import gateValve from '@/lib/twin/parametric/builders/gate-valve';
import pipeManifold from '@/lib/twin/parametric/builders/pipe-manifold';

function highest(mesh: MeshData): number {
  const bounds = meshBounds(mesh);
  return bounds.min[1] + bounds.h;
}

function extentZ(mesh: MeshData): {min: number; max: number} {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 2; i < mesh.positions.length; i += 3) {
    min = Math.min(min, mesh.positions[i]);
    max = Math.max(max, mesh.positions[i]);
  }
  return {min, max};
}

describe('gate-valve', () => {
  const base = {
    diameter: 0.2,
    elevation: 1.2,
    open: 0.5,
    actuator: 'handwheel',
    stand: true,
  };

  it('개도가 파라미터에 물려 있다', () => {
    expect((gateValve.anim ?? []).map(c => `${c.name}:${c.kind}`)).toEqual([
      'open:lift',
    ]);
    const def = gateValve.params.open;
    expect(def.kind).toBe('number');
  });

  /**
   * 현장에서 게이트 밸브의 개도는 요크 위로 나온 **스템 길이**로 읽는다. 핸들은
   * 제자리에서 돌 뿐이라, 개도에 따라 전체 높이가 자라는 것이 이 설비가 상태를
   * 말하는 유일한 방법이다.
   */
  it('개도가 커질수록 스템이 솟는다', () => {
    const tops = [0, 0.5, 1].map(open => highest(gateValve.build({...base, open})));
    expect(tops[1]).toBeGreaterThan(tops[0]);
    expect(tops[2]).toBeGreaterThan(tops[1]);
  });

  it('조작기 종류가 머리 모양을 바꾼다', () => {
    const sizes = ['handwheel', 'gearbox', 'motor'].map(
      actuator => gateValve.build({...base, actuator}).positions.length
    );
    expect(new Set(sizes).size).toBeGreaterThan(1);
  });

  it('치수 극단에서도 바닥을 뚫지 않는다', () => {
    for (const diameter of [0.05, 1]) {
      for (const elevation of [0.3, 6]) {
        for (const actuator of ['handwheel', 'gearbox', 'motor']) {
          for (const open of [0, 1]) {
            const bounds = meshBounds(
              gateValve.build({...base, diameter, elevation, actuator, open})
            );
            const label = `${diameter}/${elevation}/${actuator}/${open}`;
            expect(bounds.min[1], label).toBeGreaterThan(-0.05);
          }
        }
      }
    }
  });
});

describe('pipe-manifold', () => {
  const base = {
    length: 3,
    diameter: 0.4,
    branches: 4,
    branchDiameter: 0.15,
    elevation: 1.2,
    branchUp: true,
  };

  it('분기 수만큼 가지가 늘어난다', () => {
    const counts = [2, 4, 8].map(
      branches => pipeManifold.build({...base, branches}).positions.length
    );
    expect(counts[1]).toBeGreaterThan(counts[0]);
    expect(counts[2]).toBeGreaterThan(counts[1]);
  });

  // 위로 뽑으면 높이가, 옆으로 뽑으면 깊이가 자란다. 방향 부호를 뒤집으면 가지가
  // 계기 면(-Z)으로 나가므로 부호까지 함께 본다.
  it('분기 방향이 자라는 축을 바꾼다', () => {
    const up = pipeManifold.build(base);
    const side = pipeManifold.build({...base, branchUp: false});
    expect(highest(up)).toBeGreaterThan(highest(side));
    expect(meshBounds(side).d).toBeGreaterThan(meshBounds(up).d);
    expect(extentZ(side).max).toBeGreaterThan(-extentZ(side).min);
  });

  it('분기 지름이 헤더보다 굵어지지 않는다', () => {
    const fat = pipeManifold.build({...base, diameter: 0.1, branchDiameter: 0.5});
    const bounds = meshBounds(fat);
    expect(bounds.h).toBeLessThan(3);
    expect(bounds.min[1]).toBeGreaterThan(-0.05);
  });

  it('치수 극단에서도 안장이 바닥에 닿는다', () => {
    for (const length of [1, 10]) {
      for (const diameter of [0.1, 1.2]) {
        for (const elevation of [0.3, 5]) {
          const bounds = meshBounds(
            pipeManifold.build({...base, length, diameter, elevation})
          );
          const label = `${length}/${diameter}/${elevation}`;
          expect(bounds.min[1], label).toBeCloseTo(0, 2);
        }
      }
    }
  });
});

describe('centrifugal-pump', () => {
  const base = {length: 1.8, width: 0.7, diameter: 0.5, baseplate: true, guard: true};

  // 볼류트가 스키드 밖으로 나가면 무엇에 앉아 있는지 알 수 없다. 짧은 스키드에
  // 큰 케이싱을 얹는 조합이 그 함정이다.
  it('케이싱이 스키드 위에 앉는다', () => {
    for (const length of [0.8, 1.8, 3.5]) {
      for (const diameter of [0.2, 1.2]) {
        const mesh = centrifugalPump.build({...base, length, diameter});
        let caseMax = -Infinity;
        for (let i = 0; i < mesh.positions.length; i += 3) {
          // 노즐을 뺀 몸통만 본다 — 노즐은 배관에 물리려고 판 밖으로 나간다.
          if (mesh.positions[i + 1] > 0.2) {
            caseMax = Math.max(caseMax, mesh.positions[i]);
          }
        }
        expect(caseMax, `${length}/${diameter}`).toBeLessThan(length / 2 + diameter);
      }
    }
  });

  it('가드를 끄면 커플링이 드러난다', () => {
    const guarded = centrifugalPump.build(base).positions.length;
    const bare = centrifugalPump.build({...base, guard: false}).positions.length;
    expect(bare).toBeLessThan(guarded);
  });

  it('베이스플레이트를 빼면 낮게 앉는다', () => {
    const skid = meshBounds(centrifugalPump.build(base));
    const bare = meshBounds(centrifugalPump.build({...base, baseplate: false}));
    expect(bare.h).toBeLessThan(skid.h);
    expect(bare.min[1]).toBeGreaterThan(-0.05);
  });

  it('치수 극단에서도 바닥에 선다', () => {
    for (const length of [0.8, 3.5]) {
      for (const width of [0.4, 1.5]) {
        for (const diameter of [0.2, 1.2]) {
          const bounds = meshBounds(
            centrifugalPump.build({...base, length, width, diameter})
          );
          const label = `${length}/${width}/${diameter}`;
          expect(bounds.min[1], label).toBeGreaterThan(-0.05);
        }
      }
    }
  });
});
