import {describe, expect, it} from 'vitest';

import {
  twinBindingInputSchema,
  twinBindingsReplaceSchema,
  twinDocumentSaveSchema,
  twinScenarioSpecSchema,
  twinValuesWriteSchema,
} from '@/schemas/twin';

const IMAGE = 'b2222222-2222-2222-2222-222222222222';

function binding(kind: string, target: unknown, extra: Record<string, unknown> = {}) {
  const key = kind === 'screen_image' ? {} : {key: 'n1.state'};
  return {nodeId: 'n1', slot: 'state', kind, ...key, target, ...extra};
}

describe('twinBindingInputSchema', () => {
  it.each([
    ['value', {initial: 3}],
    ['value', {initial: true, input: {kind: 'toggle'}}],
    ['value', {initial: 'run', input: {kind: 'select', options: ['run', 'stop']}}],
    ['value', {initial: 5, input: {kind: 'number', min: 0, max: 10, step: 0.5}}],
    ['value', {initial: 20, staleAfterSec: 30}],
    ['screen_image', {imageId: IMAGE}],
  ])('%s %j 를 받는다', (kind, target) => {
    const parsed = twinBindingInputSchema.parse(binding(kind, target));
    expect(parsed.rules).toEqual({});
  });

  it.each([
    ['종류 밖', 'signal', {wave: 'constant', value: 1}],
    ['옛 수동 값', 'manual', {value: 1}],
    ['처음 값 없음', 'value', {value: 1}],
    ['토글에 숫자', 'value', {initial: 1, input: {kind: 'toggle'}}],
    [
      '고르기 목록 밖',
      'value',
      {initial: 'x', input: {kind: 'select', options: ['a']}},
    ],
    ['범위 밖 숫자', 'value', {initial: 11, input: {kind: 'number', max: 10}}],
    [
      '최솟값이 최댓값보다 큼',
      'value',
      {initial: 1, input: {kind: 'number', min: 5, max: 2}},
    ],
    ['무한대', 'value', {initial: Infinity}],
    ['257자 글자', 'value', {initial: 'x'.repeat(257)}],
    ['끊김 기준 0초', 'value', {initial: 1, staleAfterSec: 0}],
    ['끊김 기준 하루 넘음', 'value', {initial: 1, staleAfterSec: 86_401}],
    ['끊김 기준 소수', 'value', {initial: 1, staleAfterSec: 1.5}],
    ['UUID 가 아닌 이미지', 'screen_image', {imageId: 'poster'}],
    ['다른 종류의 target', 'screen_image', {initial: 1}],
  ])('%s 는 거절한다', (_label, kind, target) => {
    expect(twinBindingInputSchema.safeParse(binding(kind, target)).success).toBe(false);
  });

  it.each([[''], ['A'], ['-a'], ['a b'], ['가.온도'], ['a'.repeat(129)]])(
    '키 %j 는 거절한다',
    key => {
      expect(
        twinBindingInputSchema.safeParse(binding('value', {initial: 1}, {key})).success
      ).toBe(false);
    }
  );

  it('값 채널은 키가 있어야 하고, 화면 이미지는 키를 받지 않는다', () => {
    const {key: _key, ...withoutKey} = binding('value', {initial: 1}) as {key?: string};
    expect(twinBindingInputSchema.safeParse(withoutKey).success).toBe(false);
    expect(
      twinBindingInputSchema.safeParse(
        binding('screen_image', {imageId: IMAGE}, {key: 'n1.screen'})
      ).success
    ).toBe(false);
  });

  it('가장 긴 target 도 표의 한도(4096자) 안이고, 규칙은 크기 상한이 있다', () => {
    const options = Array.from({length: 32}, (_, i) => `${'o'.repeat(60)}${i}`);
    const longTarget = {
      initial: options[0],
      input: {kind: 'select', options},
      staleAfterSec: 86_400,
    };
    expect(twinBindingInputSchema.safeParse(binding('value', longTarget)).success).toBe(
      true
    );
    const rules = {label: 'x'.repeat(16_400)};
    expect(
      twinBindingInputSchema.safeParse(binding('value', {initial: 1}, {rules})).success
    ).toBe(false);
  });

  it('target 의 모르는 키는 저장하지 않는다', () => {
    const parsed = twinBindingInputSchema.parse(
      binding('screen_image', {imageId: IMAGE, assetId: 'video'})
    );
    expect(parsed.target).toEqual({imageId: IMAGE});
  });
});

describe('twinBindingsReplaceSchema', () => {
  it('같은 노드 · 채널이 둘이면 거절한다', () => {
    const result = twinBindingsReplaceSchema.safeParse({
      bindings: [
        binding('value', {initial: 1}),
        binding('value', {initial: 2}, {key: 'n1.other'}),
      ],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(['bindings', 1, 'slot']);
  });

  it('같은 별칭 키가 둘이면 거절한다', () => {
    const result = twinBindingsReplaceSchema.safeParse({
      bindings: [
        binding('value', {initial: 1}),
        binding('value', {initial: 2}, {slot: 'speed'}),
      ],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues).toHaveLength(1);
    expect(result.error?.issues[0].path).toEqual(['bindings', 1, 'key']);
    expect(result.error?.issues[0].message).toBe('duplicate key');
  });
});

describe('twinValuesWriteSchema', () => {
  it('채널 값과 처음 값으로 되돌리는 null 을 받는다', () => {
    const parsed = twinValuesWriteSchema.parse({
      values: {
        'line-1.temp': 21.5,
        'line-1.run': true,
        'line-1.mode': 'auto',
        'line-1.x': null,
      },
    });
    expect(Object.keys(parsed.values)).toHaveLength(4);
  });

  it.each([
    ['빈 객체', {}],
    ['2,001키', Object.fromEntries(Array.from({length: 2001}, (_, i) => [`k${i}`, 1]))],
    ['257자 글자', {k: 'x'.repeat(257)}],
    ['형식이 틀린 키', {'Line.Temp': 1}],
    ['배열 값', {k: [1]}],
    ['객체 값', {k: {v: 1}}],
  ])('%s 는 거절한다', (_label, values) => {
    expect(twinValuesWriteSchema.safeParse({values}).success).toBe(false);
  });

  it('한도까지(2,000키 · 256자)는 받는다', () => {
    const values = Object.fromEntries(
      Array.from({length: 2000}, (_, i) => [`k${i}`, 1])
    );
    expect(twinValuesWriteSchema.safeParse({values}).success).toBe(true);
    expect(
      twinValuesWriteSchema.safeParse({values: {k: 'x'.repeat(256)}}).success
    ).toBe(true);
  });
});

describe('twinDocumentSaveSchema', () => {
  it('객체 · 버전 · nodes 배열만 보고 나머지 키는 그대로 둔다', () => {
    const parsed = twinDocumentSaveSchema.parse({
      expectedVersion: 3,
      document: {version: 2, units: 'meter', nodes: [{id: 'a'}], environment: {sky: 1}},
    });
    expect(parsed.document.environment).toEqual({sky: 1});
    expect(
      twinDocumentSaveSchema.safeParse({expectedVersion: 3, document: {version: 2}})
        .success
    ).toBe(false);
    expect(
      twinDocumentSaveSchema.safeParse({
        expectedVersion: 0,
        document: {version: 2, nodes: []},
      }).success
    ).toBe(false);
  });
});

describe('twinScenarioSpecSchema', () => {
  const base = {version: 1, durationMs: 60_000, seed: 1, initial: {'n1::state': 'run'}};

  it('set · ramp · noise 사건을 받고 음수 진폭은 크기로 본다', () => {
    const parsed = twinScenarioSpecSchema.parse({
      ...base,
      events: [
        {kind: 'set', t: 0, key: 'n1::state', value: 'stop'},
        {kind: 'ramp', t: 1000, key: 'n1::speed', from: 0, to: 2, durationMs: 5000},
        {
          kind: 'noise',
          t: 0,
          key: 'n1::temp',
          center: 40,
          amplitude: -3,
          periodMs: 1000,
        },
      ],
    });
    expect(parsed.events[2]).toMatchObject({amplitude: 3});
  });

  it('길이 0 램프 · 음수 시각 · 빈 키는 거절한다', () => {
    for (const event of [
      {kind: 'ramp', t: 0, key: 'k', from: 0, to: 1, durationMs: 0},
      {kind: 'set', t: -1, key: 'k', value: 1},
      {kind: 'set', t: 0, key: '', value: 1},
    ]) {
      expect(twinScenarioSpecSchema.safeParse({...base, events: [event]}).success).toBe(
        false
      );
    }
  });
});
