import {useState} from 'react';

import {useHostFunctions} from '@/host/hooks';
import type {HostMutation} from '@/host/host';

/** 지울 기록 · 각본. */
export interface TwinEntry {
  id: string;
  name: string;
}

/** 지우기 확인(`EntryDeleteDialog`)에 펼쳐 넘길 값. */
export interface TwinEntryDeletion {
  /** 지울 것. 있으면 확인을 묻는다. */
  entry: TwinEntry | null;
  deleting: boolean;
  /** 지우지 못한 이유(host 의 문구). 확인 창은 닫히지 않는다. */
  error: string | null;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}

export interface TwinEntryDeletionFlow {
  deletion: TwinEntryDeletion;
  /** 지우기 확인을 연다. */
  request: (entry: TwinEntry) => void;
}

/**
 * 기록 · 각본 하나를 지우는 흐름 — 확인을 묻고, 지우면 `onDeleted` 를 부르고 닫는다. 실패하면 이유를 남기고 연 채로
 * 둔다(확인 창이 닫히는지가 결과에 달려 있어 화면 조각이 아니라 여기서 든다).
 */
export function useEntryDeletion(
  remove: HostMutation<string>,
  onDeleted: () => void
): TwinEntryDeletionFlow {
  const {errorText} = useHostFunctions();
  const [entry, setEntry] = useState<TwinEntry | null>(null);
  const [error, setError] = useState<string | null>(null);
  return {
    deletion: {
      entry,
      deleting: remove.isPending,
      error,
      onCancel: () => setEntry(null),
      onConfirm: async () => {
        if (!entry) {
          return;
        }
        setError(null);
        try {
          await remove.mutateAsync(entry.id);
          onDeleted();
          setEntry(null);
        } catch (reason) {
          setError(errorText(reason));
        }
      },
    },
    request: next => {
      setError(null);
      setEntry({id: next.id, name: next.name});
    },
  };
}
