import {type ReactNode} from 'react';

import {AlertCircle} from 'lucide-react';

import {useTwinI18n} from '@/i18n/useTwinI18n';
import {Button} from '@/ui/button';
import {cn} from '@/ui/cn';

interface LoadErrorNoticeProps {
  /** 기본 `common.loadError.stale`. */
  message?: ReactNode;
  /** 있으면 오른쪽에 작은 '다시 시도'. */
  onRetry?: () => void;
  className?: string;
}

/**
 * 받아 둔 내용이 있는데 다시 받기가 실패했을 때 그 위에 두는 한 줄. 내용을 덮지 않는다 —
 * 실시간 폴링 한 번의 실패로 읽던 것을 지우지 않게.
 */
export default function LoadErrorNotice({
  message,
  onRetry,
  className,
}: LoadErrorNoticeProps) {
  const {t} = useTwinI18n();
  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-2 rounded-md bg-destructive/5 px-3 py-2 text-[13px] leading-5 break-keep text-destructive',
        className
      )}
    >
      <AlertCircle aria-hidden="true" className="mt-[3px] size-3.5 shrink-0" />
      <p className="min-w-0 flex-1">{message ?? t('common.loadError.stale')}</p>
      {onRetry ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={onRetry}
          className="-my-1 h-7 shrink-0 px-2 text-destructive hover:text-destructive"
        >
          {t('common.retry')}
        </Button>
      ) : null}
    </div>
  );
}
