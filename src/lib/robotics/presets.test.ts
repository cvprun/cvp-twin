import {describe, expect, it} from 'vitest';

import {tcpOf} from '@/lib/robotics/chain';
import {rotationAngleBetween, rpyToMatrix} from '@/lib/robotics/euler';
import fixture from '@/lib/robotics/fixtures/rb10-1300.json';
import {ROBOT_PRESETS, isRobotPresetId} from '@/lib/robotics/presets';

interface Fixture {
  robot: string;
  model: {jointSigns: number[]; toolMm: number[]; toolRotvec: number[]};
  pairs: {q: number[]; tcp: number[]}[];
}

const DATA = fixture as Fixture;
const RB10 = ROBOT_PRESETS['rb10-1300'];

/**
 * 사실 확정 테스트 — 프리셋의 축 부호·도구 변환이 데이터셋과 맞는다.
 * 공칭 URDF 와 교정된 실기의 차이가 2~3 mm 라 위치 기준은 5 mm 다(로드맵 D2).
 */
describe('robotics/presets rb10-1300', () => {
  it('픽스처는 40쌍이고 추출 스크립트가 고른 모델과 프리셋이 같다', () => {
    expect(DATA.robot).toBe('rb10-1300');
    expect(DATA.pairs).toHaveLength(40);
    DATA.model.jointSigns.forEach((sign, i) => {
      expect(RB10.chain.joints[i].sign).toBe(sign);
    });
    // 도구 변환은 항등 — 기록된 TCP 가 URDF tcp 링크 그 자체다.
    expect(Math.hypot(...DATA.model.toolMm)).toBeLessThan(2);
    expect(Math.hypot(...DATA.model.toolRotvec)).toBeLessThan(0.005);
    expect(RB10.tool.offset).toEqual([0, 0, 0]);
  });

  it('픽스처 40쌍 전부 FK 가 기록된 TCP 와 5 mm · 0.5° 안에서 맞는다', () => {
    let worstPos = 0;
    let worstRot = 0;
    for (const pair of DATA.pairs) {
      const frame = tcpOf(RB10.chain, pair.q, RB10.tool);
      const posMm = Math.hypot(
        frame.p[0] * 1000 - pair.tcp[0],
        frame.p[1] * 1000 - pair.tcp[1],
        frame.p[2] * 1000 - pair.tcp[2]
      );
      const target = rpyToMatrix(pair.tcp[3], pair.tcp[4], pair.tcp[5]);
      const rotDeg = rotationAngleBetween(frame.r, target);
      worstPos = Math.max(worstPos, posMm);
      worstRot = Math.max(worstRot, rotDeg);
    }
    expect(worstPos).toBeLessThanOrEqual(5);
    expect(worstRot).toBeLessThanOrEqual(0.5);
  });

  it('다른 오일러 순서(내재 XYZ)로 읽으면 맞지 않는다 — 규약이 고정축 XYZ 임을 못 박는다', () => {
    // 내재 XYZ = Rx·Ry·Rz. 같은 세 수로 다른 자세가 된다.
    const pair = DATA.pairs[0];
    const frame = tcpOf(RB10.chain, pair.q, RB10.tool);
    const fixedAxis = rpyToMatrix(pair.tcp[3], pair.tcp[4], pair.tcp[5]);
    const intrinsic = rpyToMatrix(pair.tcp[5], pair.tcp[4], pair.tcp[3]);
    expect(rotationAngleBetween(frame.r, fixedAxis)).toBeLessThan(0.5);
    expect(rotationAngleBetween(frame.r, intrinsic)).toBeGreaterThan(5);
  });

  it('프리셋 id 판별', () => {
    expect(isRobotPresetId('rb10-1300')).toBe(true);
    expect(isRobotPresetId('ur5e')).toBe(false);
    expect(isRobotPresetId(3)).toBe(false);
  });
});
