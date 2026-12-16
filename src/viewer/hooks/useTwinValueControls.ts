import {useMemo} from 'react';

import {useTranslation} from 'react-i18next';

import {useHostFunctions} from '@/host/hooks';
import {twinNs} from '@/i18n/useTwinI18n';
import type {TwinNode} from '@/lib/twin/document';
import {valueEntriesOf, type TwinValueBindingEntry} from '@/lib/twin/readings';
import {useTwinLiveDataWith, type TwinLiveData} from '@/viewer/hooks/useTwinLiveData';
import {useTwinValueWriter} from '@/viewer/hooks/useTwinValueWriter';
import type {TwinBinding, TwinChannelValue, TwinValueReading} from '@/types/twin';

export interface TwinValueControlsOptions {
  nodes: readonly TwinNode[];
  bindings: readonly TwinBinding[];
}

/** 값 패널(`ValuesPanel`)에 펼쳐 넘길 값. 쓰기 권한(`readOnly`) · 시각 형식은 화면이 따로 넘긴다. */
export interface TwinValuesPanelState {
  /** 값 바인딩마다 한 줄. 없으면 값 패널을 열 것이 없다. */
  entries: readonly TwinValueBindingEntry[];
  /** 채널 값(별칭 키 → 값 · 받은 시각). 답을 기다리는 쓰기가 얹혀 있다. */
  channels: Readonly<Record<string, TwinValueReading>>;
  /** 끊긴 채널의 값 키. */
  staleKeys: ReadonlySet<string>;
  /** 채널 하나를 쓴다(별칭 키). */
  onChange: (channel: string, value: TwinChannelValue) => void;
  /** 받은 값이 있는 채널을 모두 처음 값으로 되돌린다. */
  onReset: () => void;
  /** 보낼 쓰기가 남았거나 보내는 중이다. */
  pending: boolean;
  /** 쓰기가 실패했거나 거절된 까닭(번역한 글). */
  error: string | null;
}

export interface TwinValueControls {
  /**
   * 서버의 채널 값(라이브 제공자). 각본 · 되감기 중에도 계속 받는다 — 기록이 라이브 값을 적는다.
   */
  live: TwinLiveData;
  panel: TwinValuesPanelState;
}

/**
 * 씬의 채널 값을 받고 쓴다 — 라이브 제공자와 값 패널의 쓰기 · 되돌리기 · 실패 문구. 쓰기는 묶어 보내고(150 ms)
 * 답을 기다리는 동안 쓴 값을 먼저 그린다(`useTwinValueWriter`). host 는 `writeValues` 로 요청 하나만 보낸다.
 */
export function useTwinValueControls(
  sceneId: string,
  {nodes, bindings}: TwinValueControlsOptions
): TwinValueControls {
  const {t} = useTranslation(twinNs);
  const {errorText} = useHostFunctions();
  const writer = useTwinValueWriter(sceneId);
  const live = useTwinLiveDataWith(sceneId, bindings, writer);
  const entries = useMemo(() => valueEntriesOf(nodes, bindings), [bindings, nodes]);

  const error =
    writer.error !== null
      ? t('values.writeFailed', {message: errorText(writer.error)})
      : writer.rejected.length > 0
        ? t('values.rejected', {keys: writer.rejected.map(item => item.key).join(', ')})
        : null;

  return {
    live,
    panel: {
      entries,
      channels: live.channels,
      staleKeys: live.staleKeys,
      onChange: (channel, value) => writer.write({[channel]: value}),
      onReset: () => {
        const touched = entries.filter(entry => live.channels[entry.channel]?.at);
        if (touched.length > 0) {
          writer.write(Object.fromEntries(touched.map(entry => [entry.channel, null])));
        }
      },
      pending: writer.pending,
      error,
    },
  };
}
