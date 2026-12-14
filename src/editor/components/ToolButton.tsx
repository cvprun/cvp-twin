import type {LucideIcon} from 'lucide-react';

import {Button} from '@/ui/button';
import {cn} from '@/ui/cn';
import {Tooltip, TooltipContent, TooltipTrigger} from '@/ui/tooltip';

export interface ToolButtonProps {
  label: string;
  icon: LucideIcon;
  /** 누르면 부른다(이벤트를 넘기지 않는다). */
  onClick: () => void;
  /** 눌린 상태를 보이는 토글이면 준다. 생략하면 누름 상태가 없는 실행 버튼이다. */
  pressed?: boolean;
  /** 툴팁이 붙는 쪽. 캔버스 위쪽 도구 막대는 아래로 펴야 화면 밖으로 나가지 않는다. */
  side?: 'top' | 'bottom';
  className?: string;
}

/**
 * 캔버스 위 도구 버튼 하나. 도구 막대(`TransformToolbar` · `SelectionToolbar`)가 함께 쓴다. 툴팁 Provider 는 도구
 * 막대가 든다.
 *
 * 아이콘만 있는 버튼이라 이름을 툴팁과 aria-label 로만 말한다. 둘을 한 인자로 받는
 * 이유는, 갈라 두면 한쪽만 고쳐 **화면과 스크린 리더가 서로 다른 말을 하는** 상태가
 * 조용히 생기기 때문이다.
 */
export default function ToolButton({
  label,
  icon: Icon,
  onClick,
  pressed,
  side = 'top',
  className,
}: ToolButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant={pressed ? 'default' : 'ghost'}
          size="icon"
          className={cn('h-8 w-8', className)}
          aria-label={label}
          aria-pressed={pressed}
          onClick={() => onClick()}
        >
          <Icon className="h-4 w-4" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}
