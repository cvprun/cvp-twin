import {X} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/useTwinI18n';
import {Button} from '@/ui/button';

export interface ViewerNoticeBarProps {
  /** 알릴 문구(이미 번역한 글). 없으면 아무것도 그리지 않는다. */
  message?: string | null;
  /** 띠를 걷는다. 없으면 닫기 단추가 없다(원인이 걷히면 저절로 사라지는 알림). */
  onDismiss?: () => void;
}

/**
 * 제목 줄 아래의 알림 띠. 뷰어는 토스트를 띄우지 않는다 — 기록을 시작하지 못한 이유 · 기록 세그먼트를 올리지 못한
 * 것을 그 자리에 둔다. 값 쓰기의 실패는 쓰는 자리인 값 패널이 보인다.
 */
export default function ViewerNoticeBar({
  message = null,
  onDismiss,
}: ViewerNoticeBarProps) {
  const {t} = useTranslation(twinNs);
  if (!message) {
    return null;
  }
  return (
    <div
      role="alert"
      className="flex items-center gap-2 border-b bg-destructive/10 px-4 py-2 text-sm text-destructive"
    >
      <span className="min-w-0 flex-1">{message}</span>
      {onDismiss && (
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          aria-label={t('common.close')}
          onClick={() => onDismiss()}
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}
