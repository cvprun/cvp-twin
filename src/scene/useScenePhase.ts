import {useScene} from '@/host/hooks';
import {resolveQueryPhase, type QueryViewPhase} from '@/lib/view-phase';
import type {TwinSceneDetail} from '@/types/twin';

export interface ScenePhase {
  /** 씬 받기의 단계. 받아 둔 씬이 있으면 다시 받기가 실패해도 `ready` 다. */
  phase: QueryViewPhase;
  /** 받은 씬. `null` 이면 조회는 끝났는데 씬이 없다(지워졌거나 볼 수 없다). */
  scene: TwinSceneDetail | null | undefined;
  /** 씬을 다시 받는다(받기 실패 뒤). */
  retry: () => void;
  /** 씬을 다시 받고 받은 씬을 돌려준다(충돌 뒤 다시 불러오기). */
  reload: () => Promise<TwinSceneDetail | null | undefined>;
}

/**
 * host 에서 씬 하나를 받고 그 단계를 정한다(편집기 · 뷰어 공용). 받기 전 · 실패는 "없는 씬" 이 아니다 — 성공한
 * `null` 만 없음이다. 화면은 `ScenePhaseFrame` 으로 단계를 그린다.
 */
export function useScenePhase(sceneId: string): ScenePhase {
  const query = useScene(sceneId);
  const {data: scene} = query;
  return {
    phase: resolveQueryPhase({
      isLoading: query.isLoading,
      isError: query.isError,
      hasData: scene !== undefined,
    }),
    scene,
    retry: () => void query.refetch(),
    reload: async () => (await query.refetch()).data,
  };
}
