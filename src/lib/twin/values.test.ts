import {describe, expect, it} from 'vitest';

import {
  channelKeyProblems,
  channelTypeOf,
  defaultChannelKey,
  isChannelKey,
  mergeSnapshot,
  staleKeysAt,
} from '@/lib/twin/values';
import type {TwinBinding, TwinBindingInput, TwinValuesSnapshot} from '@/types/twin';
import {TWIN_CHANNEL_KEY_MAX, TWIN_CHANNEL_KEY_PATTERN} from '@/types/twin';

const NONE = new Set<string>();

describe('defaultChannelKey', () => {
  it('노드 이름을 소문자로 바꾸고 허용하지 않는 글자를 - 로 바꾼다', () => {
    expect(defaultChannelKey('Line 1 Conveyor', 'n1', 'speed', NONE)).toBe(
      'line-1-conveyor.speed'
    );
    expect(defaultChannelKey('  Oven #2 (front) ', 'n1', 'Temp', NONE)).toBe(
      'oven-2-front.temp'
    );
  });

  it('한글 이름 노드는 노드 id 로 짓는다', () => {
    expect(defaultChannelKey('컨베이어', 'belt-01', 'speed', NONE)).toBe(
      'belt-01.speed'
    );
    expect(defaultChannelKey('', 'N_7', 'state', NONE)).toBe('n_7.state');
    expect(defaultChannelKey('컨베이어', '가', '상태', NONE)).toBe('node.value');
  });

  it('이미 쓰는 키와 겹치면 -2 · -3 을 붙인다', () => {
    const taken = new Set(['belt.speed', 'belt.speed-2']);
    expect(defaultChannelKey('Belt', 'n1', 'speed', taken)).toBe('belt.speed-3');
    expect(defaultChannelKey('Belt', 'n1', 'speed', new Set(['belt.speed']))).toBe(
      'belt.speed-2'
    );
  });

  it.each([
    ['Line 1', 'n1', 'speed'],
    ['---', '...', '___'],
    ['.hidden', 'n', '-x-'],
    ['x'.repeat(200), 'n', 'y'.repeat(64)],
    ['a'.repeat(127), 'n', 'b'],
    ['보일러 3호기', 'f7a1c2d4-1111-4222-8333-444455556666', 'temperature'],
  ])('결과는 언제나 키 형식에 맞는다 (%s, %s, %s)', (name, id, slot) => {
    const taken = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const key = defaultChannelKey(name, id, slot, taken);
      expect(key).toMatch(TWIN_CHANNEL_KEY_PATTERN);
      expect(key.length).toBeLessThanOrEqual(TWIN_CHANNEL_KEY_MAX);
      expect(taken.has(key)).toBe(false);
      taken.add(key);
    }
  });
});

describe('isChannelKey · channelTypeOf', () => {
  it('키 형식과 처음 값의 자료형을 판정한다', () => {
    expect(isChannelKey('line-1.temp')).toBe(true);
    expect(isChannelKey('Line')).toBe(false);
    expect(isChannelKey('a'.repeat(129))).toBe(false);
    expect(channelTypeOf(1)).toBe('number');
    expect(channelTypeOf(false)).toBe('boolean');
    expect(channelTypeOf('auto')).toBe('string');
  });
});

describe('channelKeyProblems', () => {
  const value = (slot: string, key: string): TwinBindingInput => ({
    nodeId: 'n1',
    slot,
    kind: 'value',
    key,
    target: {initial: 0},
    rules: {},
  });

  it('형식이 틀린 키와 겹친 키를 모두 표시하고 나머지는 싣지 않는다', () => {
    const a = value('a', 'line.temp');
    const b = value('b', 'line.temp');
    const c = value('c', 'Line Temp');
    const d = value('d', 'line.speed');
    const screen: TwinBindingInput = {
      nodeId: 'n1',
      slot: 'screen',
      kind: 'screen_image',
      target: {imageId: 'b2222222-2222-2222-2222-222222222222'},
      rules: {},
    };
    const problems = channelKeyProblems([a, b, c, d, screen]);
    expect(problems.get(a)).toBe('duplicate');
    expect(problems.get(b)).toBe('duplicate');
    expect(problems.get(c)).toBe('invalid');
    expect(problems.has(d)).toBe(false);
    expect(problems.has(screen)).toBe(false);
  });
});

function snapshot(
  values: TwinValuesSnapshot['values'],
  full = true,
  cursor = 'e.1'
): TwinValuesSnapshot {
  return {cursor, full, now: '2026-12-04T00:00:10.000Z', values};
}

describe('mergeSnapshot', () => {
  const first = snapshot({
    a: {value: 1, at: '2026-12-04T00:00:01.000Z'},
    b: {value: true, at: null},
  });

  it('앞 응답이 없으면 새 응답 그대로다', () => {
    expect(mergeSnapshot(undefined, first)).toBe(first);
  });

  it('full 이면 사라진 키가 빠지고, 같은 채널은 앞의 객체다', () => {
    const next = mergeSnapshot(
      first,
      snapshot({a: {value: 1, at: '2026-12-04T00:00:01.000Z'}}, true, 'f.1')
    );
    expect(Object.keys(next.values)).toEqual(['a']);
    expect(next.values.a).toBe(first.values.a);
    expect(next.cursor).toBe('f.1');
  });

  it('변경분은 앞 값 위에 얹는다', () => {
    const next = mergeSnapshot(
      first,
      snapshot({b: {value: false, at: '2026-12-04T00:00:02.000Z'}}, false, 'e.2')
    );
    expect(next.values).toEqual({
      a: first.values.a,
      b: {value: false, at: '2026-12-04T00:00:02.000Z'},
    });
    expect(next.values.a).toBe(first.values.a);
    expect(next.cursor).toBe('e.2');
  });

  it('바뀐 것이 없으면 values 도 앞의 객체다', () => {
    expect(mergeSnapshot(first, snapshot({}, false, 'e.2')).values).toBe(first.values);
    expect(mergeSnapshot(first, snapshot({...first.values}, true, 'e.3')).values).toBe(
      first.values
    );
  });

  it('같은 값이라도 at 이 바뀌면 새 객체다', () => {
    const next = mergeSnapshot(
      first,
      snapshot({a: {value: 1, at: '2026-12-04T00:00:05.000Z'}}, false)
    );
    expect(next.values.a).not.toBe(first.values.a);
    expect(next.values).not.toBe(first.values);
  });
});

describe('staleKeysAt', () => {
  function value(slot: string, staleAfterSec?: number): TwinBinding {
    return {
      id: slot,
      nodeId: 'n',
      slot,
      kind: 'value',
      key: `n.${slot}`,
      target: {initial: 0, ...(staleAfterSec === undefined ? {} : {staleAfterSec})},
      rules: {},
    };
  }
  const NOW = Date.parse('2026-12-04T00:01:00.000Z');
  const at = (secondsAgo: number) => new Date(NOW - secondsAgo * 1000).toISOString();

  it('기준이 없는 채널은 끊기지 않는다', () => {
    expect(staleKeysAt([value('a')], {'n.a': {value: 1, at: at(9999)}}, NOW)).toEqual(
      new Set()
    );
  });

  it('기준을 넘으면 끊기고, 기준 안이면 아니다', () => {
    const bindings = [value('a', 5), value('b', 5)];
    const channels = {
      'n.a': {value: 1, at: at(6)},
      'n.b': {value: 1, at: at(5)},
    };
    expect(staleKeysAt(bindings, channels, NOW)).toEqual(new Set(['n::a']));
  });

  it('기준이 있는데 한 번도 받지 못했으면(at null · 채널 없음) 끊긴다', () => {
    expect(
      staleKeysAt([value('a', 5), value('b', 5)], {'n.a': {value: 0, at: null}}, NOW)
    ).toEqual(new Set(['n::a', 'n::b']));
  });

  it('서버 시각으로 잰다', () => {
    const channels = {'n.a': {value: 1, at: at(0)}};
    expect(staleKeysAt([value('a', 5)], channels, NOW + 4000).size).toBe(0);
    expect(staleKeysAt([value('a', 5)], channels, NOW + 6000).size).toBe(1);
  });

  it('화면 이미지는 보지 않는다', () => {
    const media = {
      id: 'm',
      nodeId: 'n',
      slot: 'screen',
      kind: 'screen_image',
      target: {imageId: null},
      rules: {},
    } as unknown as TwinBinding;
    expect(staleKeysAt([media], {}, NOW).size).toBe(0);
  });
});
