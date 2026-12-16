/**
 * 저장된 각본의 견본. host 의 저장소에 들어 있는 각본(`spec`, JSON)의 꼴을 손으로 적었다.
 */

/** 사건 종류(set · ramp · noise)를 모두 담은 각본. 사건을 시각 순서와 다르게 적었다. */
export const EVERY_EVENT_SCENARIO: unknown = {
  version: 1,
  durationMs: 60000,
  seed: 7,
  initial: {
    'node_oven0001::temp': 25,
    'node_oven0001::door': false,
    'node_conv0001::mode': 'auto',
    'node_conv0001::beltScroll': null,
  },
  events: [
    {
      kind: 'noise',
      t: 20000,
      key: 'node_conv0001::beltScroll',
      center: 0.5,
      amplitude: 0.1,
      periodMs: 2000,
    },
    {
      kind: 'ramp',
      t: 5000,
      key: 'node_oven0001::temp',
      from: 25,
      to: 230,
      durationMs: 30000,
    },
    {kind: 'set', t: 0, key: 'node_conv0001::beltScroll', value: 0.5},
    {kind: 'set', t: 40000, key: 'node_oven0001::door', value: true},
    {kind: 'set', t: 45000, key: 'node_conv0001::mode', value: 'stop'},
    {kind: 'set', t: 45000, key: 'node_conv0001::beltScroll', value: 0},
  ],
};

/** 손으로 고쳐 어긋난 각본. 읽을 수 없는 사건은 버리고 잘못된 값은 기본값으로 바꾼다. */
export const DAMAGED_SCENARIO: unknown = {
  version: 3,
  durationMs: -100,
  seed: 'seven',
  initial: {a: 1, b: {nested: true}, c: [1], d: null, e: 'text', f: true},
  events: [
    null,
    'event',
    {kind: 'set', t: 100, key: '', value: 1},
    {kind: 'set', t: -1, key: 'a', value: 1},
    {kind: 'set', t: 100, key: 'a', value: null},
    {kind: 'set', t: 100, key: 'a', value: {x: 1}},
    {kind: 'set', key: 'a', value: 1},
    {kind: 'ramp', t: 200, key: 'a', from: 0, to: 1, durationMs: 0},
    {kind: 'ramp', t: 200, key: 'a', from: 'x', durationMs: 1000},
    {kind: 'noise', t: 300, key: 'a', center: 1, amplitude: -2, periodMs: 500},
    {kind: 'noise', t: 300, key: 'a', center: 1, amplitude: 2, periodMs: 0},
    {kind: 'jump', t: 400, key: 'a'},
    {kind: 'set', t: 50, key: 'a', value: 'early'},
  ],
};

/** 각본이 아닌 입력. 빈 각본으로 읽는다. */
export const NOT_SCENARIOS: ReadonlyArray<readonly [string, unknown]> = [
  ['null', null],
  ['undefined', undefined],
  ['글자', 'scenario'],
  ['배열', []],
  ['빈 객체', {}],
];
