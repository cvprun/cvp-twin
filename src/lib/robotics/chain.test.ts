import {describe, expect, it} from 'vitest';

import {
  axisRotation,
  flangeOf,
  forwardFrames,
  mat3Apply,
  matrixToRotvec,
  rotvecToMatrix,
  tcpOf,
  toolWithLength,
  type ChainSpec,
  type Mat3,
} from '@/lib/robotics/chain';
import {ROBOT_PRESETS} from '@/lib/robotics/presets';

const RB10 = ROBOT_PRESETS['rb10-1300'];

function expectVec(actual: readonly number[], expected: readonly number[], tol = 1e-9) {
  expected.forEach((value, i) => {
    expect(actual[i]).toBeCloseTo(value, -Math.log10(tol));
  });
}

describe('robotics/chain', () => {
  it('영자세에서 플랜지는 URDF 원점을 전부 더한 자리다', () => {
    const flange = flangeOf(RB10.chain, [0, 0, 0, 0, 0, 0]);
    // z: 0.197 + 0.6127 + 0.57015 + 0 + 0.11715 = 1.497 / y: -0.1875 + 0.1484 - 0.11715 - 0.1153
    expectVec(flange.p, [0, -0.27155, 1.497], 1e-6);
    expectVec(flange.r, [1, 0, 0, 0, 1, 0, 0, 0, 1], 1e-12);
  });

  it('관절 틀은 관절 수 + 1 개고 마지막이 플랜지다', () => {
    const frames = forwardFrames(RB10.chain, [10, 20, 30, 40, 50, 60]);
    expect(frames).toHaveLength(7);
    const flange = flangeOf(RB10.chain, [10, 20, 30, 40, 50, 60]);
    expectVec(frames[6].p, flange.p);
  });

  it('1축만 돌리면 플랜지가 z 축 둘레로 돈다', () => {
    const zero = flangeOf(RB10.chain, [0, 0, 0, 0, 0, 0]);
    const turned = flangeOf(RB10.chain, [90, 0, 0, 0, 0, 0]);
    // z 둘레 +90°: (x, y) → (-y, x)
    expectVec(turned.p, [-zero.p[1], zero.p[0], zero.p[2]], 1e-9);
  });

  it('2축을 앞으로 90° 굽히면 팔이 눕는다 — y 축 오른손 회전', () => {
    const bent = flangeOf(RB10.chain, [0, 90, 0, 0, 0, 0]);
    // 어깨(z=0.197) 위의 길이 1.3 이 +x 로 눕는다.
    expect(bent.p[0]).toBeCloseTo(1.497 - 0.197, 6);
    expect(bent.p[2]).toBeCloseTo(0.197, 6);
  });

  it('부호 -1 관절은 반대로 돈다', () => {
    const mirrored: ChainSpec = {
      ...RB10.chain,
      joints: RB10.chain.joints.map((joint, i) =>
        i === 0 ? {...joint, sign: -1} : joint
      ),
    };
    const a = flangeOf(RB10.chain, [30, 0, 0, 0, 0, 0]);
    const b = flangeOf(mirrored, [-30, 0, 0, 0, 0, 0]);
    expectVec(a.p, b.p);
  });

  it('도구 변환은 플랜지 로컬에서 합성된다', () => {
    const q = [0, 45, 30, 0, 20, 0];
    const flange = flangeOf(RB10.chain, q);
    const tcp = tcpOf(RB10.chain, q, {
      offset: [0, 0, 0.2],
      rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1],
    });
    const expected = mat3Apply(flange.r, [0, 0, 0.2]);
    expectVec(tcp.p, [
      flange.p[0] + expected[0],
      flange.p[1] + expected[1],
      flange.p[2] + expected[2],
    ]);
  });

  it('toolWithLength 는 방향을 지키고 길이만 바꾼다', () => {
    const tool = toolWithLength(
      {offset: [0, 0.3, 0.4], rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1]},
      1
    );
    expectVec(tool.offset, [0, 0.6, 0.8]);
    const zero = toolWithLength(
      {offset: [0, 0, 0], rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1]},
      0.2
    );
    expectVec(zero.offset, [0, 0, 0.2]);
  });

  it('회전 벡터 ↔ 행렬이 왕복한다 (180° 포함)', () => {
    const samples: [number, number, number][] = [
      [0.1, -0.2, 0.3],
      [0, 0, 0],
      [Math.PI, 0, 0],
      [0, Math.PI / Math.SQRT2, Math.PI / Math.SQRT2],
    ];
    for (const v of samples) {
      const back = matrixToRotvec(rotvecToMatrix(v));
      const angle = Math.hypot(...v);
      const backAngle = Math.hypot(...back);
      expect(backAngle).toBeCloseTo(angle, 6);
      if (angle > 1e-6 && Math.PI - angle > 1e-6) {
        expectVec(back, v, 1e-6);
      }
    }
    const rz = axisRotation('z', Math.PI / 2);
    const expected: Mat3 = [0, -1, 0, 1, 0, 0, 0, 0, 1];
    expectVec(rz, expected, 1e-12);
  });
});
