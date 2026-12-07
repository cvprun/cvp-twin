import {useTranslation} from 'react-i18next';

import {Button} from '~/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/ui/dialog';

/** 지금 씬을 닫기 전의 확인(내보내지 않은 변경 · 편집기에서 저장하지 않은 변경이 있을 때). */
export default function ConfirmDialog({
  open,
  onAnswer,
}: {
  open: boolean;
  /** 참이면 닫고 계속한다. 대화상자를 닫아도 거짓이다. */
  onAnswer: (ok: boolean) => void;
}) {
  const {t} = useTranslation();
  return (
    <Dialog open={open} onOpenChange={next => !next && onAnswer(false)}>
      <DialogContent closeLabel={t('common.close')}>
        <DialogHeader>
          <DialogTitle>{t('confirm.title')}</DialogTitle>
          <DialogDescription>{t('confirm.description')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onAnswer(false)}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" onClick={() => onAnswer(true)}>
            {t('confirm.action')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
