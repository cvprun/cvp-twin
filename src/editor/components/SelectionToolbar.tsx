import {
  AlignHorizontalJustifyCenter,
  AlignVerticalJustifyCenter,
  ArrowDownToLine,
  Copy,
  Trash2,
} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import ToolButton from '@/editor/components/ToolButton';
import {twinNs} from '@/i18n/useTwinI18n';
import {cn} from '@/ui/cn';
import {TooltipProvider} from '@/ui/tooltip';

export interface SelectionToolbarProps {
  /** 각 처리기가 없으면 그 단추가 없다. */
  onDuplicate?: () => void;
  onDropToFloor?: () => void;
  /** 고른 것을 기준 노드(마지막에 고른 것)의 X(`0`) · Z(`2`)에 맞춘다. */
  onAlign?: (axis: 0 | 2) => void;
  onDelete?: () => void;
  className?: string;
}

/**
 * 선택 도구 막대 — 복제 · 바닥에 앉히기 · 정렬 · 삭제. 고른 것에 하는 일만 든다(씬에 하는 일은 `SceneToolbar`).
 * 자리는 잡지 않는다(본문이 캔버스 왼쪽 아래에 씬 도구 막대와 함께 놓는다).
 */
export default function SelectionToolbar({
  onDuplicate,
  onDropToFloor,
  onAlign,
  onDelete,
  className,
}: SelectionToolbarProps) {
  const {t} = useTranslation(twinNs);
  return (
    <TooltipProvider delayDuration={300}>
      <div
        role="toolbar"
        aria-label={t('editor.selectionTools')}
        className={cn(
          'flex items-center gap-1 rounded-lg border bg-background/95 p-1 shadow-sm backdrop-blur',
          className
        )}
      >
        {onDuplicate && (
          <ToolButton label={t('editor.duplicate')} icon={Copy} onClick={onDuplicate} />
        )}
        {onDropToFloor && (
          <ToolButton
            label={t('editor.dropToFloor')}
            icon={ArrowDownToLine}
            onClick={onDropToFloor}
          />
        )}
        {onAlign && (
          <>
            <ToolButton
              label={t('editor.alignX')}
              icon={AlignVerticalJustifyCenter}
              onClick={() => onAlign(0)}
            />
            <ToolButton
              label={t('editor.alignZ')}
              icon={AlignHorizontalJustifyCenter}
              onClick={() => onAlign(2)}
            />
          </>
        )}
        {onDelete && (
          <ToolButton
            label={t('editor.delete')}
            icon={Trash2}
            className="text-destructive"
            onClick={onDelete}
          />
        )}
      </div>
    </TooltipProvider>
  );
}
