import {describe, expect, it} from 'vitest';

import {MeshBuilder, type Rotation} from '@/lib/twin/parametric/mesh';

import {
  basisOf,
  clampBendToFloor,
  eulerOf,
  mid,
  pitchBasis,
  planeDir,
  planeLateral,
  planeNormal,
  rollBasis,
  spinBasis,
  step,
  type Basis,
  type P3,
} from '@/lib/twin/parametric/builders/arm-chain';

const ANGLES = [-Math.PI, -Math.PI / 2, -0.7, 0, 0.4, Math.PI / 2, Math.PI * 0.9];

function dot(a: P3, b: P3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function length(v: P3): number {
  return Math.hypot(v[0], v[1], v[2]);
}

function expectOrthonormal(b: Basis): void {
  expect(length(b.x)).toBeCloseTo(1, 6);
  expect(length(b.y)).toBeCloseTo(1, 6);
  expect(length(b.z)).toBeCloseTo(1, 6);
  expect(dot(b.x, b.y)).toBeCloseTo(0, 6);
  expect(dot(b.y, b.z)).toBeCloseTo(0, 6);
  expect(dot(b.z, b.x)).toBeCloseTo(0, 6);
  // 오른손 좌표계: x × y = z
  const cx = b.x[1] * b.y[2] - b.x[2] * b.y[1];
  const cy = b.x[2] * b.y[0] - b.x[0] * b.y[2];
  const cz = b.x[0] * b.y[1] - b.x[1] * b.y[0];
  expect(cx).toBeCloseTo(b.z[0], 6);
  expect(cy).toBeCloseTo(b.z[1], 6);
  expect(cz).toBeCloseTo(b.z[2], 6);
}

function expectSameBasis(a: Basis, b: Basis): void {
  for (const axis of ['x', 'y', 'z'] as const) {
    for (let i = 0; i < 3; i++) {
      expect(a[axis][i]).toBeCloseTo(b[axis][i], 6);
    }
  }
}

describe('팔 평면 벡터', () => {
  it('planeDir 은 단위 벡터이고 각 0 은 수직(+Y)이다', () => {
    for (const yaw of ANGLES) {
      const up = planeDir(yaw, 0);
      expect(up[0]).toBeCloseTo(0, 12);
      expect(up[1]).toBeCloseTo(1, 12);
      expect(up[2]).toBeCloseTo(0, 12);
      for (const angle of ANGLES) {
        expect(length(planeDir(yaw, angle))).toBeCloseTo(1, 6);
      }
    }
  });

  it('planeNormal 은 planeDir 에, planeLateral 은 둘 다에 수직이다', () => {
    for (const yaw of ANGLES) {
      for (const angle of ANGLES) {
        const d = planeDir(yaw, angle);
        const n = planeNormal(yaw, angle);
        const l = planeLateral(yaw);
        expect(dot(d, n)).toBeCloseTo(0, 6);
        expect(dot(d, l)).toBeCloseTo(0, 6);
        expect(dot(n, l)).toBeCloseTo(0, 6);
      }
    }
  });
});

describe('step / mid', () => {
  it('방향 배수만큼 나아가고 중점을 구한다', () => {
    expect(step([1, 2, 3], [0, 1, 0], 2)).toEqual([1, 4, 3]);
    expect(mid([0, 0, 0], [2, 4, -6])).toEqual([1, 2, -3]);
  });
});

describe('Basis 회전', () => {
  const seeds: Rotation[] = [
    {},
    {y: 0.8},
    {y: -2.1, x: 0.5},
    {y: 1.2, x: -1.1, z: 0.4},
  ];

  it('roll/pitch/spin 이 정규직교를 보존하고 고정 축을 지킨다', () => {
    for (const seed of seeds) {
      const base = basisOf(seed);
      for (const angle of ANGLES) {
        const rolled = rollBasis(base, angle);
        expectOrthonormal(rolled);
        expect(rolled.y).toEqual(base.y);

        const pitched = pitchBasis(base, angle);
        expectOrthonormal(pitched);
        expect(pitched.x).toEqual(base.x);

        const spun = spinBasis(base, angle);
        expectOrthonormal(spun);
        expect(spun.z).toEqual(base.z);
      }
    }
  });

  // pitchBasis 는 오일러 x 와 같은 합성이어야 한다: Ry(y)·Rx(a)·Rx(da) = Ry(y)·Rx(a+da)
  it('pitch 가 오일러 x 누적과 일치한다', () => {
    const pitched = pitchBasis(basisOf({y: 0.7, x: 0.3}), 0.5);
    expectSameBasis(pitched, basisOf({y: 0.7, x: 0.8}));
  });

  it('roll 이 팔 평면 방향(planeDir)을 바꾸지 않는다', () => {
    const base = basisOf({y: 1.1 + Math.PI / 2, x: 0.6});
    for (const angle of ANGLES) {
      expect(rollBasis(base, angle).y).toEqual(base.y);
    }
    // basisOf 의 y 열이 planeDir 과 같은 방향이다 (yaw = j1 + 90°)
    const d = planeDir(1.1, 0.6);
    for (let i = 0; i < 3; i++) {
      expect(base.y[i]).toBeCloseTo(d[i], 6);
    }
  });
});

describe('clampBendToFloor', () => {
  /** 굽힘 b 를 적용한 도구 방향의 y 성분. 클램프가 지키려는 그 값이다. */
  function toolDirY(tilt: number, roll: number, bend: number): number {
    return (
      Math.cos(tilt) * Math.cos(bend) - Math.cos(roll) * Math.sin(tilt) * Math.sin(bend)
    );
  }

  const TILTS = [-2.4, -1.2, 0, 0.9, 1.57, 2.4];
  const ROLLS = [-Math.PI, -Math.PI / 2, 0, 1.1];
  const BENDS = [-2.1, -1, 0, 0.7, 2.1];

  it('클램프 결과가 항상 바닥 제약을 만족한다', () => {
    for (const tilt of TILTS) {
      for (const roll of ROLLS) {
        for (const bend of BENDS) {
          // anchor 는 1단 리밋이 이미 띄워 둔 상태를 흉내 낸다(floor 위).
          const options = {tilt, roll, bend, anchorY: 0.5, span: 1.2, floor: 0.2};
          const clamped = clampBendToFloor(options);
          const tipY = options.anchorY + options.span * toolDirY(tilt, roll, clamped);
          expect(tipY, `tilt=${tilt} roll=${roll} bend=${bend}`).toBeGreaterThan(
            options.floor - 1e-9
          );
        }
      }
    }
  });

  it('제약을 이미 만족하는 굽힘은 건드리지 않는다', () => {
    for (const tilt of TILTS) {
      for (const roll of ROLLS) {
        for (const bend of BENDS) {
          const options = {tilt, roll, bend, anchorY: 0.5, span: 1.2, floor: 0.2};
          const folded = Math.atan2(Math.sin(bend), Math.cos(bend));
          const satisfied =
            options.anchorY + options.span * toolDirY(tilt, roll, folded) >=
            options.floor;
          if (satisfied) {
            expect(clampBendToFloor(options)).toBeCloseTo(folded, 9);
          }
        }
      }
    }
  });

  it('여유가 충분하면(span 이 낙차보다 짧으면) 어떤 굽힘도 통과한다', () => {
    const clamped = clampBendToFloor({
      tilt: 1.5,
      roll: 0,
      bend: 2.5,
      anchorY: 2,
      span: 0.5,
      floor: 0.03,
    });
    expect(clamped).toBeCloseTo(Math.atan2(Math.sin(2.5), Math.cos(2.5)), 9);
  });
});

describe('eulerOf', () => {
  it('오일러 → Basis → 오일러 왕복이 자세를 보존한다', () => {
    for (const y of ANGLES) {
      for (const x of ANGLES) {
        for (const z of ANGLES) {
          const basis = basisOf({y, x, z});
          expectSameBasis(basisOf(eulerOf(basis)), basis);
        }
      }
    }
  });

  it('롤·굽힘을 누적한 자세도 왕복이 보존된다', () => {
    let basis = basisOf({y: 0.9, x: 0.4});
    basis = rollBasis(basis, 1.7);
    basis = pitchBasis(basis, -0.9);
    basis = rollBasis(basis, -2.8);
    expectSameBasis(basisOf(eulerOf(basis)), basis);
  });

  // 최종 검증은 MeshBuilder 통합이다 — eulerOf 가 낸 각으로 상자를 돌리면
  // 원래 회전과 같은 정점이 나와야 한다.
  it('MeshBuilder 회전과 합성이 일치한다', () => {
    const rotations: Rotation[] = [
      {y: 0.6, x: -1.2, z: 2.2},
      {y: -2.4, x: Math.PI / 2, z: 0.3},
    ];
    for (const rotation of rotations) {
      const direct = new MeshBuilder()
        .box(0.4, 1.2, 0.2, {at: [1, 2, 3], rotation})
        .finish();
      const roundtrip = new MeshBuilder()
        .box(0.4, 1.2, 0.2, {at: [1, 2, 3], rotation: eulerOf(basisOf(rotation))})
        .finish();
      expect(direct.positions.length).toBe(roundtrip.positions.length);
      for (let i = 0; i < direct.positions.length; i++) {
        expect(roundtrip.positions[i]).toBeCloseTo(direct.positions[i], 5);
      }
    }
  });
});
