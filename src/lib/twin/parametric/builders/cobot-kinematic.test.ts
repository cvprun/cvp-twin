import {describe, expect, it} from 'vitest';

import {tcpOf, toolWithLength} from '@/lib/robotics/chain';
import fixture from '@/lib/robotics/fixtures/rb10-1300.json';
import {ROBOT_PRESETS} from '@/lib/robotics/presets';
import {meshBounds} from '@/lib/twin/parametric/mesh';

import cobotKinematic from '@/lib/twin/parametric/builders/cobot-kinematic';

interface Fixture {
  pairs: {q: number[]; tcp: number[]}[];
}

const DATA = fixture as Fixture;
const RB10 = ROBOT_PRESETS['rb10-1300'];

function paramsOf(q: readonly number[], extra: Record<string, number | string> = {}) {
  return {
    model: 'rb10-1300',
    j1: q[0],
    j2: q[1],
    j3: q[2],
    j4: q[3],
    j5: q[4],
    j6: q[5],
    tool: 'welder',
    toolLength: 0,
    ...extra,
  };
}

describe('cobot-kinematic', () => {
  it('여섯 관절 전부를 joint 채널로 선언하고 0.1° 양자화를 요구한다', () => {
    const names = (cobotKinematic.anim ?? []).map(channel => channel.name);
    expect(names).toEqual(['j1', 'j2', 'j3', 'j4', 'j5', 'j6']);
    for (const channel of cobotKinematic.anim ?? []) {
      expect(channel.kind).toBe('joint');
      expect(channel.quantum).toBe(0.1);
      expect(cobotKinematic.params).toHaveProperty(channel.name);
    }
  });

  it('기본 자세가 바닥 위에 선다', () => {
    const defaults = Object.fromEntries(
      Object.entries(cobotKinematic.params).map(([key, def]) => [key, def.default])
    );
    const bounds = meshBounds(cobotKinematic.build(defaults));
    expect(bounds.min[1]).toBeGreaterThan(-0.05);
    expect(bounds.h).toBeGreaterThan(0.5);
  });

  // 메시 == FK. 앵커가 체인 계산과 어긋나면 궤적선이 토치 끝을 지나지 않는다.
  it('TCP 앵커가 체인 FK 를 Y-up 으로 옮긴 값과 일치한다', () => {
    for (const pair of DATA.pairs.slice(0, 10)) {
      const mesh = cobotKinematic.build(paramsOf(pair.q));
      const tcp = tcpOf(RB10.chain, pair.q, RB10.tool);
      const anchor = mesh.anchors?.tcp;
      expect(anchor).toBeDefined();
      expect(anchor!.at[0]).toBeCloseTo(tcp.p[0], 6);
      expect(anchor!.at[1]).toBeCloseTo(tcp.p[2], 6);
      expect(anchor!.at[2]).toBeCloseTo(-tcp.p[1], 6);
    }
  });

  it('toolLength 는 TCP 를 플랜지 전방으로 민다', () => {
    const q = DATA.pairs[0].q;
    const base = cobotKinematic.build(paramsOf(q)).anchors!.tcp;
    const pushed = cobotKinematic.build(paramsOf(q, {toolLength: 0.2})).anchors!.tcp;
    const dx = pushed.at[0] - base.at[0];
    const dy = pushed.at[1] - base.at[1];
    const dz = pushed.at[2] - base.at[2];
    expect(Math.hypot(dx, dy, dz)).toBeCloseTo(0.2, 6);
    // 민 방향이 앵커의 forward 와 같다.
    expect(dx / 0.2).toBeCloseTo(base.forward[0], 6);
    expect(dy / 0.2).toBeCloseTo(base.forward[1], 6);
    expect(dz / 0.2).toBeCloseTo(base.forward[2], 6);
    // 체인 쪽 계산과도 같다.
    const tool = toolWithLength(RB10.tool, 0.2, [0, -1, 0]);
    const tcp = tcpOf(RB10.chain, q, tool);
    expect(pushed.at[0]).toBeCloseTo(tcp.p[0], 6);
    expect(pushed.at[1]).toBeCloseTo(tcp.p[2], 6);
  });

  it('관절 극단과 감긴 각에서도 유한한 지오메트리를 낸다', () => {
    for (const q of [
      [360, -360, 360, -360, 360, -360],
      [0, 0, 0, 0, 0, 0],
      [-219, 444, 180, -180, 90, 0],
    ]) {
      const mesh = cobotKinematic.build(paramsOf(q));
      expect(mesh.positions.every(Number.isFinite)).toBe(true);
      expect(mesh.positions.length / 3).toBeLessThan(15000);
    }
  });

  it('모르는 기종은 기본 프리셋으로 되돌아간다', () => {
    const q = DATA.pairs[0].q;
    const a = cobotKinematic.build(paramsOf(q));
    const b = cobotKinematic.build(paramsOf(q, {model: 'ur5e'}));
    expect(b.anchors!.tcp.at).toEqual(a.anchors!.tcp.at);
  });
});
