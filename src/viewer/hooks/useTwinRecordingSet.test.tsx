import type {ReactNode} from 'react';

import {act, renderHook, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost, type FakeTwinHost} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import {
  useTwinRecordingSet,
  type TwinRecordingSetOptions,
} from '@/viewer/hooks/useTwinRecordingSet';
import type {TwinRecording} from '@/types/twin';

const RECORDING = {
  id: 'r1',
  scene_id: 'scene-1',
  name: '11/17 09:00',
  started_at: '2026-11-17T00:00:00Z',
  ended_at: '2026-11-17T00:10:00Z',
  segment_count: 0,
  sample_count: 0,
} as TwinRecording;

const VALUES = {'n1::temp': 50};

function renderSet(
  host: TwinHost,
  options: TwinRecordingSetOptions = {values: VALUES, canAuthor: true}
) {
  return renderHook(() => useTwinRecordingSet('scene-1', options), {
    wrapper: ({children}: {children: ReactNode}) => (
      <TwinHostProvider host={host}>{children}</TwinHostProvider>
    ),
  });
}

/** 기록 만들기만 실패하는 host. */
function failingHost() {
  const base = createFakeHost();
  return createFakeHost(
    {},
    {
      recordings: {
        ...base.recordings!,
        useCreateRecording: () => ({
          mutate: vi.fn(),
          mutateAsync: () => Promise.reject(new Error('recording limit reached')),
          isPending: false,
        }),
      },
    }
  );
}

describe('useTwinRecordingSet', () => {
  it('기록을 시작하지 못하면 host 의 문구로 알리고, 그 알림은 걷을 수 있다', async () => {
    const {result} = renderSet(failingHost());

    await act(() => result.current.toggle());

    expect(result.current.recorder.recording).toBeNull();
    expect(result.current.notice.message).toBe('recording limit reached');
    act(() => result.current.notice.onDismiss?.());
    expect(result.current.notice).toEqual({message: null, onDismiss: undefined});
  });

  it('기록을 만들어 적기 시작하고, 다시 누르면 멈추고 닫는다', async () => {
    const host: FakeTwinHost = createFakeHost();
    const {result} = renderSet(host);

    await act(() => result.current.toggle());
    expect(host.state.recordings).toHaveLength(1);
    expect(result.current.recorder.recording?.id).toBe(host.state.recordings[0].id);

    await act(() => result.current.toggle());
    expect(result.current.recorder.recording).toBeNull();
    expect(host.state.recordings[0].ended_at).not.toBeNull();
  });

  it('이 탭이 적는 중인 기록은 지우지 못하고 기록 중이라고 표시한다', async () => {
    const host = createFakeHost();
    const {result} = renderSet(host);
    await act(() => result.current.toggle());
    const id = host.state.recordings[0].id;

    act(() => result.current.select(id));
    await waitFor(() => expect(result.current.replay.timeline).not.toBeNull());

    expect(result.current.bar).toMatchObject({
      recordingId: id,
      recordings: [{id, note: '기록 중'}],
      deleteDisabled: true,
      deleteLabel: '이 기록 삭제',
    });
    await act(() => result.current.toggle());
  });

  it('고른 기록을 확인을 거쳐 지우면 실시간으로 돌아온다', async () => {
    const host = createFakeHost({recordings: [RECORDING]});
    const {result} = renderSet(host);

    act(() => result.current.enter());
    await waitFor(() => expect(result.current.replay.timeline).not.toBeNull());
    expect(result.current.bar).toMatchObject({
      recordingId: 'r1',
      recordings: [{id: 'r1', note: undefined}],
      deleteDisabled: false,
    });
    act(() => result.current.bar?.onDelete?.());
    expect(result.current.deletion.entry).toEqual({id: 'r1', name: '11/17 09:00'});
    await act(() => result.current.deletion.onConfirm());

    expect(host.state.recordings).toHaveLength(0);
    expect(result.current.selectedId).toBeNull();
    expect(result.current.bar).toBeNull();
  });

  it('쓸 수 없으면 지우기가 없고, 묶음이 없으면 꺼져 있다', async () => {
    const readOnly = renderSet(createFakeHost({recordings: [RECORDING]}), {
      values: VALUES,
      canAuthor: false,
    }).result;
    act(() => readOnly.current.enter());
    await waitFor(() => expect(readOnly.current.replay.timeline).not.toBeNull());
    expect(readOnly.current.bar?.onDelete).toBeUndefined();

    const absent = renderSet(
      createFakeHost({recordings: [RECORDING]}, {recordings: undefined})
    ).result.current;
    expect(absent).toMatchObject({enabled: false, recordings: []});
  });
});
