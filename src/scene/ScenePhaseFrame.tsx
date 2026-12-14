import type {ReactNode} from 'react';

import {useTranslation} from 'react-i18next';

import {twinNs} from '@/i18n/useTwinI18n';
import type {QueryViewPhase} from '@/lib/view-phase';
import SceneHeader from '@/scene/SceneHeader';
import {cn} from '@/ui/cn';
import LoadErrorPanel from '@/ui/LoadErrorPanel';

export interface ScenePhaseFrameProps {
  /**
   * 씬 받기의 단계(`useScenePhase`). `loading` 이면 골격, `failed` 면 원인 패널을 그린다. `ready` 로 그리면 조회는
   * 끝났는데 씬이 없다는 뜻이다(지워졌거나 볼 수 없다). 씬이 있으면 이 틀 대신 화면을 그린다.
   */
  phase: QueryViewPhase;
  /** 받는 동안 제목 줄 아래에 둘 화면의 골격(`EditorSkeleton` · `ViewerSkeleton`). */
  skeleton: ReactNode;
  /** 받기에 실패했을 때 다시 받는다. */
  onRetry?: () => void;
  /** 제목 줄의 앞(host 의 것). */
  headerStart?: ReactNode;
  /** 제목 줄의 끝(host 의 것). */
  headerEnd?: ReactNode;
  className?: string;
}

/**
 * 씬이 아직 없는 동안의 화면(편집기 · 뷰어 공용) — 받는 중(골격) · 받지 못함(다시 시도) · 없는 씬(찾을 수 없음).
 * 받는 중의 제목 줄은 이름 자리에 골격을 두고, 실패 · 없음은 이름을 비운다.
 */
export default function ScenePhaseFrame({
  phase,
  skeleton,
  onRetry,
  headerStart,
  headerEnd,
  className,
}: ScenePhaseFrameProps) {
  const {t} = useTranslation(twinNs);
  return (
    <div className={cn('flex h-full min-h-0 flex-col bg-background', className)}>
      <SceneHeader
        start={headerStart}
        title={phase === 'loading' ? undefined : ''}
        end={headerEnd}
      />
      {phase === 'loading' ? (
        skeleton
      ) : phase === 'failed' ? (
        <div className="p-6">
          <LoadErrorPanel onRetry={onRetry} />
        </div>
      ) : (
        <div className="p-10 text-center text-sm text-muted-foreground">
          {t('editor.notFound')}
        </div>
      )}
    </div>
  );
}
