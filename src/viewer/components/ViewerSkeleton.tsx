import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/useTwinI18n';
import BusyRegion from '@/ui/BusyRegion';
import ShimmerBlock from '@/ui/ShimmerBlock';

/**
 * 씬을 받는 동안의 뷰어 본문(제목 줄 아래). 캔버스 자리는 옅은 빛 상자 하나, 보기 메뉴 자리만 골격이다. 가짜 씬을
 * 그리지 않는다.
 */
export default function ViewerSkeleton() {
  const {t} = useTranslation(twinNs);
  return (
    <div className="flex min-h-0 flex-1 flex-col *:flex *:min-h-0 *:flex-1 *:flex-col">
      <BusyRegion label={t('common.loading')} className="relative min-h-0 flex-1">
        <div
          data-testid="twin-scene-skeleton"
          className="skeleton-shimmer-faint absolute inset-0"
        />
        <div className="absolute right-3 top-3 flex gap-2">
          <ShimmerBlock className="h-8 w-20 rounded-md" />
          <ShimmerBlock className="h-8 w-24 rounded-md" delayMs={100} />
        </div>
      </BusyRegion>
    </div>
  );
}
