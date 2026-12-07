import {useCallback, useEffect, useMemo, useState} from 'react';

import type {TwinDataSnapshot} from '@/lib/twin/provider';
import {
  parseScenario,
  scenarioValuesAt,
  type TwinScenarioSpec,
} from '@/lib/twin/simulation';
import type {TwinScenario} from '@/types/twin';

export interface TwinSimulationControls extends TwinDataSnapshot {
  spec: TwinScenarioSpec | null;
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
 * 시뮬레이션 제공자.
 *
 * 되감기와 컨트롤이 똑같다 — 둘 다 "시각 t 의 값"을 내놓는 타임라인이고, 다른
 * 점은 그 값이 기록에서 오느냐 각본에서 계산되느냐뿐이다. 화면에서 두 모드가
 * 같은 방식으로 조작되는 것은 그 사실이 겉으로 드러난 결과다.
 *
 * 값은 캐시하지 않는다. 각본 평가는 이벤트 수백 개를 접는 정도라 프레임 예산
 * 안이고, 캐시를 두면 각본을 고쳤을 때 무효화할 자리가 하나 더 생긴다.
 */
export function useTwinSimulation(
  scenario: TwinScenario | null
): TwinSimulationControls {
  const [positionMs, setPositionMs] = useState(0);
  const [playRequested, setPlayRequested] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(true);

  const spec = useMemo(
    () => (scenario ? parseScenario(scenario.spec) : null),
    [scenario]
  );

  // 각본이 바뀌면 처음으로 되돌린다. 렌더 중 조정이 syncing effect 대안이다.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const scenarioId = scenario?.id ?? null;
  if (scenarioId !== loadedFor) {
    setLoadedFor(scenarioId);
    setPositionMs(0);
  }

  const durationMs = spec?.durationMs ?? 0;
  const atEnd = durationMs > 0 && positionMs >= durationMs;
  const playing = playRequested && !!spec && (!atEnd || loop);

  useEffect(() => {
    if (!playing) {
      return;
    }
    let raf = 0;
    let previous = performance.now();
    const tick = (now: number) => {
      const delta = Math.min(now - previous, 250);
      previous = now;
      setPositionMs(current => {
        const next = current + delta * speed;
        if (next <= durationMs) {
          return next;
        }
        return loop ? 0 : durationMs;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, durationMs, speed, loop]);

  const values = useMemo(
    () => (spec ? scenarioValuesAt(spec, positionMs) : {}),
    [spec, positionMs]
  );

  const seek = useCallback((next: number) => {
    setPositionMs(Math.max(0, next));
  }, []);

  const setPlaying = useCallback(
    (next: boolean) => {
      // 끝에서 재생을 누르면 처음으로 돌아간다. 아무 일도 안 일어나면 사용자는
      // 버튼이 고장 났다고 읽는다.
      if (next && atEnd && !loop) {
        setPositionMs(0);
      }
      setPlayRequested(next);
    },
    [atEnd, loop]
  );

  return {
    mode: 'simulated',
    status: spec ? 'ready' : 'idle',
    values,
    updatedAt: spec ? positionMs : null,
    issues: [],
    spec,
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
