import {
  Magnet,
  Move3d,
  Redo2,
  RotateCw,
  Scaling,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import ToolButton from '@/editor/components/ToolButton';
import {twinNs} from '@/i18n/useTwinI18n';
import type {TransformMode} from '@/lib/modeler/types';
import {TooltipProvider} from '@/ui/tooltip';

export interface TransformToolbarProps {
  /** 짐벌의 변형 모드. */
  mode: TransformMode;
  onModeChange: (mode: TransformMode) => void;
  snap: boolean;
  /** 스냅 단추가 `!snap` 으로 부른다. */
  onSnapChange: (snap: boolean) => void;
  onUndo: () => void;
  onRedo: () => void;
}

const TRANSFORM_MODES: {mode: TransformMode; icon: LucideIcon; labelKey: string}[] = [
  {mode: 'translate', icon: Move3d, labelKey: 'editor.move'},
  {mode: 'rotate', icon: RotateCw, labelKey: 'editor.rotate'},
  {mode: 'scale', icon: Scaling, labelKey: 'editor.scaleTool'},
];

/** 캔버스 왼쪽 위의 도구 막대 — 변형 모드(이동 · 회전 · 크기) · 스냅 · 실행 취소 · 다시 실행. */
export default function TransformToolbar({
  mode: current,
  onModeChange,
  snap,
  onSnapChange,
  onUndo,
  onRedo,
}: TransformToolbarProps) {
  const {t} = useTranslation(twinNs);
  return (
    <TooltipProvider delayDuration={300}>
      <div className="absolute left-3 top-3 flex items-center gap-1 rounded-lg border bg-background/95 p-1 shadow-sm backdrop-blur">
        {TRANSFORM_MODES.map(({mode, icon, labelKey}) => (
          <ToolButton
            key={mode}
            label={t(labelKey as never)}
            icon={icon}
            side="bottom"
            pressed={current === mode}
            onClick={() => onModeChange(mode)}
          />
        ))}
        <span className="mx-1 h-5 w-px bg-border" />
        <ToolButton
          label={t('editor.snap')}
          icon={Magnet}
          side="bottom"
          pressed={snap}
          onClick={() => onSnapChange(!snap)}
        />
        <span className="mx-1 h-5 w-px bg-border" />
        <ToolButton
          label={t('editor.undo')}
          icon={Undo2}
          side="bottom"
          onClick={onUndo}
        />
        <ToolButton
          label={t('editor.redo')}
          icon={Redo2}
          side="bottom"
          onClick={onRedo}
        />
      </div>
    </TooltipProvider>
  );
}
