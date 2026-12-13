import {useCallback, useEffect, useRef, useState} from 'react';

import {useHostFunctions} from '@/host/hooks';
import type {TwinValueMap} from '@/lib/twin/provider';
import {diffValues, type TwinSample} from '@/lib/twin/recording';
import type {TwinRecording} from '@/types/twin';

/** 값을 훑는 주기. 1초면 현장 리뷰에 충분하고, 더 촘촘하면 분량만 는다. */
const SAMPLE_INTERVAL_MS = 1000;

/** 세그먼트 하나에 담는 시점 수. 30초 분량이면 되감기 첫 프레임이 빨리 선다. */
const SEGMENT_SAMPLES = 30;

export interface TwinRecorderState {
  recording: TwinRecording | null;
  /** 지금까지 적은 시점 수. 화면이 "적히고 있다"를 보여 주는 근거다. */
  sampleCount: number;
  error: string | null;
  start: (recording: TwinRecording) => void;
  stop: () => Promise<void>;
}

/**
 * 라이브 값을 기록으로 적는다. 조각 올리기 · 닫기는 host 의 `recordings` 묶음이 한다(없으면 적기만 하고 올리지
 * 않는다. 그때는 화면이 녹화 UI 를 그리지 않는다).
 *
 * 값이 바뀔 때가 아니라 **주기로** 훑는다. 델타만 적으면 되감기 타임라인이
 * 성기게 찍혀 "이 구간에 아무 일도 없었다"와 "그 사이 값을 못 받았다"가
 * 구별되지 않는다. 훑은 뒤 직전과 비교해 달라진 것만 싣는 것은 그다음 일이다.
 *
 * 이 훅은 뷰어 세션이 열려 있는 동안만 적는다 — 값(수동 · 생성 신호)이 그 탭에서 만들어지기 때문이다. 탭을
 * 닫으면 닫지 못한 기록이 남고, 목록이 '끝나지 않음' 으로 보인다. 되감기는 올라간 세그먼트까지 된다.
 */
export function useTwinRecorder(values: TwinValueMap): TwinRecorderState {
  const {putSegment, finalizeRecording, errorText} = useHostFunctions();
  const [recording, setRecording] = useState<TwinRecording | null>(null);
  const [sampleCount, setSampleCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  /** 아직 올리지 않은 시점들. 세그먼트가 찰 때까지 여기 쌓인다. */
  const bufferRef = useRef<TwinSample[]>([]);
  const previousRef = useRef<TwinValueMap>({});
  const startedAtRef = useRef(0);
  const segmentIndexRef = useRef(0);
  /** 최신 값을 타이머가 읽을 수 있게 둔다 — 타이머를 값마다 다시 걸지 않으려고. */
  const valuesRef = useRef<TwinValueMap>(values);
  useEffect(() => {
    valuesRef.current = values;
  }, [values]);

  const flush = useCallback(
    async (target: TwinRecording, force: boolean) => {
      const buffer = bufferRef.current;
      if (buffer.length === 0 || (!force && buffer.length < SEGMENT_SAMPLES)) {
        return;
      }
      const batch = buffer.splice(0, buffer.length);
      const index = segmentIndexRef.current;
      segmentIndexRef.current = index + 1;
      try {
        await putSegment?.(target.id, index, batch);
      } catch (reason) {
        // 올리지 못한 세그먼트는 되돌려 놓는다. 버리면 그 30초가 조용히 사라지고,
        // 되감기에서는 아무 일도 없던 구간처럼 보인다.
        bufferRef.current = [...batch, ...bufferRef.current];
        segmentIndexRef.current = index;
        setError(errorText(reason));
      }
    },
    [putSegment, errorText]
  );

  useEffect(() => {
    if (!recording) {
      return;
    }
    const timer = window.setInterval(() => {
      const now = Date.now();
      const snapshot = valuesRef.current;
      const delta =
        bufferRef.current.length === 0 && startedAtRef.current === 0
          ? snapshot
          : diffValues(previousRef.current, snapshot);

      if (startedAtRef.current === 0) {
        startedAtRef.current = now;
      }
      previousRef.current = {...snapshot};

      // 아무것도 안 바뀐 시점은 싣지 않는다. 첫 시점만 전체를 싣고, 되감기는
      // 그 위에 델타를 접는다.
      if (Object.keys(delta).length > 0) {
        bufferRef.current.push({t: now - startedAtRef.current, v: delta});
        setSampleCount(count => count + 1);
      }

      void flush(recording, false);
    }, SAMPLE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [recording, flush]);

  const start = useCallback((next: TwinRecording) => {
    bufferRef.current = [];
    previousRef.current = {};
    startedAtRef.current = 0;
    segmentIndexRef.current = 0;
    setSampleCount(0);
    setError(null);
    setRecording(next);
  }, []);

  const stop = useCallback(async () => {
    const target = recording;
    setRecording(null);
    if (!target) {
      return;
    }
    await flush(target, true);
    // 닫는 것은 여기서 한 번 한다. 세그먼트 업로드는 기록을 닫지 않으므로, 이 호출이 없으면 끝난 시각이 비어
    // 있는 기록이 남는다. 남은 시점이 없어 마지막 flush 가 아무것도 올리지 않았을 때도 닫아야 한다. 세그먼트 수
    // 는 Worker 가 받은 만큼 센다.
    try {
      await finalizeRecording?.(target.id);
    } catch (reason) {
      setError(errorText(reason));
    }
  }, [recording, flush, finalizeRecording, errorText]);

  return {recording, sampleCount, error, start, stop};
}
