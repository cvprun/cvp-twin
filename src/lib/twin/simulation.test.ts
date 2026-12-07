import {describe, expect, it} from 'vitest';

import {
  EMPTY_SCENARIO,
  parseScenario,
  scenarioKeys,
  scenarioValuesAt,
  type TwinScenarioSpec,
} from '@/lib/twin/simulation';

const spec: TwinScenarioSpec = {
  version: 1,
  durationMs: 10_000,
  seed: 42,
  initial: {'n1::state': 0, 'n1::temp': 20},
  events: [
    {kind: 'set', t: 1000, key: 'n1::state', value: 1},
    {kind: 'ramp', t: 2000, key: 'n1::temp', from: 20, to: 120, durationMs: 4000},
    {kind: 'set', t: 8000, key: 'n1::state', value: 2},
  ],
};

describe('parseScenario', () => {
  it('빈 입력은 기본 각본이다', () => {
    expect(parseScenario(null)).toEqual(EMPTY_SCENARIO);
    expect(parseScenario([])).toEqual(EMPTY_SCENARIO);
  });

  // 편집기가 순서를 흐트러뜨려도 결과가 같아야 "같은 각본은 같은 결과"가 성립한다.
  it('이벤트를 시각순으로 세운다', () => {
    const parsed = parseScenario({
      events: [
        {kind: 'set', t: 500, key: 'a', value: 2},
        {kind: 'set', t: 100, key: 'a', value: 1},
      ],
    });

    expect(parsed.events.map(event => event.t)).toEqual([100, 500]);
  });

  it('모양이 어긋난 이벤트는 버린다', () => {
    const parsed = parseScenario({
      events: [
        {kind: 'set', key: 'a'},
        {kind: 'set', t: 0},
        {kind: 'telepathy', t: 0, key: 'a'},
        {kind: 'set', t: 0, key: 'a', value: 1},
      ],
    });

    expect(parsed.events).toHaveLength(1);
  });

  // 길이 0 짜리 램프는 나눗셈에서 무한대를 만든다.
  it('길이 0 인 램프와 주기 0 인 잡음은 버린다', () => {
    const parsed = parseScenario({
      events: [
        {kind: 'ramp', t: 0, key: 'a', from: 0, to: 1, durationMs: 0},
        {kind: 'noise', t: 0, key: 'b', center: 0, amplitude: 1, periodMs: 0},
      ],
    });

    expect(parsed.events).toHaveLength(0);
  });
});

describe('scenarioValuesAt', () => {
  it('시작 시점은 초기값이다', () => {
    expect(scenarioValuesAt(spec, 0)).toEqual({'n1::state': 0, 'n1::temp': 20});
  });

  it('지나간 set 이벤트가 반영된다', () => {
    expect(scenarioValuesAt(spec, 1500)['n1::state']).toBe(1);
  });

  it('램프는 구간 안에서 선형으로 오른다', () => {
    expect(scenarioValuesAt(spec, 4000)['n1::temp']).toBeCloseTo(70);
    expect(scenarioValuesAt(spec, 6000)['n1::temp']).toBeCloseTo(120);
  });

  it('램프가 끝난 뒤에도 끝값을 유지한다', () => {
    expect(scenarioValuesAt(spec, 9000)['n1::temp']).toBeCloseTo(120);
  });

  it('마지막 이벤트 뒤에는 그 값이 남는다', () => {
    expect(scenarioValuesAt(spec, 9999)['n1::state']).toBe(2);
  });

  // 실행할 때마다 결과가 달라지면 두 배치안을 비교할 수 없다.
  it('같은 시각을 두 번 물으면 같은 답이다', () => {
    const noisy: TwinScenarioSpec = {
      ...spec,
      events: [
        {
          kind: 'noise',
          t: 0,
          key: 'n1::flow',
          center: 50,
          amplitude: 5,
          periodMs: 500,
        },
      ],
    };

    expect(scenarioValuesAt(noisy, 3333)).toEqual(scenarioValuesAt(noisy, 3333));
  });

  // 스크럽은 시간을 앞뒤로 건너뛴다. 상태를 이어 가는 난수는 같은 시각에 다른
  // 값을 내서, 12초 지점을 두 번 보는 것만으로 화면이 달라진다.
  it('앞뒤로 건너뛰어도 같은 시각이면 같은 값이다', () => {
    const noisy: TwinScenarioSpec = {
      ...spec,
      events: [
        {
          kind: 'noise',
          t: 0,
          key: 'n1::flow',
          center: 50,
          amplitude: 5,
          periodMs: 500,
        },
      ],
    };

    const forward = scenarioValuesAt(noisy, 7000);
    scenarioValuesAt(noisy, 9000);
    const backward = scenarioValuesAt(noisy, 7000);

    expect(backward).toEqual(forward);
  });

  it('시드가 다르면 이야기가 다르다', () => {
    const noise = {
      kind: 'noise' as const,
      t: 0,
      key: 'n1::flow',
      center: 50,
      amplitude: 5,
      periodMs: 500,
    };
    const a = scenarioValuesAt({...spec, seed: 1, events: [noise]}, 3333);
    const b = scenarioValuesAt({...spec, seed: 2, events: [noise]}, 3333);

    expect(a['n1::flow']).not.toBe(b['n1::flow']);
  });

  // 잡음 함수를 생성 신호 모듈에서 `shared/twin-noise` 로 옮겼다(트윈 값 REST API 로드맵 Phase 3).
  // 옮기기 전의 각본 값을 그대로 고정해 저장된 각본의 재생이 달라지지 않았음을 보인다.
  it('잡음 값은 옮기기 전과 같다', () => {
    const noisy: TwinScenarioSpec = {
      ...spec,
      seed: 7,
      events: [
        {
          kind: 'noise',
          t: 0,
          key: 'n1::speed',
          center: 10,
          amplitude: 2,
          periodMs: 1000,
        },
      ],
    };
    const expected: Array<[number, number]> = [
      [0, 8.880962580442429],
      [250, 9.573713212041184],
      [1500, 10.584658766165376],
      [123456, 11.120965844467282],
    ];
    for (const [t, value] of expected) {
      expect(
        scenarioValuesAt({...noisy, durationMs: 200_000}, t)['n1::speed']
      ).toBeCloseTo(value, 12);
    }
  });

  it('잡음은 진폭 안에 머문다', () => {
    const noisy: TwinScenarioSpec = {
      ...spec,
      events: [
        {
          kind: 'noise',
          t: 0,
          key: 'n1::flow',
          center: 50,
          amplitude: 5,
          periodMs: 500,
        },
      ],
    };

    for (let t = 0; t < 10_000; t += 137) {
      const value = scenarioValuesAt(noisy, t)['n1::flow'] as number;
      expect(value).toBeGreaterThanOrEqual(45);
      expect(value).toBeLessThanOrEqual(55);
    }
  });
});

describe('scenarioKeys', () => {
  it('초기값과 이벤트가 건드리는 키를 모은다', () => {
    expect(scenarioKeys(spec)).toEqual(['n1::state', 'n1::temp']);
  });
});
