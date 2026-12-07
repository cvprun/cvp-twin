import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {MeshData, ParametricBuilder} from '@/lib/twin/parametric/types';

import cableChain from '@/lib/twin/parametric/builders/cable-chain';
import weldingGantry from '@/lib/twin/parametric/builders/welding-gantry';

/** `joint`·`lift` 채널이 같은 이름의 수치 파라미터를 덮는지. 어긋나면 동작하지 않는 채널이다. */
function expectChannelsBackedByParams(builder: ParametricBuilder): void {
  for (const channel of builder.anim ?? []) {
    if (channel.kind !== 'lift' && channel.kind !== 'joint') {
      continue;
    }
    const def = builder.params[channel.name];
    expect(def, `${builder.id}.${channel.name}`).toBeDefined();
    expect(def.kind).toBe('number');
  }
}

/**
 * 헤드(마스트·토치)의 최저 정점. 마스트는 빔 **앞**(+Z)에 있고 기둥은 스팬 양
 * **끝**에 있으므로, z 하한과 x 창을 함께 걸어야 갈라진다 — 기둥의 벌림 베이스가
 * 마스트만큼 앞으로 나오기 때문에 z 만으로는 구별되지 않는다.
 */
function lowestHead(mesh: MeshData, span: number): {x: number; y: number} {
  const limit = span / 2 - 1.3;
  let best = {x: 0, y: Infinity};
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const [x, y, z] = [mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]];
    if (z >= 0.3 && Math.abs(x) <= limit && y < best.y) {
      best = {x, y};
    }
  }
  return best;
}

function maxX(mesh: MeshData): number {
  let max = -Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    max = Math.max(max, mesh.positions[i]);
  }
  return max;
}

describe('welding-gantry', () => {
  const base = {
    span: 9,
    height: 7,
    stroke: 4,
    carriage: 0.5,
    lift: 0.5,
    heads: 2,
    tool: 'welder',
    ladder: true,
  };
  it('주행·승강 채널이 파라미터에 물려 있다', () => {
    expect((weldingGantry.anim ?? []).map(c => `${c.name}:${c.kind}`)).toEqual([
      'carriage:lift',
      'lift:lift',
    ]);
    expectChannelsBackedByParams(weldingGantry);
  });

  it('carriage 가 헤드를 +X 로 옮긴다', () => {
    const positions = [0, 0.5, 1].map(
      carriage => lowestHead(weldingGantry.build({...base, carriage}), base.span).x
    );
    expect(positions[1]).toBeGreaterThan(positions[0]);
    expect(positions[2]).toBeGreaterThan(positions[1]);
  });

  // 기둥과 빔은 제자리에 있어야 한다 — 캐리지를 움직일 때마다 발자국이 달라지면
  // 배치 스냅을 신뢰할 수 없다.
  it('캐리지가 움직여도 발자국이 그대로다', () => {
    const at0 = meshBounds(weldingGantry.build({...base, carriage: 0}));
    const at1 = meshBounds(weldingGantry.build({...base, carriage: 1}));
    expect(at1.w).toBeCloseTo(at0.w, 6);
    expect(at1.d).toBeCloseTo(at0.d, 6);
  });

  it('lift 가 토치를 단조로 내리고 바닥 위에 멈춘다', () => {
    // 통로를 끄고 잰다 — 통로 브래킷이 상단 위치의 토치보다 낮게 매달려 있어,
    // 켜 둔 채로는 lift=0 에서 브래킷을 재게 된다.
    const tips = [0, 0.5, 1].map(
      lift =>
        lowestHead(weldingGantry.build({...base, ladder: false, lift}), base.span).y
    );
    expect(tips[1]).toBeLessThan(tips[0]);
    expect(tips[2]).toBeLessThan(tips[1]);
    expect(tips[2]).toBeGreaterThan(0);
  });

  /**
   * 행정은 파라미터 clamp 로 막을 수 없다 — 바닥까지의 거리가 높이와 도구 길이에
   * 함께 달려 있어서, 낮은 겐트리에 긴 행정을 주면 토치가 바닥을 뚫는다. 빌더가
   * 접는 것이 유일한 방어라 극단 조합 전부를 훑는다.
   */
  it('낮은 겐트리에 긴 행정을 줘도 토치가 바닥을 뚫지 않는다', () => {
    for (const height of [3, 5, 14]) {
      for (const stroke of [1, 4, 8]) {
        for (const tool of ['none', 'gripper', 'suction', 'welder']) {
          const mesh = weldingGantry.build({...base, height, stroke, tool, lift: 1});
          const label = `${height}/${stroke}/${tool}`;
          expect(lowestHead(mesh, base.span).y, label).toBeGreaterThan(0);
          expect(meshBounds(mesh).min[1], label).toBeGreaterThan(-0.05);
        }
      }
    }
  });

  it('헤드를 늘려도 주행 구간 안에 머문다', () => {
    for (const heads of [1, 2, 3]) {
      for (const carriage of [0, 1]) {
        const mesh = weldingGantry.build({...base, heads, carriage, ladder: false});
        // 헤드 무리가 기둥 발치를 침범하면 안 된다. 벌림 베이스의 반폭이 대략
        // 1.0 m 라, 그 안쪽에 머무는지로 본다.
        let max = -Infinity;
        for (let i = 0; i < mesh.positions.length; i += 3) {
          if (mesh.positions[i + 2] >= 0.3 && Math.abs(mesh.positions[i]) <= 3.2) {
            max = Math.max(max, mesh.positions[i]);
          }
        }
        expect(max, `heads=${heads} carriage=${carriage}`).toBeLessThan(
          base.span / 2 - 1
        );
      }
    }
  });

  it('사다리를 끄면 통로까지 사라진다', () => {
    const withLadder = weldingGantry.build({...base, ladder: true});
    const without = weldingGantry.build({...base, ladder: false});
    expect(without.positions.length).toBeLessThan(withLadder.positions.length);
    // 통로는 빔 뒤(-Z)에 매달린다 — 끄면 깊이가 줄어든다.
    expect(meshBounds(without).d).toBeLessThan(meshBounds(withLadder).d);
  });

  it('스팬 극단에서도 바닥에 선다', () => {
    for (const span of [3, 24]) {
      for (const height of [3, 14]) {
        const bounds = meshBounds(
          weldingGantry.build({...base, span, height, lift: 1})
        );
        expect(bounds.min[1], `${span}/${height}`).toBeGreaterThan(-0.05);
      }
    }
  });
});

describe('cable-chain', () => {
  const base = {length: 4, width: 0.15, height: 0.09, carriage: 0.5, trough: false};

  it('이동단 채널이 파라미터에 물려 있다', () => {
    expect((cableChain.anim ?? []).map(c => `${c.name}:${c.kind}`)).toEqual([
      'carriage:lift',
    ]);
    expectChannelsBackedByParams(cableChain);
  });

  /**
   * 체인 길이가 일정하므로 벤드는 이동단의 **절반** 속도로 움직인다. 벤드를 이동단에
   * 붙여 그리면 체인이 늘었다 줄었다 하는 물건이 된다 — 이 비율이 그 구별이다.
   */
  it('벤드가 이동단의 절반 속도로 움직인다', () => {
    const ends = [0, 0.5, 1].map(carriage =>
      maxX(cableChain.build({...base, carriage}))
    );
    const full = ends[2] - ends[0];
    expect(full).toBeGreaterThan(0);
    expect(ends[1] - ends[0]).toBeCloseTo(full / 2, 6);
  });

  // 마디 수가 곧 체인 길이다. 이동단이 어디에 있든 같아야 한다(내림 오차 ±1 마디).
  it('이동단이 어디에 있든 마디 수가 같다', () => {
    const counts = [0, 0.25, 0.5, 0.75, 1].map(
      carriage => cableChain.build({...base, carriage}).positions.length
    );
    const linkVertices = 36 * 3;
    for (const count of counts) {
      expect(Math.abs(count - counts[0])).toBeLessThanOrEqual(2 * linkVertices);
    }
  });

  it('주행 구간 밖으로 나가지 않는다', () => {
    for (const length of [0.6, 4, 20]) {
      for (const carriage of [0, 1]) {
        const bounds = meshBounds(cableChain.build({...base, length, carriage}));
        expect(bounds.w, `${length}/${carriage}`).toBeLessThanOrEqual(length + 0.01);
        expect(bounds.min[1]).toBeGreaterThan(-0.05);
      }
    }
  });

  it('트로프가 체인을 감싼다', () => {
    const bare = meshBounds(cableChain.build({...base, trough: false}));
    const boxed = meshBounds(cableChain.build({...base, trough: true}));
    expect(boxed.d).toBeGreaterThan(bare.d);
    expect(boxed.min[1]).toBeGreaterThanOrEqual(0);
  });
});
