import type {ReactNode} from 'react';

import {act, renderHook, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost, type FakeTwinHost} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import type {TwinNode} from '@/lib/twin/document';
import {useTwinValueControls} from '@/viewer/hooks/useTwinValueControls';
import {TWIN_VALUE_WRITE_WINDOW_MS} from '@/viewer/hooks/useTwinValueWriter';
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

/** host 의 값 쓰기 대역. 받은 것을 적기만 하고 값은 바꾸지 않는다. */
function spyWriteValues() {
  return vi.fn<TwinHost['writeValues']>(async () => ({rejected: []}));
}

const written = (value: number | boolean): TwinValueReading => ({
  value,
  at: '2026-01-01T00:00:00.000Z',
});

describe('useTwinValueControls', () => {
  it('값 바인딩마다 한 줄을 내고, 바꾼 값이 곧바로 보이며 그 채널 키로 host 에 닿는다', async () => {
    const host: FakeTwinHost = createFakeHost({});
    const {result} = renderControls(host);

    expect(result.current.panel.entries.map(entry => entry.channel)).toEqual([
      'n1.temp',
      'n1.door',
    ]);
    act(() => result.current.panel.onChange('n1.door', true));

    // 답을 기다리는 동안에도 값 · 채널이 쓴 값을 본다.
    expect(result.current.live.values['n1::door']).toBe(true);
    expect(result.current.panel.channels['n1.door'].value).toBe(true);
    expect(result.current.panel.pending).toBe(true);

    await waitFor(() => expect(host.state.values['n1.door']?.value).toBe(true));
    await waitFor(() => expect(result.current.panel.pending).toBe(false));
    // host 의 값으로 넘어간 뒤에도 같은 값이다(받은 시각은 host 의 것이다).
    expect(result.current.live.values['n1::door']).toBe(true);
    expect(result.current.panel.channels['n1.door']).toBe(host.state.values['n1.door']);
  });

  it('되돌리기는 받은 값이 있는 채널만 처음 값(null)으로 쓴다', async () => {
    const writeValues = spyWriteValues();
    const {result} = renderControls(
      createFakeHost({values: {'n1.door': written(true)}}, {writeValues})
    );

    act(() => result.current.panel.onReset());

    expect(result.current.live.values['n1::door']).toBe(false);
    await waitFor(() =>
      expect(writeValues).toHaveBeenCalledWith('scene-1', {'n1.door': null})
    );
  });

  it('받은 값이 없으면 되돌리기가 쓰지 않는다', async () => {
    const writeValues = spyWriteValues();
    const {result} = renderControls(createFakeHost({}, {writeValues}));

    act(() => result.current.panel.onReset());

    expect(result.current.panel.pending).toBe(false);
    await new Promise(resolve => setTimeout(resolve, TWIN_VALUE_WRITE_WINDOW_MS + 50));
    expect(writeValues).not.toHaveBeenCalled();
  });

  it('쓰기가 실패하면 값을 되돌리고 host 의 문구로 알린다', async () => {
    const {result} = renderControls(
      createFakeHost(
        {},
        {
          writeValues: async () => {
            throw new Error('forbidden');
          },
        }
      )
    );

    act(() => result.current.panel.onChange('n1.door', true));
    expect(result.current.live.values['n1::door']).toBe(true);

    await waitFor(() =>
      expect(result.current.panel.error).toBe('값을 쓰지 못했습니다. forbidden')
    );
    expect(result.current.live.values['n1::door']).toBe(false);
    expect(result.current.panel.pending).toBe(false);
  });

  it('거절된 채널은 값을 되돌리고 그 키를 알린다', async () => {
    const {result} = renderControls(
      createFakeHost({}, {writeValues: async () => ({rejected: [{key: 'n1.temp'}]})})
    );

    act(() => result.current.panel.onChange('n1.temp', 55));
    expect(result.current.live.values['n1::temp']).toBe(55);

    await waitFor(() =>
      expect(result.current.panel.error).toBe('반영하지 못한 채널이 있습니다: n1.temp')
    );
    expect(result.current.live.values['n1::temp']).toBe(80);
  });
});
