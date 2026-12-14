import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/useTwinI18n';
import BusyRegion from '@/ui/BusyRegion';
import LinesSkeleton from '@/ui/LinesSkeleton';

export interface EditorSkeletonProps {
  /** 오른쪽 사이드바 자리의 폭(px). 씬이 오면 같은 폭의 사이드바가 들어간다. */
  sidebarWidth: number;
}

/**
 * 씬을 받는 동안의 편집기 본문(제목 줄 아래). 편집기의 틀만 골격으로 — 에셋 목록 · 캔버스 · 오브젝트 목록 자리.
 * 씬이 오면 같은 자리에 실제 편집기가 들어간다.
 */
export default function EditorSkeleton({sidebarWidth}: EditorSkeletonProps) {
  const {t} = useTranslation(twinNs);
  return (
    <div className="relative min-h-0 flex-1">
      <BusyRegion label={t('common.loading')} className="absolute inset-0 flex">
        <div className="hidden w-64 shrink-0 border-r p-3 lg:block">
          <LinesSkeleton lines={8} lineClassName="h-4" className="space-y-3" />
        </div>
        <div
          data-testid="twin-editor-skeleton"
          className="skeleton-shimmer-faint min-w-0 flex-1"
        />
        <div
          style={{width: sidebarWidth}}
          className="hidden shrink-0 border-l bg-sidebar p-3 xl:block"
        >
          <LinesSkeleton lines={6} lineClassName="h-4" className="space-y-3" />
        </div>
      </BusyRegion>
    </div>
  );
}
