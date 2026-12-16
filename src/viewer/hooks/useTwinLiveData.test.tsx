import {useSyncExternalStore} from 'react';

import {act, renderHook, waitFor} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {
  useTwinLiveData,
  useTwinLiveDataWith,
  type TwinLiveWriterLink,
} from '@/viewer/hooks/useTwinLiveData';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import type {TwinValuesData, TwinValuesQuery} from '@/host/host';
import type {TwinBinding} from '@/types/twin';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const SCENE = 's1';

const BINDINGS: TwinBinding[] = [
  {
    id: 'b1',
    nodeId: 'belt',
    slot: 'speed',
    kind: 'value',
    key: 'belt.speed',
    target: {initial: 1},
    rules: {},
  },
  {
    id: 'b2',
    nodeId: 'lamp',
    slot: 'state',
    kind: 'value',
    key: 'lamp.state',
    target: {initial: false, staleAfterSec: 5},
    rules: {},
  },
  {
    id: 'b3',
    nodeId: 'screen',
    slot: 'image',
    kind: 'screen_image',
    target: {imageId: null},
    rules: {},
  } as unknown as TwinBinding,
];

function snapshot(values: TwinValuesData['values']): TwinValuesData {
  return {values, offsetMs: 0};
}

/**
 * host 의 값 읽기 대역. `respond` 는 값 또는 실패(`'fail'`)를 낸다. 읽기(`refetch`)마다
 * 한 번 부르고, 실패하면 앞의 값을 지닌 채 `isError` 가 된다(React Query 와 같다).
 */
function server(respond: () => TwinValuesData | 'fail') {
  let state: {data?: TwinValuesData; isError: boolean} = {isError: false};
  let reads = 0;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const refetch = () => {
    reads += 1;
    const body = respond();
    state = body === 'fail' ? {...state, isError: true} : {data: body, isError: false};
    listeners.forEach(listener => listener());
  };
  let started = false;
  const useValues = (
    _sceneId: string,
    {enabled}: {enabled: boolean}
  ): TwinValuesQuery => {
    const current = useSyncExternalStore(subscribe, () => state);
    if (enabled && !started) {
      started = true;
      // 첫 읽기는 그린 다음에 끝난다(응답 전의 connecting 을 본다).
      setTimeout(refetch, 0);
    }
    return enabled
      ? {data: current.data, isLoading: !current.data, isError: current.isError}
      : {data: undefined, isLoading: false, isError: false};
  };
  return {useValues, refetch, reads: () => reads};
}

function render(
  values: ReturnType<typeof server>,
  bindings: readonly TwinBinding[] = BINDINGS
) {
  const host = createFakeHost({}, {useValues: values.useValues});
  return renderHook(() => useTwinLiveData(SCENE, bindings), {
    wrapper: ({children}) => (
      <TwinHostProvider host={host}>{children}</TwinHostProvider>
    ),
  });
}

describe('useTwinLiveData', () => {
  it('응답 전에는 처음 값과 connecting, 응답 뒤에는 서버 값과 ready 다', async () => {
    const now = new Date();
    const values = server(() =>
      snapshot({
        'belt.speed': {value: 2.5, at: now.toISOString()},
        'lamp.state': {value: true, at: now.toISOString()},
      })
    );
    const {result} = render(values);

    expect(result.current.status).toBe('connecting');
    expect(result.current.values).toEqual({'belt::speed': 1, 'lamp::state': false});

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.values).toEqual({'belt::speed': 2.5, 'lamp::state': true});
    expect(result.current.channels['belt.speed'].value).toBe(2.5);
    expect(result.current.updatedAt).toBeGreaterThan(now.getTime() - 1000);
    expect(result.current.issues).toEqual([]);
  });

  it('서버에 없는 채널은 처음 값이다', async () => {
    const values = server(() =>
      snapshot({'lamp.state': {value: true, at: new Date().toISOString()}})
    );
    const {result} = render(values);

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.values['belt::speed']).toBe(1);
  });

  it('다시 읽어도 값이 그대로면 values 가 같은 객체다', async () => {
    const at = new Date().toISOString();
    const values = server(() =>
      snapshot({'belt.speed': {value: 2, at}, 'lamp.state': {value: true, at}})
    );
    const {result} = render(values);

    await waitFor(() => expect(result.current.status).toBe('ready'));
    const before = result.current.values;
    act(() => values.refetch());

    expect(result.current.values).toBe(before);
  });

  it('다시 읽기가 실패하면 degraded 와 valuesFailed 다', async () => {
    const at = new Date().toISOString();
    let fail = false;
    const values = server(() =>
      fail
        ? 'fail'
        : snapshot({'belt.speed': {value: 2, at}, 'lamp.state': {value: true, at}})
    );
    const {result} = render(values);
    await waitFor(() => expect(result.current.status).toBe('ready'));

    fail = true;
    act(() => values.refetch());

    await waitFor(() => expect(result.current.status).toBe('degraded'));
    expect(result.current.issues).toEqual(['valuesFailed']);
    expect(result.current.values['belt::speed']).toBe(2);
  });

  it('한 번도 읽지 못하면 error 다', async () => {
    const values = server(() => 'fail');
    const {result} = render(values);

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.issues).toEqual(['valuesFailed']);
  });

  it('끊김 기준을 넘은 채널은 staleKeys 와 stale 이 되고, 다시 받으면 돌아온다', async () => {
    const old = new Date(Date.now() - 60_000).toISOString();
    let lamp = {value: true, at: old};
    const values = server(() =>
      snapshot({'belt.speed': {value: 2, at: old}, 'lamp.state': lamp})
    );
    const {result} = render(values);

    await waitFor(() =>
      expect(result.current.staleKeys).toEqual(new Set(['lamp::state']))
    );
    expect(result.current.status).toBe('degraded');
    expect(result.current.issues).toEqual(['stale']);

    lamp = {value: true, at: new Date().toISOString()};
    act(() => values.refetch());
    await waitFor(() => expect(result.current.staleKeys.size).toBe(0));
    expect(result.current.status).toBe('ready');
  });

  it('값 채널이 없으면 idle 이고 요청하지 않는다', async () => {
    const values = server(() => snapshot({}));
    const {result} = render(values, [BINDINGS[2]]);

    await new Promise(resolve => setTimeout(resolve, 20));
    expect(result.current.status).toBe('idle');
    expect(result.current.values).toEqual({});
    expect(result.current.updatedAt).toBeNull();
    expect(values.reads()).toBe(0);
  });
});

describe('useTwinLiveDataWith', () => {
  function renderWith(values: ReturnType<typeof server>, initial: TwinLiveWriterLink) {
    const host = createFakeHost({}, {useValues: values.useValues});
    return renderHook(
      (writer: TwinLiveWriterLink) => useTwinLiveDataWith(SCENE, BINDINGS, writer),
      {
        initialProps: initial,
        wrapper: ({children}) => (
          <TwinHostProvider host={host}>{children}</TwinHostProvider>
        ),
      }
    );
  }

  it('덮개가 비면 채널은 host 의 객체 그대로다', async () => {
    const data = snapshot({'belt.speed': {value: 2, at: new Date().toISOString()}});
    const values = server(() => data);
    const {result} = renderWith(values, {overlay: {}, observe: vi.fn()});

    await waitFor(() => expect(result.current.values['belt::speed']).toBe(2));
    expect(result.current.channels).toBe(data.values);
  });

  it('덮개의 값이 값 · 채널 · 갱신 시각에 얹히고, 되돌린 채널은 처음 값이다', async () => {
    const old = new Date(Date.now() - 60_000).toISOString();
    const at = new Date().toISOString();
    const values = server(() =>
      snapshot({
        'belt.speed': {value: 2, at: old},
        'lamp.state': {value: true, at: old},
      })
    );
    const observe = vi.fn();
    const {result, rerender} = renderWith(values, {overlay: {}, observe});
    await waitFor(() => expect(result.current.values['belt::speed']).toBe(2));

    rerender({overlay: {'belt.speed': {value: 7, at}, 'lamp.state': null}, observe});

    expect(result.current.values).toEqual({'belt::speed': 7, 'lamp::state': false});
    expect(result.current.channels).toEqual({'belt.speed': {value: 7, at}});
    expect(result.current.updatedAt).toBe(Date.parse(at));

    rerender({overlay: {}, observe});
    expect(result.current.values).toEqual({'belt::speed': 2, 'lamp::state': true});
  });

  it('끊김 판정이 덮개의 받은 시각을 본다', async () => {
    const old = new Date(Date.now() - 60_000).toISOString();
    const values = server(() => snapshot({'lamp.state': {value: true, at: old}}));
    const observe = vi.fn();
    const {result, rerender} = renderWith(values, {overlay: {}, observe});
    await waitFor(() => expect(result.current.staleKeys.has('lamp::state')).toBe(true));

    rerender({
      overlay: {'lamp.state': {value: false, at: new Date().toISOString()}},
      observe,
    });

    await waitFor(() => expect(result.current.staleKeys.size).toBe(0));
    expect(result.current.status).toBe('ready');
  });

  it('host 가 값을 줄 때마다 그 값을 알린다', async () => {
    let speed = 2;
    const values = server(() =>
      snapshot({'belt.speed': {value: speed, at: new Date().toISOString()}})
    );
    const observe = vi.fn();
    const {result} = renderWith(values, {overlay: {}, observe});
    await waitFor(() => expect(result.current.values['belt::speed']).toBe(2));
    expect(observe).toHaveBeenLastCalledWith(
      expect.objectContaining({
        values: {'belt.speed': expect.objectContaining({value: 2})},
      })
    );
    const calls = observe.mock.calls.length;

    speed = 3;
    act(() => values.refetch());

    await waitFor(() => expect(result.current.values['belt::speed']).toBe(3));
    expect(observe.mock.calls.length).toBe(calls + 1);
    expect(observe).toHaveBeenLastCalledWith(
      expect.objectContaining({
        values: {'belt.speed': expect.objectContaining({value: 3})},
      })
    );
  });
});
