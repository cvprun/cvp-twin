import {useState} from 'react';

import {useTranslation} from 'react-i18next';

import {
  useCreateRecording,
  useDeleteRecording,
  useHostFeatures,
  useHostFunctions,
  useRecordings,
} from '@/host/hooks';
import {twinNs} from '@/i18n/useTwinI18n';
import type {TwinValueMap} from '@/lib/twin/provider';
import {playbackProps, type TwinPlaybackBar} from '@/viewer/hooks/playback-bar';
import {
  useEntryDeletion,
  type TwinEntryDeletion,
} from '@/viewer/hooks/useEntryDeletion';
import {useTwinRecorder, type TwinRecorderState} from '@/viewer/hooks/useTwinRecorder';
import {useTwinReplay, type TwinReplayControls} from '@/viewer/hooks/useTwinReplay';
import type {TwinRecording} from '@/types/twin';

export interface TwinRecordingSetOptions {
  /** 기록할 라이브 값. 기록은 라이브 값만 적는다 — 되감기나 가상 값을 적으면 무엇이었는지 되짚을 수 없다. */
  values: TwinValueMap;
  /** 쓸 수 있다. 아니면 기록을 지울 수 없다. */
  canAuthor: boolean;
}

/** 알림 띠(`ViewerNoticeBar`)에 펼쳐 넘길 값. */
export interface TwinNoticeState {
  message: string | null;
  /** 기록을 시작하지 못한 알림만 걷을 수 있다. 세그먼트를 올리지 못한 것은 기록기가 다시 올리면 걷힌다. */
  onDismiss?: () => void;
}

export interface TwinRecordingSet {
  /** host 에 녹화 묶음이 있다. 없으면 기록 · 되감기가 없다. */
  enabled: boolean;
  recordings: readonly TwinRecording[];
  /** 고른 기록. 있으면 화면이 되감기다. */
  selectedId: string | null;
  select: (id: string | null) => void;
  /** 되감기로 들어간다(첫 기록). */
  enter: () => void;
  /** 고른 기록의 되감기 제공자. */
  replay: TwinReplayControls;
  /** 이 탭이 라이브 값을 적는 기록기. */
  recorder: TwinRecorderState;
  /** 기록 중이면 멈추고, 아니면 기록을 만들어 적기 시작한다. 시작하지 못하면 `notice` 로 알린다. */
  toggle: () => Promise<void>;
  notice: TwinNoticeState;
  /** 고른 기록이 있을 때 되감기 막대에 넘길 값. */
  bar: TwinPlaybackBar | null;
  deletion: TwinEntryDeletion;
}

const NO_RECORDINGS: readonly TwinRecording[] = [];

/**
 * 녹화와 되감기 — 기록 목록 · 고른 기록 · 되감기 · 기록기 · 기록 시작 · 지우기와 그 알림. 기록을 고르면 그
 * 제공자가 라이브를 대신한다(`useTwinTimeline`).
 */
export function useTwinRecordingSet(
  sceneId: string,
  {values, canAuthor}: TwinRecordingSetOptions
): TwinRecordingSet {
  const {t} = useTranslation(twinNs);
  const enabled = useHostFeatures().recordings;
  const {errorText} = useHostFunctions();
  const recordings = useRecordings(sceneId).data ?? NO_RECORDINGS;
  const createRecording = useCreateRecording(sceneId);
  const deleteRecording = useDeleteRecording(sceneId);
  const [selectedId, select] = useState<string | null>(null);
  const selected = recordings.find(recording => recording.id === selectedId) ?? null;
  const replay = useTwinReplay(selected);
  const recorder = useTwinRecorder(values);
  const [notice, setNotice] = useState<string | null>(null);
  const {deletion, request} = useEntryDeletion(deleteRecording, () => select(null));

  const toggle = async () => {
    if (recorder.recording) {
      await recorder.stop();
      return;
    }
    try {
      recorder.start(await createRecording.mutateAsync(new Date().toLocaleString()));
    } catch (error) {
      // host 의 기록 수 한도에 걸린 경우도 여기로 온다(문구는 host 의 `errorText`).
      setNotice(errorText(error));
    }
  };

  return {
    enabled,
    recordings,
    selectedId,
    select,
    enter: () => select(recordings[0]?.id ?? null),
    replay,
    recorder,
    toggle,
    notice: {
      message: notice ?? recorder.error,
      onDismiss: notice ? () => setNotice(null) : undefined,
    },
    bar: selectedId
      ? {
          recordings: recordings.map(item => ({
            id: item.id,
            name: item.name,
            // 닫히지 않은 기록 — 이 탭이 적는 중이거나, 탭이 닫혀 끝나지 못했다. 되감기는 올라간 세그먼트까지 된다.
            note: item.ended_at
              ? undefined
              : recorder.recording?.id === item.id
                ? t('replay.recordingNow')
                : t('replay.unfinished'),
          })),
          recordingId: selectedId,
          durationMs: replay.timeline?.durationMs ?? 0,
          ...playbackProps(replay),
          onPick: select,
          onDelete: canAuthor
            ? () => {
                if (selected) {
                  request(selected);
                }
              }
            : undefined,
          deleteLabel: t('replay.delete'),
          // 이 탭이 적는 중인 기록은 지우지 않는다 — 다음 세그먼트가 갈 곳을 잃는다.
          deleteDisabled: recorder.recording?.id === selectedId,
        }
      : null,
    deletion,
  };
}
