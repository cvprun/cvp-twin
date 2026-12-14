import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/useTwinI18n';
import NumberInput from '@/ui/NumberInput';

export interface WallDrawingBarProps {
  /** 그리는 벽의 높이(m). */
  height: number;
  onHeightChange: (height: number) => void;
  /** 그리는 벽의 두께(m). */
  thickness: number;
  onThicknessChange: (thickness: number) => void;
  /** 깔린 평면도 이미지의 폭(m). 없으면(깔지 않았다) 그 칸이 없다. */
  underlayWidth?: number;
  onUnderlayWidthChange?: (width: number) => void;
}

/** 칸의 글을 양수로 읽는다. 비었거나 0 이하면 `null` 이다(그 입력은 버린다). */
function positive(raw: string): number | null {
  const next = Number(raw);
  return Number.isFinite(next) && next > 0 ? next : null;
}

/**
 * 벽을 그리는 중에만 나오는 설정(캔버스 아래 가운데). 항상 두면 툴바가 늘 붐빈다. 양수가 아닌 입력은 알리지
 * 않는다.
 */
export default function WallDrawingBar({
  height,
  onHeightChange,
  thickness,
  onThicknessChange,
  underlayWidth,
  onUnderlayWidthChange,
}: WallDrawingBarProps) {
  const {t} = useTranslation(twinNs);
  return (
    <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-lg border bg-background/95 px-3 py-1.5 text-xs shadow-sm backdrop-blur">
      <label className="flex items-center gap-1.5">
        {t('editor.wallHeight')}
        <NumberInput
          spinnerSize="sm"
          className="w-20"
          step={0.1}
          value={height}
          aria-label={t('editor.wallHeight')}
          onChange={event => {
            const next = positive(event.target.value);
            if (next !== null) {
              onHeightChange(next);
            }
          }}
        />
      </label>
      <label className="flex items-center gap-1.5">
        {t('editor.wallThickness')}
        <NumberInput
          spinnerSize="sm"
          className="w-20"
          step={0.01}
          value={thickness}
          aria-label={t('editor.wallThickness')}
          onChange={event => {
            const next = positive(event.target.value);
            if (next !== null) {
              onThicknessChange(next);
            }
          }}
        />
      </label>
      {underlayWidth !== undefined && (
        <label className="flex items-center gap-1.5">
          {t('editor.underlayWidth')}
          <NumberInput
            spinnerSize="sm"
            className="w-20"
            step={0.5}
            value={underlayWidth}
            aria-label={t('editor.underlayWidth')}
            onChange={event => {
              const next = positive(event.target.value);
              if (next !== null) {
                // 폭만 받고 세로는 비율로 따라간다 — 두 칸을 따로
                // 맞추게 하면 평면도가 늘어난 채로 남는다.
                onUnderlayWidthChange?.(next);
              }
            }}
          />
        </label>
      )}
    </div>
  );
}
