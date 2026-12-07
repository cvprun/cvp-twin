import {type ReactNode} from 'react';

import {AlertCircle, RefreshCw} from 'lucide-react';

import StatePanel from '@/ui/StatePanel';
import {Button} from '@/ui/button';
import {useTwinI18n} from '@/i18n/useTwinI18n';
import {cn} from '@/ui/cn';

interface LoadErrorPanelProps {
  /** 기본 `common.loadError.title`("불러오지 못했습니다"). */
  title?: ReactNode;
  /** 기본 `common.loadError.hint`. */
  description?: ReactNode;
  /** 있으면 '다시 시도' 단추. react-query 의 `refetch` 를 넘긴다. */
  onRetry?: () => void;
  /** 단추 문구. 기본 `common.retry`. */
  retryLabel?: string;
  surface?: 'card' | 'terminal';
  /** `compact` — 카드 · 대화상자 · 사이드 패널 안. */
  size?: 'default' | 'compact';
  className?: string;
}

/**
 * 받은 것이 없는데 조회가 실패했을 때 결과 자리 전체를 대신한다 — 원인과 '다시 시도'.
 * 실패를 빈 상태("아직 없습니다")로 보이지 않게 하는 자리다. 받아 둔 내용이 있으면
 * 이 패널 대신 `LoadErrorNotice` 한 줄을 쓴다.
 */
export default function LoadErrorPanel({
  title,
  description,
  onRetry,
  retryLabel,
  surface = 'card',
  size = 'default',
  className,
}: LoadErrorPanelProps) {
  const {t} = useTwinI18n();
  const terminal = surface === 'terminal';
  return (
    <StatePanel
      tone="danger"
      surface={surface}
      size={size}
      icon={<AlertCircle />}
      title={title ?? t('common.loadError.title')}
      description={description ?? t('common.loadError.hint')}
      action={
        onRetry ? (
          <Button
            variant={terminal ? 'default' : 'outline'}
            size="sm"
            onClick={onRetry}
            // 터미널은 테마와 무관하게 늘 어둡다 — 단추 색도 고정한다.
            className={cn(terminal && 'bg-zinc-200 text-zinc-950 hover:bg-zinc-100')}
          >
            <RefreshCw className="mr-1.5 size-4" />
            {retryLabel ?? t('common.retry')}
          </Button>
        ) : undefined
      }
      className={className}
    />
  );
}
