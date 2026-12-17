import {ImageIcon, PenLine, Ruler} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import ToolButton from '@/editor/components/ToolButton';
import {twinNs} from '@/i18n/useTwinI18n';
import {cn} from '@/ui/cn';
import {TooltipProvider} from '@/ui/tooltip';

export interface SceneToolbarProps {
  /** 도면(DXF) 가져오기를 연다. 각 처리기가 없으면 그 단추가 없다. */
  onImportDxf?: () => void;
  /** 벽 그리기 중이다(단추가 눌린 상태). */
  drawing?: boolean;
  /** 벽 그리기 단추가 `!drawing` 으로 부른다. */
  onDrawingChange?: (drawing: boolean) => void;
  /** 평면도 이미지가 깔려 있다(단추가 눌린 상태). */
  underlayActive?: boolean;
  /** 평면도 이미지 단추. 깔려 있으면 걷고, 아니면 고르게 한다. */
  onUnderlayToggle?: () => void;
  className?: string;
}

/**
 * 씬 도구 막대 — 도면 가져오기 · 벽 그리기 · 평면도. 고른 것과 상관없이 씬에 하는 일이라 빈 씬에서도 쓴다. 자리는
 * 잡지 않는다(본문이 캔버스 왼쪽 아래에 선택 도구 막대와 함께 놓는다).
 */
export default function SceneToolbar({
  onImportDxf,
  drawing = false,
  onDrawingChange,
  underlayActive = false,
  onUnderlayToggle,
  className,
}: SceneToolbarProps) {
  const {t} = useTranslation(twinNs);
  return (
    <TooltipProvider delayDuration={300}>
      <div
        role="toolbar"
        aria-label={t('editor.sceneTools')}
        className={cn(
          'flex items-center gap-1 rounded-lg border bg-background/95 p-1 shadow-sm backdrop-blur',
          className
        )}
      >
        {/* 도면 가져오기는 에셋 브라우저(< lg 에서 숨는다)가 아니라 도구 막대에 둔다 — 도면 한 장이 씬 전체를 세우는
            일이라, 배치 도구와 같은 자리에 있는 편이 찾기 쉽다. */}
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
