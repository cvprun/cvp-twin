import {describe, expect, it} from 'vitest';

import {meshBounds} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder} from '@/lib/twin/parametric/types';

import cncMachine from '@/lib/twin/parametric/builders/cnc-machine';
import industrialOven from '@/lib/twin/parametric/builders/industrial-oven';
import injectionMolder from '@/lib/twin/parametric/builders/injection-molder';
import palletWrapper from '@/lib/twin/parametric/builders/pallet-wrapper';

/** 구동 채널은 같은 이름의 number 파라미터에 물려 있어야 값이 반영된다. */
function expectChannelsBackedByParams(builder: ParametricBuilder): void {
  for (const channel of builder.anim ?? []) {
    const def = builder.params[channel.name];
    expect(def, `${builder.id}.${channel.name}`).toBeDefined();
    expect(def.kind, `${builder.id}.${channel.name}`).toBe('number');
  }
}

describe('생산 기계 구동 채널', () => {
  it.each([
    ['cnc-machine', cncMachine],
    ['injection-molder', injectionMolder],
    ['industrial-oven', industrialOven],
    ['pallet-wrapper', palletWrapper],
  ] as const)('%s 의 채널이 파라미터에 물려 있다', (_id, builder) => {
    expect((builder.anim ?? []).length).toBeGreaterThan(0);
    expectChannelsBackedByParams(builder);
  });
});

describe('cnc-machine', () => {
  // 슬라이드 도어는 옆으로 밀린다 — 열어도 기계가 차지하는 폭이 늘면 안 된다.
  it('도어를 열어도 발자국이 그대로다', () => {
    const closed = meshBounds(
      cncMachine.build({width: 2.4, depth: 2.2, height: 2.4, door: 0})
    );
    const open = meshBounds(
      cncMachine.build({width: 2.4, depth: 2.2, height: 2.4, door: 1})
    );
    expect(open.w).toBeCloseTo(closed.w, 6);
    expect(open.d).toBeCloseTo(closed.d, 6);
  });

  // 칩 컨베이어가 뒤로 빠져나오므로 깊이는 depth 보다 크다 — 그게 이 기계의
  // 실제 점유 면적이고, 배치에서 뒤쪽 여유를 잡는 근거다.
  it('칩 컨베이어가 뒤쪽 점유 면적을 만든다', () => {
    const depth = 2.2;
    const bounds = meshBounds(cncMachine.build({width: 2.4, depth, height: 2.4}));
    expect(bounds.d).toBeGreaterThan(depth);
  });
});

describe('injection-molder', () => {
  // 금형이 열리는 만큼 이동 플래튼이 물러난다. 열린 폭이 취출 로봇이 들어올
  // 자리라, 행정이 지오메트리에 실제로 반영되어야 한다.
  it('clamp 행정이 이동 플래튼을 물러나게 한다', () => {
    const length = 5;
    const height = 2;
    // 플래튼은 베드 위로 솟아 있다. 베드·받침(낮은 y)과 엔드 플래튼·타이 바
    // (−X 끝)를 걸러내면, 남는 것 중 가장 왼쪽이 곧 이동 플래튼이다.
    const movingPlatenAt = (clamp: number): number => {
      const mesh = injectionMolder.build({length, height, clamp});
      let leftmost = Infinity;
      for (let i = 0; i < mesh.positions.length; i += 3) {
        const x = mesh.positions[i];
        const y = mesh.positions[i + 1];
        if (x > -length / 2 + 0.25 && y > height * 0.34 + 0.05) {
          leftmost = Math.min(leftmost, x);
        }
      }
      return leftmost;
    };
    expect(movingPlatenAt(1)).toBeLessThan(movingPlatenAt(0));
  });

  it('치수 극단에서도 바닥에 선다', () => {
    for (const length of [2.5, 12]) {
      for (const height of [1.2, 3.2]) {
        for (const clamp of [0, 1]) {
          const bounds = meshBounds(injectionMolder.build({length, height, clamp}));
          expect(bounds.min[1], `${length}/${height}/${clamp}`).toBeGreaterThan(-0.05);
        }
      }
    }
  });
});

describe('industrial-oven', () => {
  // 여닫이문은 바깥으로 열리므로 앞 통로를 차지한다 — 슬라이드 도어와 반대로
  // 발자국이 **늘어나야** 배치 검토가 맞는다.
  it('문을 열면 앞쪽 발자국이 늘어난다', () => {
    const closed = meshBounds(
      industrialOven.build({width: 2, depth: 1.8, height: 2.2, door: 0})
    );
    const open = meshBounds(
      industrialOven.build({width: 2, depth: 1.8, height: 2.2, door: 1})
    );
    expect(open.d).toBeGreaterThan(closed.d);
  });
});

describe('pallet-wrapper', () => {
  it('회전각이 발자국을 바꾸지 않는다', () => {
    const at0 = meshBounds(
      palletWrapper.build({diameter: 1.6, height: 2.6, rotation: 0, carriage: 0.3})
    );
    for (const rotation of [90, 180, 270, 360]) {
      const turned = meshBounds(
        palletWrapper.build({diameter: 1.6, height: 2.6, rotation, carriage: 0.3})
      );
      expect(turned.w, `rot=${rotation}`).toBeCloseTo(at0.w, 2);
      expect(turned.d, `rot=${rotation}`).toBeCloseTo(at0.d, 2);
    }
  });

  it('캐리지가 마스트 안에서만 오르내린다', () => {
    const height = 2.6;
    for (const carriage of [0, 0.5, 1]) {
      const bounds = meshBounds(
        palletWrapper.build({diameter: 1.6, height, rotation: 0, carriage})
      );
      expect(bounds.min[1], `carriage=${carriage}`).toBeGreaterThan(-0.05);
      expect(bounds.min[1] + bounds.h).toBeLessThanOrEqual(height + 0.13);
    }
  });
});
