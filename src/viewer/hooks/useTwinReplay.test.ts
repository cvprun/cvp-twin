import {createElement, type ReactNode} from 'react';

import {act, renderHook as render, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {useTwinReplay} from '@/viewer/hooks/useTwinReplay';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import {buildTimeline} from '@/lib/twin/recording';
import {loadTimeline} from '@/lib/twin/recording-client';
import type {TwinRecording} from '@/types/twin';

vi.mock('@/lib/twin/recording-client', () => ({loadTimeline: vi.fn()}));

const TIMELINE = buildTimeline([
  [
    {t: 0, v: {'belt::speed': 1, 'lamp::state': true}},
    {t: 1000, v: {'belt::speed': 2}},
  ],
  [{t: 2000, v: {'lamp::state': false}}],
]);

const host = createFakeHost();

/** host 안에서 부른다. 조각 읽기는 host 의 `recordings.getSegment` 다. */
const renderHook: typeof render = (hook, options) =>
  render(hook, {
    ...options,
    wrapper: ({children}: {children: ReactNode}) =>
      createElement(TwinHostProvider, {host, children}),
  });

function recording(id: string, segmentCount = 2): TwinRecording {
  return {id, name: id, segment_count: segmentCount} as TwinRecording;
}

beforeEach(() => {
  vi.mocked(loadTimeline).mockResolvedValue(TIMELINE);
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('useTwinReplay', () => {
  it('기록이 없으면 idle 이다', () => {
    const {result} = renderHook(() => useTwinReplay(null));

    expect(result.current.status).toBe('idle');
    expect(loadTimeline).not.toHaveBeenCalled();
  });

  it('조각을 host 의 getSegment 로 읽고, 읽는 동안은 불러오는 중이다', async () => {
    const {result} = renderHook(() => useTwinReplay(recording('r1')));
    expect(result.current.status).toBe('connecting');

    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(loadTimeline).toHaveBeenCalledWith(host.recordings!.getSegment, 'r1', 2);
    expect(result.current.mode).toBe('recorded');
    expect(result.current.values).toEqual({'belt::speed': 1, 'lamp::state': true});
  });

  // 델타를 처음부터 접는다 — 뒤로 건너뛰어도 그 시각의 값이다.
  it('스크럽한 시각의 값을 접는다', async () => {
    const {result} = renderHook(() => useTwinReplay(recording('r1')));
    await waitFor(() => expect(result.current.status).toBe('ready'));

    act(() => result.current.seek(2500));
    expect(result.current.values).toEqual({'belt::speed': 2, 'lamp::state': false});

    act(() => result.current.seek(500));
    expect(result.current.values).toEqual({'belt::speed': 1, 'lamp::state': true});
  });

  it('읽지 못하면 그 이유를 싣는다', async () => {
    vi.mocked(loadTimeline).mockRejectedValue(new Error('segment_read_failed'));
    const {result} = renderHook(() => useTwinReplay(recording('r1')));

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.issues).toEqual(['loadFailed']);
  });

  // 앞 기록의 값이 한 프레임이라도 남으면 "그때 이랬다" 는 거짓말이 된다.
  it('기록을 바꾸면 곧바로 값을 비운다', async () => {
    const {result, rerender} = renderHook(({value}) => useTwinReplay(value), {
      initialProps: {value: recording('r1')},
    });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    vi.mocked(loadTimeline).mockReturnValue(new Promise(() => {}));

    rerender({value: recording('r2', 1)});

    expect(result.current.values).toEqual({});
    expect(result.current.status).toBe('connecting');
  });

  it('반복이 꺼져 있으면 끝에서 멈추고, 끝에서 재생을 누르면 처음부터다', async () => {
    const {result} = renderHook(() => useTwinReplay(recording('r1')));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    });

    act(() => result.current.seek(1900));
    act(() => result.current.setPlaying(true));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(result.current.positionMs).toBe(2000);
    expect(result.current.playing).toBe(false);

    act(() => result.current.setPlaying(true));
    expect(result.current.positionMs).toBe(0);
  });
});
