import {useMemo} from 'react';

import type {TwinDataSnapshot} from '@/lib/twin/provider';
import type {ImmersiveHud} from '@/lib/twin/xr-panel';
import type {TwinPlaybackBar} from '@/viewer/hooks/playback-bar';
import type {TwinLiveData} from '@/viewer/hooks/useTwinLiveData';

/** 화면이 지금 그리는 값의 출처. */
export type TwinTimelineSource = 'live' | 'replay' | 'simulation';

/** 고른 것이 있으면 라이브를 대신하는 타임라인(되감기 · What-if). `useTwinRecordingSet` · `useTwinScenarioSet` 이다. */
export interface TwinTimelineSet {
  selectedId: string | null;
  bar: TwinPlaybackBar | null;
}

export interface TwinTimelineInput {
  live: TwinLiveData;
  recordings: TwinTimelineSet & {replay: TwinDataSnapshot};
  scenarios: TwinTimelineSet & {simulation: TwinDataSnapshot};
}

export interface TwinTimelineState {
  source: TwinTimelineSource;
  /** 지금 그리는 값 공급원. 뷰어의 나머지는 값이 어디서 왔는지 모른 채 같은 방식으로 그린다. */
  snapshot: TwinDataSnapshot;
  /** 끊긴 채널의 값 키. 끊김은 실시간 값에만 있다(되감기 · What-if 의 값은 끊기지 않는다). */
  staleKeys: ReadonlySet<string> | undefined;
  /** 마지막으로 값을 받은 시각. 실시간일 때만 있다. */
  updatedAt: number | null;
  /** 헤드셋 손목 패널의 머리줄(모드 · 상태). */
  hud: ImmersiveHud;
  /** 되감기 · What-if 의 막대. 실시간이면 없다. */
  bar: TwinPlaybackBar | null;
}

/**
 * 한 번에 한 모드다 — 라이브 값과 가상 값이 섞이면 화면이 무엇을 말하는지 아무도 확신할 수 없게 된다. 각본을
 * 고르면 시뮬레이션, 기록을 고르면 되감기, 아니면 라이브다.
 */
export function useTwinTimeline({
  live,
  recordings,
  scenarios,
}: TwinTimelineInput): TwinTimelineState {
  const source: TwinTimelineSource = scenarios.selectedId
    ? 'simulation'
    : recordings.selectedId
      ? 'replay'
      : 'live';
  const snapshot =
    source === 'simulation'
      ? scenarios.simulation
      : source === 'replay'
        ? recordings.replay
        : live;
  const hud = useMemo<ImmersiveHud>(
    () => ({mode: snapshot.mode, status: snapshot.status}),
    [snapshot.mode, snapshot.status]
  );
  return {
    source,
    snapshot,
    staleKeys: source === 'live' ? live.staleKeys : undefined,
    updatedAt: source === 'live' ? live.updatedAt : null,
    hud,
    bar:
      source === 'simulation'
        ? scenarios.bar
        : source === 'replay'
          ? recordings.bar
          : null,
  };
}
