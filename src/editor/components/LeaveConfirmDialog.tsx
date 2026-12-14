import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/useTwinI18n';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/ui/alert-dialog';

export interface LeaveConfirmDialogProps {
  open: boolean;
  /** "저장하지 않고 나가기". */
  onConfirm: () => void;
  /** 취소 · Esc · 바깥 누르기. */
  onCancel: () => void;
}

/** 저장하지 않은 변경을 들고 나가기 · 뷰어로 가기 전에 묻는 창. */
export default function LeaveConfirmDialog({
  open,
  onConfirm,
  onCancel,
}: LeaveConfirmDialogProps) {
  const {t} = useTranslation(twinNs);
  return (
    <AlertDialog
      open={open}
      onOpenChange={next => {
        if (!next) {
          onCancel();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('editor.leaveTitle')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('editor.leaveDescription')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction onClick={() => onConfirm()}>
            {t('editor.leaveConfirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
