import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/useTwinI18n';
import DeleteFileDialog from '@/ui/DeleteFileDialog';

export interface EntryDeleteDialogProps {
  /** 지울 것의 종류. 제목 · 설명이 갈린다. */
  kind: 'recording' | 'scenario';
  /** 지울 기록 · 각본. 있으면 열린다. */
  entry?: {name: string} | null;
  /** 지우는 중이면 단추가 돌고 눌리지 않는다. */
  deleting?: boolean;
  /** 지우지 못한 이유. 대화상자는 닫히지 않는다. */
  error?: string | null;
  /** 취소 · 바깥 누르기 · Esc 로 닫는다. */
  onCancel?: () => void;
  onConfirm?: () => void;
}

/** 되감기 · What-if 에서 고른 기록 · 각본을 지우기 전에 묻는다. host 가 기록 수를 제한하면 비울 길이 필요하다. */
export default function EntryDeleteDialog({
  kind,
  entry = null,
  deleting = false,
  error = null,
  onCancel,
  onConfirm,
}: EntryDeleteDialogProps) {
  const {t} = useTranslation(twinNs);
  return (
    <DeleteFileDialog
      open={entry !== null}
      onOpenChange={next => {
        if (!next) {
          onCancel?.();
        }
      }}
      title={kind === 'scenario' ? t('scenario.deleteTitle') : t('replay.deleteTitle')}
      description={
        kind === 'scenario'
          ? t('scenario.deleteDescription')
          : t('replay.deleteDescription')
      }
      fileName={entry?.name ?? ''}
      cancelLabel={t('common.cancel')}
      deleteLabel={t('common.delete')}
      deletingLabel={t('replay.deleting')}
      isDeleting={deleting}
      error={error}
      onConfirm={() => onConfirm?.()}
    />
  );
}
