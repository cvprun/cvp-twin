import {describe, expect, it} from 'vitest';

import {
  bindingSummaryOf,
  bindingsReadyToSave,
  liveBindings,
} from '@/lib/twin/editor-bindings';
import type {TwinBindingInput} from '@/types/twin';

function value(
  nodeId: string,
  slot: string,
  overrides: Partial<{key: string; target: unknown}> = {}
): TwinBindingInput {
  return {
    nodeId,
    slot,
    kind: 'value',
    key: `${nodeId}.${slot}`,
    target: {initial: 3},
    rules: {},
    ...overrides,
  } as TwinBindingInput;
}

const screen: TwinBindingInput = {
  nodeId: 'panel-1',
  slot: 'screen',
  kind: 'screen_image',
  target: {imageId: 'b2222222-2222-2222-2222-222222222222'},
  rules: {},
};

/** 대상 칸이 서버 스키마를 통과하지 않는다(끊김 판정 시간 0). */
const incompleteTarget = {initial: 3, staleAfterSec: 0};

describe('bindingSummaryOf', () => {
  it('노드별 바인딩 수를 세고 완성된 것은 미완성이 아니다', () => {
    const summary = bindingSummaryOf([
      value('oven-1', 'temp'),
      value('oven-1', 'pressure'),
      screen,
    ]);
    expect(Object.fromEntries(summary)).toEqual({
      'oven-1': {count: 2, incomplete: false},
      'panel-1': {count: 1, incomplete: false},
    });
  });

  it('대상 칸이 미완성인 바인딩이 있으면 그 노드가 미완성이다', () => {
    const summary = bindingSummaryOf([
      value('oven-1', 'temp'),
      value('fan-1', 'temp', {target: incompleteTarget}),
      {...screen, target: {}} as TwinBindingInput,
    ]);
    expect(summary.get('oven-1')).toEqual({count: 1, incomplete: false});
    expect(summary.get('fan-1')).toEqual({count: 1, incomplete: true});
    expect(summary.get('panel-1')).toEqual({count: 1, incomplete: true});
  });

  it('틀린 별칭 키는 미완성이다', () => {
    const summary = bindingSummaryOf([value('oven-1', 'temp', {key: 'Oven Temp!'})]);
    expect(summary.get('oven-1')?.incomplete).toBe(true);
  });

  it('겹친 별칭 키는 두 노드 모두 미완성이다', () => {
    const summary = bindingSummaryOf([
      value('oven-1', 'temp', {key: 'line.temp'}),
      value('fan-1', 'temp', {key: 'line.temp'}),
      value('tank-1', 'level'),
    ]);
    expect(summary.get('oven-1')?.incomplete).toBe(true);
    expect(summary.get('fan-1')?.incomplete).toBe(true);
    expect(summary.get('tank-1')?.incomplete).toBe(false);
  });

  it('바인딩이 없으면 빈 맵이다', () => {
    expect(bindingSummaryOf([]).size).toBe(0);
  });
});

describe('liveBindings', () => {
  it('씬에 놓인 노드의 바인딩만 순서대로 남긴다', () => {
    const kept = value('oven-1', 'temp');
    const removed = value('ghost', 'temp');
    expect(
      liveBindings([{id: 'oven-1'}, {id: 'panel-1'}], [removed, kept, screen])
    ).toEqual([kept, screen]);
  });

  it('남은 바인딩은 같은 객체다', () => {
    const kept = value('oven-1', 'temp');
    expect(liveBindings([{id: 'oven-1'}], [kept])[0]).toBe(kept);
  });
});

describe('bindingsReadyToSave', () => {
  const nodes = [{id: 'oven-1'}, {id: 'fan-1'}, {id: 'panel-1'}];

  it('모든 바인딩이 완성이면 참이다', () => {
    expect(bindingsReadyToSave(nodes, [value('oven-1', 'temp'), screen])).toBe(true);
    expect(bindingsReadyToSave(nodes, [])).toBe(true);
  });

  it('미완성 대상 · 틀린 키 · 겹친 키가 있으면 거짓이다', () => {
    expect(
      bindingsReadyToSave(nodes, [value('oven-1', 'temp', {target: incompleteTarget})])
    ).toBe(false);
    expect(
      bindingsReadyToSave(nodes, [value('oven-1', 'temp', {key: 'Bad Key'})])
    ).toBe(false);
    expect(
      bindingsReadyToSave(nodes, [
        value('oven-1', 'temp', {key: 'line.temp'}),
        value('fan-1', 'temp', {key: 'line.temp'}),
      ])
    ).toBe(false);
  });

  it('지운 노드의 바인딩은 보내지 않으므로 보지 않는다', () => {
    expect(
      bindingsReadyToSave(nodes, [
        value('oven-1', 'temp'),
        value('ghost', 'temp', {target: incompleteTarget}),
      ])
    ).toBe(true);
    // 지운 노드와 키가 겹쳐도 보내는 쪽에는 하나뿐이다.
    expect(
      bindingsReadyToSave(nodes, [
        value('oven-1', 'temp', {key: 'line.temp'}),
        value('ghost', 'temp', {key: 'line.temp'}),
      ])
    ).toBe(true);
  });
});
