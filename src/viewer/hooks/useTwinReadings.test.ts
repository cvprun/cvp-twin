import {renderHook} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import type {TwinNode} from '@/lib/twin/document';
import {STATUS_EMISSIVE} from '@/lib/twin/readings';
import {useTwinReadings} from '@/viewer/hooks/useTwinReadings';
import type {TwinBinding} from '@/types/twin';

const NODES = [
  {
    id: 'belt-1',
    name: '컨베이어',
    source: {kind: 'parametric', builderId: 'conveyor-belt', params: {}},
  },
] as TwinNode[];

const BINDINGS = [
  {
    id: 'b1',
    nodeId: 'belt-1',
    slot: 'speed',
    kind: 'value',
    key: 'belt-1.speed',
    target: {initial: 0},
    rules: {min: 0, max: 100, alarmAbove: 95},
  },
] as TwinBinding[];

describe('useTwinReadings', () => {
  it('값으로 읽기 · 상태 발광 · 움직임을 계산한다', () => {
    const {result} = renderHook(() =>
      useTwinReadings(NODES, BINDINGS, {values: {'belt-1::speed': 99}})
    );

    expect(result.current.readings).toMatchObject([
      {nodeId: 'belt-1', slot: 'speed', status: 'alarm'},
    ]);
    expect(result.current.statusEmissive).toEqual({'belt-1': STATUS_EMISSIVE.alarm});
    expect(result.current.animation['belt-1']).toMatchObject({
      flow: expect.any(Number),
    });
  });

  it('끊긴 채널은 마지막 값을 그리되 상태를 모름으로 둔다', () => {
    const {result} = renderHook(() =>
      useTwinReadings(NODES, BINDINGS, {
        values: {'belt-1::speed': 99},
        staleKeys: new Set(['belt-1::speed']),
      })
    );

    expect(result.current.readings[0]).toMatchObject({status: 'unknown', stale: true});
    expect(result.current.statusEmissive).toEqual({'belt-1': STATUS_EMISSIVE.unknown});
  });

  it('값이 그대로면 다시 계산하지 않는다', () => {
    const values = {'belt-1::speed': 50};
    const {result, rerender} = renderHook(() =>
      useTwinReadings(NODES, BINDINGS, {values})
    );
    const first = result.current;

    rerender();

    expect(result.current.readings).toBe(first.readings);
    expect(result.current.animation).toBe(first.animation);
  });
});
