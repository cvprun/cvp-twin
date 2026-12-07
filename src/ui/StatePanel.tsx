import {type ReactNode} from 'react';

import {cn} from '@/ui/cn';

interface StatePanelProps {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** 제목 아래 단추 하나 — '다시 측정' · '다시 시도'. */
  action?: ReactNode;
  tone?: 'neutral' | 'danger';
  /** `card` — 밝은 카드 자리(점선 테두리). `terminal` — 로그 터미널 안(테두리 · 바탕 없음). */
  surface?: 'card' | 'terminal';
  /** `compact` — 카드 · 대화상자 · 사이드 패널 안(여백 · 아이콘 · 제목을 줄인다). */
  size?: 'default' | 'compact';
  className?: string;
}

const ICON_TONE = {
  card: {
    neutral: 'bg-muted text-muted-foreground',
    danger: 'bg-destructive/10 text-destructive',
  },
  terminal: {
    neutral: 'bg-zinc-900 text-zinc-300',
    danger: 'bg-red-950/60 text-red-400',
  },
} as const;

/**
 * 기다림이 끝나지 않는 자리(오프라인 · 응답 없음 · 조회 실패)를 끝내는 패널. 원인을 제목으로,
 * 다음 행동을 설명과 단추로 보인다. 목록이 빈 상태는 `tables/EmptyState` 가 맡는다.
 */
export default function StatePanel({
  icon,
  title,
  description,
  action,
  tone = 'neutral',
  surface = 'card',
  size = 'default',
  className,
}: StatePanelProps) {
  const terminal = surface === 'terminal';
  const compact = size === 'compact';
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        // 가운데 맞춘 짧은 글이라 음절 단위로 끊기면 "합니 / 다" 처럼 한 글자가 홀로 남는다.
        'flex flex-col items-center justify-center text-center break-keep',
        // 터미널은 고정폭 글꼴을 물려주므로 단추까지 본문 글꼴로 되돌린다.
        terminal
          ? 'h-full px-6 py-8 font-sans'
          : compact
            ? 'rounded-md border border-dashed border-foreground/15 bg-card px-4 py-6'
            : 'rounded-md border border-dashed border-foreground/15 bg-card px-6 py-10',
        className
      )}
    >
      {icon && (
        <div
          aria-hidden="true"
          className={cn(
            compact
              ? 'mb-2.5 flex size-9 items-center justify-center rounded-lg [&_svg]:size-[18px]'
              : 'mb-3 flex size-11 items-center justify-center rounded-[10px] [&_svg]:size-[22px]',
            ICON_TONE[surface][tone]
          )}
        >
          {icon}
        </div>
      )}
      <p
        className={cn(
          compact ? 'text-sm font-semibold' : 'text-[15px] font-semibold',
          terminal ? 'text-zinc-50' : 'text-foreground'
        )}
      >
        {title}
      </p>
      {description && (
        <p
          className={cn(
            'mt-1 max-w-[380px] text-[13px] leading-[1.55]',
            terminal ? 'text-zinc-400' : 'text-muted-foreground'
          )}
        >
          {description}
        </p>
      )}
      {action && <div className={compact ? 'mt-3' : 'mt-3.5'}>{action}</div>}
    </div>
  );
}
