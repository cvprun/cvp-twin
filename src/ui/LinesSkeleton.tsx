import ShimmerBlock from '@/ui/ShimmerBlock';
import {cn} from '@/ui/cn';

interface LinesSkeletonProps {
  /** 줄 수. */
  lines?: number;
  /** 줄 폭(Tailwind 폭 클래스)을 차례로 돌려 쓴다 — 같은 줄이 되풀이되어 보이지 않게. */
  widths?: readonly string[];
  /** 막대 높이 클래스. 기본 `h-3`(본문 한 줄). */
  lineClassName?: string;
  /** `terminal` — 로그 터미널(#09090b) 위. */
  tone?: 'surface' | 'terminal';
  className?: string;
}

const DEFAULT_WIDTHS = ['w-full', 'w-11/12', 'w-3/4'] as const;

/** 줄마다 빛이 지나가는 때를 늦춘다(ms). */
const STAGGER_MS = 100;

/**
 * 글 · 짧은 목록 한 덩어리의 골격 — 카드 본문, 대화상자 본문, 편집기 사이드 패널.
 * 무엇을 기다리는지는 둘레의 `BusyRegion` 이 알린다.
 */
export default function LinesSkeleton({
  lines = 3,
  widths = DEFAULT_WIDTHS,
  lineClassName = 'h-3',
  tone = 'surface',
  className,
}: LinesSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      data-testid="lines-skeleton"
      className={cn('space-y-2.5', className)}
    >
      {Array.from({length: lines}, (_unused, index) => (
        <ShimmerBlock
          key={index}
          tone={tone}
          className={cn('max-w-full', lineClassName, widths[index % widths.length])}
          delayMs={index * STAGGER_MS}
        />
      ))}
    </div>
  );
}
