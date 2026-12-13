import {createElement, type ReactNode} from 'react';

import {act, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {useTwinRecorder} from '@/viewer/hooks/useTwinRecorder';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import type {TwinRecordingsFeature} from '@/host/host';
import type {TwinValueMap} from '@/lib/twin/provider';
import type {TwinRecording} from '@/types/twin';

const RECORDING = {id: 'rec-1'} as TwinRecording;

const putSegment = vi.fn<TwinRecordingsFeature['putSegment']>();
const finalizeTwinRecording = vi.fn<TwinRecordingsFeature['finalize']>();

/** 녹화 묶음의 조각 올리기 · 닫기를 대역으로 바꾼 host 안에서 부른다. */
function renderRecorder(values: TwinValueMap) {
  const base = createFakeHost();
  const host = createFakeHost(
    {},
    {recordings: {...base.recordings!, putSegment, finalize: finalizeTwinRecording}}
  );
  return renderHook(() => useTwinRecorder(values), {
    wrapper: ({children}: {children: ReactNode}) =>
      createElement(TwinHostProvider, {host, children}),
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  putSegment.mockResolvedValue(undefined);
  finalizeTwinRecording.mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('useTwinRecorder', () => {
  it('closes the recording once when it stops, after the last segment', async () => {
    const {result} = renderRecorder({speed: 1});

    act(() => result.current.start(RECORDING));
    // 한 번 훑으면 첫 시점이 버퍼에 들어간다(세그먼트는 아직 차지 않았다).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(putSegment).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.stop();
    });

    expect(putSegment).toHaveBeenCalledTimes(1);
    expect(finalizeTwinRecording).toHaveBeenCalledTimes(1);
    expect(putSegment).toHaveBeenCalledWith('rec-1', 0, [{t: 0, v: {speed: 1}}]);
    expect(finalizeTwinRecording).toHaveBeenCalledWith('rec-1');
    // 세그먼트를 다 올린 뒤에 닫는다.
    expect(putSegment.mock.invocationCallOrder[0]).toBeLessThan(
      finalizeTwinRecording.mock.invocationCallOrder[0]
    );
  });

  it('closes a recording that has nothing left to upload', async () => {
    // 남은 시점이 없으면 마지막 flush 는 아무것도 올리지 않는다. 그래도 닫아야
    // 끝난 시각이 비어 있는 기록이 남지 않는다.
    const {result} = renderRecorder({});

    act(() => result.current.start(RECORDING));
    await act(async () => {
      await result.current.stop();
    });

    expect(putSegment).not.toHaveBeenCalled();
    expect(finalizeTwinRecording).toHaveBeenCalledWith('rec-1');
  });

  it('surfaces a failed close', async () => {
    finalizeTwinRecording.mockRejectedValue(new Error('forbidden'));
    const {result} = renderRecorder({});

    act(() => result.current.start(RECORDING));
    await act(async () => {
      await result.current.stop();
    });

    expect(result.current.error).toBeTruthy();
  });

  it('does nothing when it was never started', async () => {
    const {result} = renderRecorder({});

    await act(async () => {
      await result.current.stop();
    });

    expect(finalizeTwinRecording).not.toHaveBeenCalled();
  });
});
