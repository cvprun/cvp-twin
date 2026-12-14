import {
  AlignHorizontalJustifyCenter,
  AlignVerticalJustifyCenter,
  ArrowDownToLine,
  Copy,
  ImageIcon,
  PenLine,
  Ruler,
  Trash2,
} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import ToolButton from '@/editor/components/ToolButton';
import {twinNs} from '@/i18n/useTwinI18n';
import {TooltipProvider} from '@/ui/tooltip';

export interface SelectionToolbarProps {
  /** 각 처리기가 없으면 그 단추가 없다. */
  onDuplicate?: () => void;
  onDropToFloor?: () => void;
  /** 고른 것을 기준 노드(마지막에 고른 것)의 X(`0`) · Z(`2`)에 맞춘다. */
  onAlign?: (axis: 0 | 2) => void;
  onDelete?: () => void;
  /** 도면(DXF) 가져오기를 연다. */
  onImportDxf?: () => void;
  /** 벽 그리기 중이다(단추가 눌린 상태). */
  drawing?: boolean;
  /** 벽 그리기 단추가 `!drawing` 으로 부른다. */
  onDrawingChange?: (drawing: boolean) => void;
  /** 평면도 이미지가 깔려 있다(단추가 눌린 상태). */
  underlayActive?: boolean;
  /** 평면도 이미지 단추. 깔려 있으면 걷고, 아니면 고르게 한다. */
  onUnderlayToggle?: () => void;
}

/** 캔버스 왼쪽 아래의 선택 도구 막대 — 복제 · 바닥에 앉히기 · 정렬 · 삭제 | 도면 가져오기 · 벽 그리기 · 평면도. */
export default function SelectionToolbar({
  onDuplicate,
  onDropToFloor,
  onAlign,
  onDelete,
  onImportDxf,
  drawing = false,
  onDrawingChange,
  underlayActive = false,
  onUnderlayToggle,
}: SelectionToolbarProps) {
  const {t} = useTranslation(twinNs);
  return (
    <TooltipProvider delayDuration={300}>
      <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-lg border bg-background/95 p-1 shadow-sm backdrop-blur">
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
        <span className="mx-1 h-5 w-px bg-border" />
        {/* 도면 가져오기는 에셋 브라우저(< lg 에서 숨는다)가 아니라
            툴바에 둔다 — 도면 한 장이 씬 전체를 세우는 일이라, 배치
            도구와 같은 자리에 있는 편이 찾기 쉽다. */}
        {onImportDxf && (
          <ToolButton
            label={t('editor.importDxf')}
            icon={Ruler}
            onClick={onImportDxf}
          />
        )}
        {onDrawingChange && (
          <ToolButton
            label={t('editor.drawWall')}
            icon={PenLine}
            pressed={drawing}
            onClick={() => onDrawingChange(!drawing)}
          />
        )}
        {onUnderlayToggle && (
          <ToolButton
            label={t('editor.underlay')}
            icon={ImageIcon}
            pressed={underlayActive}
            onClick={onUnderlayToggle}
          />
        )}
      </div>
    </TooltipProvider>
  );
}
