import {MousePointerClick} from 'lucide-react';
import {useTranslation} from 'react-i18next';

import {Button} from '@/ui/button';
import {cn} from '@/ui/cn';
import {twinNs} from '@/i18n/useTwinI18n';

export interface TwinImmersiveOverlayProps {
  /** `start`: 아직 포인터 락 전(카드 전체가 클릭 영역). `paused`: Esc 로 락이 풀림. */
  phase: 'start' | 'paused';
  /** 락을 (다시) 청한다. 사용자 제스처 핸들러 안에서 불린다. */
  onResume: () => void;
  onLeave: () => void;
  className?: string;
}

/**
 * 데스크톱 1인칭의 안내 오버레이.
 *
 * 포인터 락은 제스처 안에서만 잡히고, 메뉴 클릭은 드롭다운이 닫히며 포커스가 흔들려
 * 그 자리에서 청하기 어렵다. "클릭해서 시작" 은 게임의 관례라 설명이 필요 없다.
 */
export default function TwinImmersiveOverlay({
  phase,
  onResume,
  onLeave,
  className,
}: TwinImmersiveOverlayProps) {
  const {t} = useTranslation(twinNs);

  return (
    <div
      className={cn(
        'absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-[2px]',
        className
      )}
      data-testid="twin-immersive-overlay"
    >
      {phase === 'start' ? (
        <button
          type="button"
          className="flex max-w-sm flex-col items-center gap-3 rounded-xl border bg-background/95 px-8 py-6 text-center shadow-lg"
          onClick={onResume}
        >
          <MousePointerClick className="h-8 w-8 text-sky-500" />
          <span className="text-base font-semibold">
            {t('immersive.overlay.title')}
          </span>
          <span className="text-sm text-muted-foreground">
            {t('immersive.overlay.start')}
          </span>
          <span className="text-xs text-muted-foreground">
            {t('immersive.overlay.keys')}
          </span>
        </button>
      ) : (
        <div className="flex max-w-sm flex-col items-center gap-3 rounded-xl border bg-background/95 px-8 py-6 text-center shadow-lg">
          <span className="text-base font-semibold">
            {t('immersive.overlay.paused')}
          </span>
          <span className="text-xs text-muted-foreground">
            {t('immersive.overlay.keys')}
          </span>
          <div className="mt-1 flex gap-2">
            <Button onClick={onResume}>{t('immersive.overlay.resume')}</Button>
            <Button variant="outline" onClick={onLeave}>
              {t('immersive.overlay.leave')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
