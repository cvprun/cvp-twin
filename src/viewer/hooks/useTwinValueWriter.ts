import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

import {useHostFunctions} from '@/host/hooks';
import type {
  TwinValuesData,
  TwinValuesPatch,
  TwinValuesWriteOutcome,
} from '@/host/host';
import type {TwinValueReading} from '@/types/twin';

/** 쓰기를 묶는 창(ms). 슬라이더를 끄는 동안 요청이 쏟아지지 않게 한다. */
export const TWIN_VALUE_WRITE_WINDOW_MS = 150;

/** 답을 기다리는 값. 별칭 키 → 읽기이고, `null` 은 처음 값으로 되돌린 채널이다. host 의 값 위에 얹는다. */
export type TwinValueOverlay = Readonly<Record<string, TwinValueReading | null>>;

export interface TwinValueWriter {
  /** 값을 쓴다. 창 안의 호출은 한 번에 보낸다. `null` 은 처음 값으로 되돌린다. */
  write(values: TwinValuesPatch): void;
  /** 보낼 것이 남았거나 보내는 중이다. */
  pending: boolean;
  /** 마지막 쓰기가 실패한 까닭. 다음 쓰기가 성공하면 걷힌다. */
  error: unknown;
  /** 마지막 쓰기에서 거절된 키. */
  rejected: readonly {key: string}[];
  /** 실패 · 거절 표시를 걷는다. */
  dismiss(): void;
  /** 답을 기다리는 값. 비어 있으면 늘 같은 객체다. */
  overlay: TwinValueOverlay;
  /** host 가 준 값을 알린다(`useTwinLiveData` 가 부른다). 반영된 쓰기의 덮개를 이때 걷는다. */
  observe(data: TwinValuesData | undefined): void;
}

const NO_OVERLAY: TwinValueOverlay = {};
const NO_REJECTED: readonly {key: string}[] = [];

interface Mark {
  /** 이 키를 실은 마지막 묶음. */
  batch: number;
  /** 그 묶음이 반영됐다. host 가 값을 다시 주면 걷는다. */
  settled: boolean;
  /** 반영된 때 host 가 주고 있던 값. 이 객체가 아닌 값이 오면 host 가 다시 준 것이다. */
  seen: TwinValuesData | undefined;
}

interface Batch {
  id: number;
  sceneId: string;
  values: TwinValuesPatch;
  send: (sceneId: string, values: TwinValuesPatch) => Promise<TwinValuesWriteOutcome>;
}

/** host 의 값이 쓴 값을 이미 담고 있는가. 되돌림은 받은 값이 없는 것이다. */
function reflects(
  data: TwinValuesData | undefined,
  key: string,
  written: TwinValueReading | null
): boolean {
  const reading = data?.values[key];
  if (written === null) {
    return !reading || reading.at === null;
  }
  return (
    reading !== undefined && reading.at !== null && reading.value === written.value
  );
}

/**
 * 채널 값을 쓴다. host 의 `writeValues` 는 요청 하나를 보낼 뿐이고, 화면이 바라는 나머지를 이 훅이 한다.
 *
 * - **묶는다.** 첫 쓰기에서 창(150 ms)을 열고 창 안의 쓰기를 한 요청으로 보낸다. 같은 키는 마지막 값이 남는다
 * - **차례로 보낸다.** 앞 요청이 끝난 뒤에 다음 요청을 보낸다(늦게 닿은 앞 요청이 새 값을 덮지 않는다)
 * - **먼저 그린다.** 쓴 값을 덮개(`overlay`)에 올린다. `useTwinLiveData` 가 host 의 값 위에 얹으므로 값 패널 ·
 *   캔버스 · 기록이 곧바로 따라온다. 보낼 것이 남은 키의 덮개는 host 가 무엇을 주든 그대로다
 * - **걷는다.** 실패하면 그 묶음의 키를, 거절되면 거절된 키를 곧바로 걷는다(host 의 값으로 돌아간다). 반영되면
 *   host 가 값을 다시 줄 때 걷는다. 반영된 때 host 의 값이 이미 쓴 값이면 곧바로 걷는다
 * - **떠날 때 보낸다.** 창이 열린 채 화면이 사라지면 남은 쓰기를 곧바로 보낸다
 */
export function useTwinValueWriter(sceneId: string): TwinValueWriter {
  const {writeValues} = useHostFunctions();
  const [overlay, setOverlay] = useState<TwinValueOverlay>(NO_OVERLAY);
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const [rejected, setRejected] = useState(NO_REJECTED);

  const overlayRef = useRef<TwinValueOverlay>(NO_OVERLAY);
  const marks = useRef(new Map<string, Mark>());
  const latest = useRef<TwinValuesData | undefined>(undefined);
  const open = useRef<Batch | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const serial = useRef(0);

  const commit = useCallback((next: TwinValueOverlay) => {
    const value = Object.keys(next).length > 0 ? next : NO_OVERLAY;
    overlayRef.current = value;
    setOverlay(value);
  }, []);

  /** 덮개에서 키를 걷는다. 걷을 것이 없으면 그대로다. */
  const lift = useCallback(
    (keys: readonly string[]) => {
      if (keys.length === 0) {
        return;
      }
      const next = {...overlayRef.current};
      for (const key of keys) {
        delete next[key];
        marks.current.delete(key);
      }
      commit(next);
    },
    [commit]
  );

  /** 묶음의 답을 덮개에 반영한다. `failed` 는 요청이 실패한 것이고 `refused` 는 거절된 키다. */
  const settle = useCallback(
    (batch: Batch, failed: boolean, refused: ReadonlySet<string>) => {
      const lifted: string[] = [];
      for (const key of Object.keys(batch.values)) {
        const mark = marks.current.get(key);
        // 뒤 묶음이 이 키를 다시 썼으면 그 묶음의 답을 기다린다.
        if (!mark || mark.batch !== batch.id) {
          continue;
        }
        const written = overlayRef.current[key] ?? null;
        if (failed || refused.has(key) || reflects(latest.current, key, written)) {
          lifted.push(key);
        } else {
          mark.settled = true;
          mark.seen = latest.current;
        }
      }
      lift(lifted);
    },
    [lift]
  );

  const flush = useCallback(() => {
    timer.current = null;
    const batch = open.current;
    open.current = null;
    if (!batch) {
      setBusy(count => count - 1);
      return;
    }
    chain.current = chain.current
      .then(async () => {
        let outcome: TwinValuesWriteOutcome;
        try {
          outcome = await batch.send(batch.sceneId, batch.values);
        } catch (failure) {
          settle(batch, true, new Set());
          setError(failure ?? new Error('writeValues'));
          setRejected(NO_REJECTED);
          return;
        }
        settle(batch, false, new Set(outcome.rejected.map(item => item.key)));
        setError(null);
        setRejected(outcome.rejected.length > 0 ? outcome.rejected : NO_REJECTED);
      })
      .finally(() => setBusy(count => count - 1));
  }, [settle]);

  const write = useCallback(
    (values: TwinValuesPatch) => {
      const keys = Object.keys(values);
      if (keys.length === 0) {
        return;
      }
      // 다른 씬의 쓰기가 창에 남아 있으면 먼저 보낸다(같은 요청에 섞지 않는다).
      if (open.current && open.current.sceneId !== sceneId && timer.current !== null) {
        clearTimeout(timer.current);
        flush();
      }
      if (!open.current) {
        serial.current += 1;
        open.current = {id: serial.current, sceneId, values: {}, send: writeValues};
        setBusy(count => count + 1);
        timer.current = setTimeout(flush, TWIN_VALUE_WRITE_WINDOW_MS);
      }
      const batch = open.current;
      Object.assign(batch.values, values);

      // 받은 시각은 서버 시각으로 적는다(끊김 판정 · 갱신 시각이 서버 시각으로 잰다).
      const at = new Date(Date.now() + (latest.current?.offsetMs ?? 0)).toISOString();
      const next = {...overlayRef.current};
      for (const key of keys) {
        const value = values[key];
        next[key] = value === null ? null : {value, at};
        marks.current.set(key, {batch: batch.id, settled: false, seen: undefined});
      }
      commit(next);
    },
    [sceneId, writeValues, flush, commit]
  );

  const observe = useCallback(
    (data: TwinValuesData | undefined) => {
      latest.current = data;
      const lifted: string[] = [];
      for (const [key, mark] of marks.current) {
        if (mark.settled && mark.seen !== data) {
          lifted.push(key);
        }
      }
      lift(lifted);
    },
    [lift]
  );

  // 화면을 떠나도 묶어 둔 쓰기는 보낸다.
  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  });
  useEffect(
    () => () => {
      if (timer.current !== null) {
        clearTimeout(timer.current);
        flushRef.current();
      }
    },
    []
  );

  const dismiss = useCallback(() => {
    setError(null);
    setRejected(NO_REJECTED);
  }, []);

  return useMemo(
    () => ({write, pending: busy > 0, error, rejected, dismiss, overlay, observe}),
    [write, busy, error, rejected, dismiss, overlay, observe]
  );
}
