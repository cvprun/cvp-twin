import type {ReactNode} from 'react';

import SceneHeader from '@/scene/SceneHeader';
import ScenePhaseFrame from '@/scene/ScenePhaseFrame';
import {cn} from '@/ui/cn';
import TwinViewerBody from '@/viewer/components/TwinViewerBody';
import ViewerHeaderActions from '@/viewer/components/ViewerHeaderActions';
import ViewerSkeleton from '@/viewer/components/ViewerSkeleton';
import {
  useTwinViewerScreen,
  type TwinViewerScreenOptions,
} from '@/viewer/useTwinViewerScreen';

export interface TwinViewerProps extends TwinViewerScreenOptions {
  /** 그릴 씬. host 의 `useScene` 이 읽는다. */
  sceneId: string;
  /** 제목 줄의 앞(빵부스러기 · 뒤로 가기 등 host 의 것). */
  headerStart?: ReactNode;
  /** 제목 줄의 끝(설정 단추 등 host 의 것). */
  headerEnd?: ReactNode;
  className?: string;
}

/**
 * 트윈 씬 뷰어 — 실시간(서버의 채널 값) · 되감기 · What-if.
 *
 * 에디터를 재사용하지 않는다. 현장에서 하루 종일 켜 두는 화면이 배치 도구
 * 전체를 내려받을 이유가 없고, 편집 짐벌이 붙어 있으면 지나가던 사람이 설비를
 * 끌어 옮길 수 있다.
 *
 * 조립은 `useTwinViewerScreen` 이 하고 본문은 `TwinViewerBody` 가 그린다. 이 컴포넌트는 거기에 제목 줄
 * (`SceneHeader`)과 씬을 받기 전의 틀(`ScenePhaseFrame`)을 두른 것이다. 제목 줄이나 틀을 자기 것으로 그리는 화면은
 * 그 둘을 직접 쓴다. 시나리오 · 녹화 묶음이 없으면 그 단추를 그리지 않는다.
 */
export default function TwinViewer({
  sceneId,
  headerStart,
  headerEnd,
  className,
  ...options
}: TwinViewerProps) {
  const screen = useTwinViewerScreen(sceneId, options);

  if (screen.phase !== 'ready' || !screen.scene) {
    return (
      <ScenePhaseFrame
        phase={screen.phase}
        skeleton={<ViewerSkeleton />}
        onRetry={screen.retry}
        headerStart={headerStart}
        headerEnd={headerEnd}
        className={className}
      />
    );
  }

  return (
    // 받은 영역을 채운다. 부모가 높이를 준다.
    <div className={cn('flex h-full min-h-0 flex-col bg-background', className)}>
      <SceneHeader
        start={headerStart}
        title={screen.scene.name}
        end={headerEnd}
        actions={<ViewerHeaderActions {...screen.header} />}
      />
      <TwinViewerBody {...screen.body} />
    </div>
  );
}
