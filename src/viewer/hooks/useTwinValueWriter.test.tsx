import type {ReactNode} from 'react';

import {act, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import type {
  TwinHost,
  TwinValuesData,
  TwinValuesPatch,
  TwinValuesWriteOutcome,
} from '@/host/host';
import {
  TWIN_VALUE_WRITE_WINDOW_MS,
  useTwinValueWriter,
} from '@/viewer/hooks/useTwinValueWriter';

const SCENE = 'scene-1';
const NOW = new Date('2026-12-16T00:00:00.000Z');
const AT = '2026-12-15T23:59:00.000Z';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

interface Call {
  sceneId: string;
  values: TwinValuesPatch;
  resolve(outcome: TwinValuesWriteOutcome): void;
  reject(error: unknown): void;
}

/** host 의 값 쓰기 대역. 요청마다 답을 시험이 정한다(`calls[n].resolve` · `reject`). */
function setup(sceneId = SCENE) {
  const calls: Call[] = [];
  const writeValues: TwinHost['writeValues'] = (id, values) =>
    new Promise((resolve, reject) => {
      calls.push({sceneId: id, values: {...values}, resolve, reject});
    });
  const host = createFakeHost({}, {writeValues});
  const view = renderHook(
    (props: {sceneId: string}) => useTwinValueWriter(props.sceneId),
    {
      initialProps: {sceneId},
      wrapper: ({children}: {children: ReactNode}) => (
        <TwinHostProvider host={host}>{children}</TwinHostProvider>
      ),
    }
  );
  return {calls, ...view};
}

/** 시간을 보낸다(창이 닫히면 요청이 나간다). */
async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

/** 요청에 답하고 그 답이 훅에 닿을 때까지 기다린다. */
async function answer(run: () => void) {
  await act(async () => {
    run();
    await vi.advanceTimersByTimeAsync(0);
  });
}

function received(values: TwinValuesData['values'] = {}, offsetMs = 0): TwinValuesData {
  return {values, offsetMs};
}

describe('useTwinValueWriter', () => {
  it('창 안의 쓰기를 한 요청으로 보내고, 같은 키는 마지막 값이 남는다', async () => {
    const {calls, result} = setup();

    act(() => result.current.write({'a.speed': 1}));
    act(() => result.current.write({'a.speed': 2, 'a.door': true}));
    await wait(TWIN_VALUE_WRITE_WINDOW_MS - 1);
    expect(calls).toHaveLength(0);

    await wait(1);
    expect(calls).toHaveLength(1);
    expect(calls[0].sceneId).toBe(SCENE);
    expect(calls[0].values).toEqual({'a.speed': 2, 'a.door': true});
  });

  it('창은 첫 쓰기에서 열린다(뒤 쓰기가 창을 늘리지 않는다)', async () => {
    const {calls, result} = setup();

    act(() => result.current.write({'a.speed': 1}));
    await wait(100);
    act(() => result.current.write({'a.speed': 2}));
    await wait(50);

    expect(calls).toHaveLength(1);
    expect(calls[0].values).toEqual({'a.speed': 2});
  });

  it('빈 쓰기는 창을 열지 않는다', async () => {
    const {calls, result} = setup();

    act(() => result.current.write({}));
    expect(result.current.pending).toBe(false);
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);

    expect(calls).toHaveLength(0);
  });

  it('쓴 값이 덮개에 곧바로 서고, 받은 시각은 서버 시각이다', () => {
    const {result} = setup();
    act(() => result.current.observe(received({}, 60_000)));

    act(() => result.current.write({'a.speed': 2, 'a.door': null}));

    expect(result.current.overlay).toEqual({
      'a.speed': {value: 2, at: new Date(NOW.getTime() + 60_000).toISOString()},
      'a.door': null,
    });
  });

  it('보낼 것이 남았거나 보내는 중이면 pending 이다', async () => {
    const {calls, result} = setup();
    expect(result.current.pending).toBe(false);

    act(() => result.current.write({'a.speed': 1}));
    expect(result.current.pending).toBe(true);
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);
    expect(result.current.pending).toBe(true);

    await answer(() => calls[0].resolve({rejected: []}));
    expect(result.current.pending).toBe(false);
  });

  it('앞 요청이 끝난 뒤에 다음 요청을 보낸다', async () => {
    const {calls, result} = setup();

    act(() => result.current.write({'a.speed': 1}));
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);
    act(() => result.current.write({'a.speed': 2}));
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);
    expect(calls).toHaveLength(1);

    await answer(() => calls[0].resolve({rejected: []}));
    expect(calls).toHaveLength(2);
    expect(calls[1].values).toEqual({'a.speed': 2});
    expect(result.current.pending).toBe(true);

    await answer(() => calls[1].resolve({rejected: []}));
    expect(result.current.pending).toBe(false);
  });

  it('실패하면 그 묶음의 덮개를 걷고 까닭을 남긴다. 다음 성공이 까닭을 걷는다', async () => {
    const {calls, result} = setup();
    const failure = new Error('forbidden');

    act(() => result.current.write({'a.speed': 2, 'a.door': true}));
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);
    await answer(() => calls[0].reject(failure));

    expect(result.current.overlay).toEqual({});
    expect(result.current.error).toBe(failure);
    expect(result.current.rejected).toEqual([]);

    act(() => result.current.write({'a.speed': 3}));
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);
    await answer(() => calls[1].resolve({rejected: []}));
    expect(result.current.error).toBeNull();
  });

  it('거절된 키만 걷고 거절된 키를 남긴다', async () => {
    const {calls, result} = setup();

    act(() => result.current.write({'a.speed': 2, 'a.door': true}));
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);
    await answer(() => calls[0].resolve({rejected: [{key: 'a.door'}]}));

    expect(Object.keys(result.current.overlay)).toEqual(['a.speed']);
    expect(result.current.rejected).toEqual([{key: 'a.door'}]);
    expect(result.current.error).toBeNull();
  });

  it('반영된 뒤 host 가 값을 다시 줄 때까지 덮개가 남는다', async () => {
    const {calls, result} = setup();
    const before = received({'a.speed': {value: 1, at: AT}});
    act(() => result.current.observe(before));

    act(() => result.current.write({'a.speed': 2}));
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);
    await answer(() => calls[0].resolve({rejected: []}));
    expect(result.current.overlay['a.speed']?.value).toBe(2);

    // 같은 객체를 다시 알리는 것은 다시 준 것이 아니다.
    act(() => result.current.observe(before));
    expect(result.current.overlay['a.speed']?.value).toBe(2);

    act(() => result.current.observe(received({'a.speed': {value: 2, at: AT}})));
    expect(result.current.overlay).toEqual({});
  });

  it('반영된 때 host 의 값이 이미 쓴 값이면 곧바로 걷는다', async () => {
    const {calls, result} = setup();

    act(() => result.current.write({'a.speed': 2}));
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);
    act(() => result.current.observe(received({'a.speed': {value: 2, at: AT}})));
    expect(result.current.overlay['a.speed']?.value).toBe(2);

    await answer(() => calls[0].resolve({rejected: []}));
    expect(result.current.overlay).toEqual({});
  });

  it('되돌림은 host 에 받은 값이 없으면 반영된 때 곧바로 걷는다', async () => {
    const {calls, result} = setup();
    act(() => result.current.observe(received({'a.speed': {value: 1, at: null}})));

    act(() => result.current.write({'a.speed': null, 'a.door': null}));
    expect(result.current.overlay).toEqual({'a.speed': null, 'a.door': null});
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);
    await answer(() => calls[0].resolve({rejected: []}));

    expect(result.current.overlay).toEqual({});
  });

  it('보낼 것이 남은 키의 덮개는 앞 묶음의 답이나 host 의 값으로 걷지 않는다', async () => {
    const {calls, result} = setup();

    act(() => result.current.write({'a.speed': 1}));
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);
    act(() => result.current.write({'a.speed': 3}));
    await answer(() => calls[0].resolve({rejected: []}));
    act(() => result.current.observe(received({'a.speed': {value: 1, at: AT}})));

    expect(result.current.overlay['a.speed']?.value).toBe(3);

    // 앞 묶음이 실패해도 뒤에 쓴 값은 그대로다.
    act(() => result.current.write({'a.door': true}));
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);
    act(() => result.current.write({'a.door': false}));
    await answer(() => calls[1].reject(new Error('offline')));
    expect(result.current.overlay['a.door']?.value).toBe(false);
  });

  it('화면을 떠나면 창이 닫히기를 기다리지 않고 남은 쓰기를 보낸다', async () => {
    const {calls, result, unmount} = setup();

    act(() => result.current.write({'a.speed': 2}));
    expect(calls).toHaveLength(0);
    unmount();
    await wait(0);

    expect(calls).toHaveLength(1);
    expect(calls[0].values).toEqual({'a.speed': 2});
  });

  it('씬이 바뀌면 앞 씬의 쓰기를 따로 보낸다', async () => {
    const {calls, result, rerender} = setup();

    act(() => result.current.write({'a.speed': 2}));
    rerender({sceneId: 'scene-2'});
    act(() => result.current.write({'b.speed': 5}));
    await wait(0);
    expect(calls).toHaveLength(1);
    await answer(() => calls[0].resolve({rejected: []}));
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);

    expect(calls.map(call => [call.sceneId, call.values])).toEqual([
      [SCENE, {'a.speed': 2}],
      ['scene-2', {'b.speed': 5}],
    ]);
  });

  it('dismiss 가 실패 · 거절 표시를 걷는다', async () => {
    const {calls, result} = setup();

    act(() => result.current.write({'a.speed': 2}));
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);
    await answer(() => calls[0].resolve({rejected: [{key: 'a.speed'}]}));
    expect(result.current.rejected).toHaveLength(1);

    act(() => result.current.dismiss());
    expect(result.current.rejected).toEqual([]);

    act(() => result.current.write({'a.speed': 2}));
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);
    await answer(() => calls[1].reject(new Error('forbidden')));
    expect(result.current.error).not.toBeNull();

    act(() => result.current.dismiss());
    expect(result.current.error).toBeNull();
  });

  it('덮개가 비면 늘 같은 객체다', async () => {
    const {calls, result} = setup();
    const empty = result.current.overlay;

    act(() => result.current.write({'a.speed': 2}));
    expect(result.current.overlay).not.toBe(empty);
    await wait(TWIN_VALUE_WRITE_WINDOW_MS);
    await answer(() => calls[0].reject(new Error('forbidden')));

    expect(result.current.overlay).toBe(empty);
  });
});
