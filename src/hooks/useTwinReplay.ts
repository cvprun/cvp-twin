import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {useHostFunctions} from '@/host/hooks';
import type {TwinDataSnapshot, TwinValueMap} from '@/lib/twin/provider';
import {sampleAt, type TwinTimeline} from '@/lib/twin/recording';
import {loadTimeline} from '@/lib/twin/recording-client';
import type {TwinRecording} from '@/types/twin';

/** 녹화 묶음이 없는 host. 조각이 없으니 빈 타임라인이다. */
const NO_SEGMENT = async () => null;

export interface TwinReplayControls extends TwinDataSnapshot {
  timeline: TwinTimeline | null;
  /** 현재 재생 위치(ms, 기록 시작 기준). */
  positionMs: number;
  playing: boolean;
  speed: number;
  loop: boolean;
  seek: (positionMs: number) => void;
  setPlaying: (playing: boolean) => void;
  setSpeed: (speed: number) => void;
  setLoop: (loop: boolean) => void;
}

/**
 * 기록 되감기 제공자.
 *
 * 라이브와 같은 `TwinDataSnapshot` 을 내놓는다 — 뷰어는 값이 지금 만들어졌는지 기록에서 왔는지 모른 채 같은
 * 방식으로 그린다. 그것이 제공자 계약을 둔 이유다.
 *
 * 재생은 실제 경과 시간으로 굴린다. 프레임 수로 세면 기기마다 재생 속도가 달라져,
 * "이 구간이 12초였다"는 사실이 화면마다 다른 값이 된다.
 */
export function useTwinReplay(recording: TwinRecording | null): TwinReplayControls {
  const {getSegment, errorText} = useHostFunctions();
  const [timeline, setTimeline] = useState<TwinTimeline | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [positionMs, setPositionMs] = useState(0);
  const [playRequested, setPlayRequested] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [values, setValues] = useState<TwinValueMap>({});

  /** 델타를 접어 온 자리. 앞으로 스크럽할 때 처음부터 다시 접지 않으려고 든다. */
  const cursorRef = useRef<{index: number; values: TwinValueMap}>({
    index: -1,
    values: {},
  });

  const recordingId = recording?.id ?? null;
  const segmentCount = recording?.segment_count ?? 0;

  // 기록이 바뀌면 렌더 중에 상태를 되돌린다. 이펙트에서 되돌리면 한 프레임 동안
  // 앞 기록의 값이 새 기록의 것으로 화면에 남는다 — 되감기에서 그건 "그때 이랬다"는
  // 거짓말이 된다. (React 가 권하는 syncing effect 대안)
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  if (recordingId !== loadedFor) {
    setLoadedFor(recordingId);
    setTimeline(null);
    setValues({});
    setPositionMs(0);
    setError(null);
  }

  useEffect(() => {
    if (!recordingId) {
      return;
    }
    let cancelled = false;
    loadTimeline(getSegment ?? NO_SEGMENT, recordingId, segmentCount)
      .then(loaded => {
        if (!cancelled) {
          setTimeline(loaded);
        }
      })
      .catch(reason => {
        if (!cancelled) {
          setError(errorText(reason));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [getSegment, errorText, recordingId, segmentCount]);

  // 새 타임라인이면 델타를 접어 온 자리를 처음으로 되돌린다. 이 이펙트가 아래
  // 샘플링 이펙트보다 먼저 선언돼 있어야 같은 렌더에서 순서가 보장된다.
  useEffect(() => {
    cursorRef.current = {index: -1, values: {}};
  }, [timeline]);

  /**
   * 재생 중인가는 파생값이다 — "재생을 눌렀는가"와 "끝에 닿았는가"의 조합.
   * 끝에서 멈추는 것을 상태로 두면 이펙트가 상태를 되돌려야 하고, 그 이펙트가
   * 실행되기까지의 한 프레임 동안 화면은 재생 중이라고 말한다.
   */
  const atEnd = !!timeline && positionMs >= timeline.durationMs;
  const playing = playRequested && (!atEnd || loop);

  const setPlaying = useCallback(
    (next: boolean) => {
      // 끝에서 재생을 누르면 처음으로 돌아간다. 아무 일도 안 일어나면
      // 사용자는 버튼이 고장 났다고 읽는다.
      if (next && atEnd && !loop) {
        setPositionMs(0);
      }
      setPlayRequested(next);
    },
    [atEnd, loop]
  );

  // 재생 루프. 시간에 따라 진행되는 유일한 부분이라 rAF 는 여기서만 실행된다.
  useEffect(() => {
    if (!playing || !timeline) {
      return;
    }
    let raf = 0;
    let previous = performance.now();
    const tick = (now: number) => {
      // 탭이 숨었다 돌아온 뒤의 긴 delta 를 그대로 더하면 재생이 순간이동한다.
      const delta = Math.min(now - previous, 250);
      previous = now;
      // 끝을 넘으면 반복이거나 정지다. 되감기는 sampleAt 이 알아서 처음부터
      // 다시 접으므로 커서를 손대지 않는다.
      setPositionMs(current => {
        const next = current + delta * speed;
        if (next <= timeline.durationMs) {
          return next;
        }
        return loop ? 0 : timeline.durationMs;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, timeline, speed, loop]);

  // 위치가 바뀌면 그 시점의 값을 접는다.
  useEffect(() => {
    if (!timeline) {
      return;
    }
    const next = sampleAt(timeline, positionMs, cursorRef.current);
    cursorRef.current = next;
    setValues(next.values);
  }, [timeline, positionMs]);

  const seek = useCallback((next: number) => {
    setPositionMs(Math.max(0, next));
  }, []);

  const issues = useMemo(() => (error ? ['loadFailed'] : []), [error]);

  return {
    mode: 'recorded',
    status: !recordingId
      ? 'idle'
      : error
        ? 'error'
        : !timeline
          ? 'connecting'
          : 'ready',
    values,
    updatedAt: timeline ? positionMs : null,
    issues,
    timeline,
    positionMs,
    playing,
    speed,
    loop,
    seek,
    setPlaying,
    setSpeed,
    setLoop,
  };
}
