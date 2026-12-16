import {useEffect, useMemo, useState} from 'react';

import {useValues} from '@/host/hooks';
import type {TwinValuesData} from '@/host/host';
import {
  valueKey,
  type TwinDataSnapshot,
  type TwinProviderStatus,
  type TwinValueMap,
} from '@/lib/twin/provider';
import {staleKeysAt} from '@/lib/twin/values';
import type {TwinValueOverlay} from '@/viewer/hooks/useTwinValueWriter';
import type {TwinBinding, TwinValueReading} from '@/types/twin';

/** 끊김을 다시 재는 박자. */
const STALE_TICK_MS = 1000;

const NO_CHANNELS: Readonly<Record<string, TwinValueReading>> = {};
const NO_KEYS: ReadonlySet<string> = new Set();
const NO_ISSUES: readonly string[] = [];

export interface TwinLiveData extends TwinDataSnapshot {
  /**
   * 채널 값(별칭 키 → 값 · 받은 시각). host 가 준 값에 답을 기다리는 쓰기를 얹은 것이다. 한 번도 쓰지 않은 채널은
   * 없거나 `at` 이 `null` 이다.
   */
  channels: Readonly<Record<string, TwinValueReading>>;
  /** 끊긴 채널의 값 키(`nodeId::slot`). 끊김 기준이 있는 채널만 끊긴다(D15). */
  staleKeys: ReadonlySet<string>;
  /** 서버 시각 − 이 컴퓨터의 시각(ms). */
  offsetMs: number;
}

function sameValues(a: TwinValueMap, b: TwinValueMap): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => a[key] === b[key]);
}

function sameKeys(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  return a.size === b.size && [...a].every(key => b.has(key));
}

/** 값을 쓰는 쪽과의 이음(`useTwinValueWriter` 의 일부). `useTwinValueControls` 가 넘긴다. */
export interface TwinLiveWriterLink {
  /** 답을 기다리는 값. host 의 값 위에 얹는다. */
  overlay: TwinValueOverlay;
  /** host 가 준 값을 알린다. */
  observe(data: TwinValuesData | undefined): void;
}

/** host 의 값에 덮개를 얹는다. 덮개가 비면 host 의 객체 그대로다(참조를 지킨다). */
function withOverlay(
  channels: Readonly<Record<string, TwinValueReading>>,
  overlay: TwinValueOverlay | undefined
): Readonly<Record<string, TwinValueReading>> {
  if (!overlay) {
    return channels;
  }
  const keys = Object.keys(overlay);
  if (keys.length === 0) {
    return channels;
  }
  const next = {...channels};
  for (const key of keys) {
    const reading = overlay[key];
    // 되돌린 채널은 빼면 화면이 바인딩의 처음 값을 그린다.
    if (reading === null) {
      delete next[key];
    } else {
      next[key] = reading;
    }
  }
  return next;
}

/**
 * 라이브 제공자. 값은 host 가 보관하고(`useValues`. twin.cvp.run 은 서버의 값 저장소다), 이 훅은 그것을 값 키
 * (`nodeId::slot`)의 지도로 바꾼다. 아직 쓰지 않은 채널과 첫 응답 전에는 바인딩의 처음 값을 그린다.
 *
 * - 값이 실제로 바뀌었을 때만 `values` 가 새 객체다 — 같은 값으로 새 객체를 만들면 씬 전체가 그만큼 다시 그려진다
 * - 끊김 기준이 있는 채널이 하나라도 있으면 1초마다 끊김을 다시 재고, 끊긴 집합이 달라질 때만 상태를 바꾼다.
 *   가려진 탭에서는 재지 않는다
 * - 화면 이미지는 값이 아니다. 텍스처는 `useTwinScreenMedia` 가 따로 푼다
 */
export function useTwinLiveData(
  sceneId: string,
  bindings: readonly TwinBinding[]
): TwinLiveData {
  return useTwinLiveDataWith(sceneId, bindings, undefined);
}

/**
 * `useTwinLiveData` 에 값을 쓰는 쪽을 이은 것. 답을 기다리는 쓰기(`writer.overlay`)를 host 의 값 위에 얹어 값 ·
 * 받은 시각 · 끊김 판정이 모두 쓴 값을 보게 하고, host 가 값을 줄 때마다 `writer.observe` 로 알린다.
 */
export function useTwinLiveDataWith(
  sceneId: string,
  bindings: readonly TwinBinding[],
  writer: TwinLiveWriterLink | undefined
): TwinLiveData {
  const valueBindings = useMemo(
    () => bindings.filter(binding => binding.kind === 'value'),
    [bindings]
  );
  const hasValues = valueBindings.length > 0;
  const query = useValues(sceneId, {enabled: hasValues});
  const data = hasValues ? query.data : undefined;
  const received = data?.values ?? NO_CHANNELS;
  const overlay = writer?.overlay;
  const channels = useMemo(() => withOverlay(received, overlay), [received, overlay]);
  const offsetMs = data?.offsetMs ?? 0;
  const observe = writer?.observe;
  useEffect(() => {
    observe?.(data);
  }, [observe, data]);

  const computed = useMemo(() => {
    const values: TwinValueMap = {};
    for (const binding of valueBindings) {
      values[valueKey(binding.nodeId, binding.slot)] =
        channels[binding.key]?.value ?? binding.target.initial;
    }
    return values;
  }, [valueBindings, channels]);
  // 값이 그대로면 앞의 객체를 쓴다(렌더 중에 맞춘다 — 효과에서 맞추면 한 프레임 동안 새 객체가 나간다).
  const [held, setHeld] = useState(computed);
  const values = held === computed || sameValues(held, computed) ? held : computed;
  if (values !== held) {
    setHeld(values);
  }

  const watched = useMemo(
    () => valueBindings.some(binding => binding.target.staleAfterSec !== undefined),
    [valueBindings]
  );
  const [staleKeys, setStaleKeys] = useState<ReadonlySet<string>>(NO_KEYS);
  const hasData = data !== undefined;
  useEffect(() => {
    const measure = () => {
      const next =
        watched && hasData
          ? staleKeysAt(valueBindings, channels, Date.now() + offsetMs)
          : NO_KEYS;
      setStaleKeys(current => (sameKeys(current, next) ? current : next));
    };
    // 첫 판정은 다음 틱에 — 효과 안에서 곧바로 상태를 바꾸면 렌더가 한 번 더 돈다.
    const first = setTimeout(measure, 0);
    if (!watched || !hasData) {
      return () => clearTimeout(first);
    }
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        measure();
      }
    }, STALE_TICK_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [watched, valueBindings, channels, offsetMs, hasData]);

  const updatedAt = useMemo(() => {
    let latest: number | null = null;
    for (const binding of valueBindings) {
      const at = channels[binding.key]?.at;
      if (at) {
        const ms = Date.parse(at) - offsetMs;
        latest = latest === null ? ms : Math.max(latest, ms);
      }
    }
    return latest;
  }, [valueBindings, channels, offsetMs]);

  const failed = query.isError;
  const stale = staleKeys.size > 0;
  const status: TwinProviderStatus = !hasValues
    ? 'idle'
    : !data
      ? failed
        ? 'error'
        : 'connecting'
      : failed || stale
        ? 'degraded'
        : 'ready';
  const issues = useMemo(() => {
    const list: string[] = [];
    if (hasValues && failed) {
      list.push('valuesFailed');
    }
    if (hasValues && stale) {
      list.push('stale');
    }
    return list.length > 0 ? list : NO_ISSUES;
  }, [hasValues, failed, stale]);

  return {
    mode: 'live',
    status,
    values,
    updatedAt,
    issues,
    channels,
    staleKeys: hasValues ? staleKeys : NO_KEYS,
    offsetMs,
  };
}
