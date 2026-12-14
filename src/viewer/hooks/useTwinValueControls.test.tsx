import type {ReactNode} from 'react';

import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost, type FakeTwinHost} from '@/host/fake-host';
import type {TwinHost, TwinValuesWriter} from '@/host/host';
import type {TwinNode} from '@/lib/twin/document';
import {useTwinValueControls} from '@/viewer/hooks/useTwinValueControls';
import type {TwinBinding, TwinValueReading} from '@/types/twin';

const NODES = [
  {
    id: 'n1',
    name: '오븐',
    source: {kind: 'parametric', builderId: 'machine-cabinet', params: {}},
  },
] as TwinNode[];

const BINDINGS = [
  {
    id: 'b1',
    nodeId: 'n1',
    slot: 'temp',
    kind: 'value',
    key: 'n1.temp',
    target: {initial: 80, input: {kind: 'number', min: 0, max: 100}},
    rules: {},
  },
  {
    id: 'b2',
    nodeId: 'n1',
    slot: 'door',
    kind: 'value',
    key: 'n1.door',
    target: {initial: false, input: {kind: 'toggle'}},
    rules: {},
  },
] as TwinBinding[];

function renderControls(host: TwinHost) {
  return renderHook(
    () => useTwinValueControls('scene-1', {nodes: NODES, bindings: BINDINGS}),
    {
      wrapper: ({children}: {children: ReactNode}) => (
        <TwinHostProvider host={host}>{children}</TwinHostProvider>
      ),
    }
  );
}

function spyWriter(overrides: Partial<TwinValuesWriter> = {}): TwinValuesWriter {
  return {
    write: vi.fn(),
    pending: false,
    error: null,
    rejected: [],
    dismiss: vi.fn(),
    ...overrides,
  };
}

const written = (value: number | boolean): TwinValueReading => ({
  value,
  at: '2026-01-01T00:00:00.000Z',
});

describe('useTwinValueControls', () => {
  it('값 바인딩마다 한 줄을 내고, 바꾼 값을 그 채널 키로 쓴다', () => {
    const host: FakeTwinHost = createFakeHost({});
    const {result} = renderControls(host);

    expect(result.current.panel.entries.map(entry => entry.channel)).toEqual([
      'n1.temp',
      'n1.door',
    ]);
    act(() => result.current.panel.onChange('n1.door', true));

    expect(host.state.values['n1.door'].value).toBe(true);
    expect(result.current.live.values['n1::door']).toBe(true);
    expect(result.current.panel.channels['n1.door'].value).toBe(true);
  });

  it('되돌리기는 받은 값이 있는 채널만 처음 값(null)으로 쓴다', () => {
    const writer = spyWriter();
    const {result} = renderControls(
      createFakeHost(
        {values: {'n1.door': written(true)}},
        {useWriteValues: () => writer}
      )
    );

    act(() => result.current.panel.onReset());

    expect(writer.write).toHaveBeenCalledWith({'n1.door': null});
  });

  it('받은 값이 없으면 되돌리기가 쓰지 않는다', () => {
    const writer = spyWriter();
    const {result} = renderControls(createFakeHost({}, {useWriteValues: () => writer}));

    act(() => result.current.panel.onReset());

    expect(writer.write).not.toHaveBeenCalled();
  });

  it('쓰기 실패 · 거절을 host 의 문구로 알리고 대기 중을 넘긴다', () => {
    const failed = renderControls(
      createFakeHost(
        {},
        {
          useWriteValues: () =>
            spyWriter({error: new Error('forbidden'), pending: true}),
        }
      )
    ).result.current.panel;
    expect(failed).toMatchObject({
      error: '값을 쓰지 못했습니다. forbidden',
      pending: true,
    });

    const rejected = renderControls(
      createFakeHost(
        {},
        {
          useWriteValues: () =>
            spyWriter({rejected: [{key: 'n1.temp', reason: 'type_mismatch'}]}),
        }
      )
    ).result.current.panel;
    expect(rejected.error).toBe('반영하지 못한 채널이 있습니다: n1.temp');
  });
});
