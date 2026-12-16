import type {ReactNode} from 'react';

import EditorHeaderActions from '@/editor/components/EditorHeaderActions';
import EditorSkeleton from '@/editor/components/EditorSkeleton';
import TwinSceneEditorBody from '@/editor/components/TwinSceneEditorBody';
import {
  useTwinSceneEditorScreen,
  type TwinSceneEditorScreenOptions,
} from '@/editor/useTwinSceneEditorScreen';
import SceneHeader from '@/scene/SceneHeader';
import ScenePhaseFrame from '@/scene/ScenePhaseFrame';
import {cn} from '@/ui/cn';

export interface TwinSceneEditorProps extends TwinSceneEditorScreenOptions {
  /** 편집할 씬. host 의 `useScene` 이 읽는다. */
  sceneId: string;
  /** 제목 줄의 앞(빵부스러기 · 뒤로 가기 등 host 의 것). */
  headerStart?: ReactNode;
  /** 제목 줄의 끝(설정 단추 등 host 의 것). */
  headerEnd?: ReactNode;
  className?: string;
}

/**
 * 트윈 씬 편집기. 저작과 런타임을 갈라 둔 쪽의 "저작" 절반이다 — 현장에서 화면을 켜 두는 뷰어(`TwinViewer`)가 편집
 * 도구 전체를 내려받을 이유가 없다.
 *
 * 조립은 화면 훅(`useTwinSceneEditorScreen`)이 하고 제목 줄 아래는 본문(`TwinSceneEditorBody`)이 그린다. 이
 * 컴포넌트는 그 둘에 제목 줄(`SceneHeader`)과 씬을 받기 전의 틀(`ScenePhaseFrame`)을 두른 것이다. 틀을 자기 것으로
 * 그리는 화면은 화면 훅과 본문을 직접 쓴다.
 *
 * `editor` 를 주지 않으면 마운트마다 자기 세션을 만들고, 언마운트하면 세션도 함께 사라진다. 그래서 한 페이지에
 * 편집기를 여럿 그릴 수 있다(단축키는 하나만 켠다).
 */
export default function TwinSceneEditor({
  sceneId,
  headerStart,
  headerEnd,
  className,
  ...options
}: TwinSceneEditorProps) {
  const screen = useTwinSceneEditorScreen(sceneId, options);

  if (screen.phase !== 'ready' || !screen.scene) {
    return (
      <ScenePhaseFrame
        phase={screen.phase}
        skeleton={<EditorSkeleton {...screen.skeleton} />}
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
        actions={<EditorHeaderActions {...screen.header} />}
      />
      <TwinSceneEditorBody {...screen.body} />
    </div>
  );
}
