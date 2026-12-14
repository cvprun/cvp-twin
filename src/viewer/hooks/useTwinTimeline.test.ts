import {renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import type {TwinDataSnapshot} from '@/lib/twin/provider';
import type {TwinPlaybackBar} from '@/viewer/hooks/playback-bar';
import type {TwinLiveData} from '@/viewer/hooks/useTwinLiveData';
import {useTwinTimeline, type TwinTimelineInput} from '@/viewer/hooks/useTwinTimeline';

const STALE: ReadonlySet<string> = new Set(['n1::temp']);

const LIVE: TwinLiveData = {
  mode: 'live',
  status: 'degraded',
  values: {'n1::temp': 1},
  updatedAt: 1000,
  issues: ['stale'],
  channels: {},
  staleKeys: STALE,
  offsetMs: 0,
};

function snapshot(mode: TwinDataSnapshot['mode'], value: number): TwinDataSnapshot {
  return {
    mode,
    status: 'ready',
    values: {'n1::temp': value},
    updatedAt: 2000,
    issues: [],
  };
}

function bar(name: string): TwinPlaybackBar {
  return {
    recordings: [{id: name, name}],
    recordingId: name,
    durationMs: 0,
    positionMs: 0,
    playing: false,
    speed: 1,
    loop: false,
    onPick: vi.fn(),
    onSeek: vi.fn(),
    onPlayingChange: vi.fn(),
    onSpeedChange: vi.fn(),
    onLoopChange: vi.fn(),
    deleteLabel: name,
    deleteDisabled: false,
  };
}

function input(
  recordingId: string | null,
  scenarioId: string | null
): TwinTimelineInput {
  return {
    live: LIVE,
    recordings: {
      selectedId: recordingId,
      replay: snapshot('recorded', 2),
      bar: recordingId ? bar('replay') : null,
    },
    scenarios: {
      selectedId: scenarioId,
      simulation: snapshot('simulated', 3),
      bar: scenarioId ? bar('simulation') : null,
    },
  };
}

describe('useTwinTimeline', () => {
  it('고른 것이 없으면 라이브이고, 끊긴 채널 · 갱신 시각은 라이브에만 있다', () => {
    const {result} = renderHook(() => useTwinTimeline(input(null, null)));

    expect(result.current).toMatchObject({
      source: 'live',
      snapshot: LIVE,
      staleKeys: STALE,
      updatedAt: 1000,
      hud: {mode: 'live', status: 'degraded'},
      bar: null,
    });
  });

  it('기록을 고르면 되감기이고 끊김 · 갱신 시각이 없다', () => {
    const {result} = renderHook(() => useTwinTimeline(input('r1', null)));

    expect(result.current).toMatchObject({
      source: 'replay',
      snapshot: {mode: 'recorded', values: {'n1::temp': 2}},
      staleKeys: undefined,
      updatedAt: null,
      hud: {mode: 'recorded', status: 'ready'},
      bar: {deleteLabel: 'replay'},
    });
  });

  it('각본을 고르면 기록보다 앞서 What-if 다', () => {
    const {result} = renderHook(() => useTwinTimeline(input('r1', 's1')));

    expect(result.current).toMatchObject({
      source: 'simulation',
      snapshot: {mode: 'simulated', values: {'n1::temp': 3}},
      staleKeys: undefined,
      bar: {deleteLabel: 'simulation'},
    });
  });

  it('모드 · 상태가 그대로면 손목 패널의 머리줄도 같은 객체다', () => {
    const {result, rerender} = renderHook(() => useTwinTimeline(input(null, null)));
    const {hud} = result.current;

    rerender();

    expect(result.current.hud).toBe(hud);
  });
});
