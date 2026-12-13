import {useMemo} from 'react';

import {useHostFunctions} from '@/host/hooks';
import {screenMediaPlan, type TwinScreenMedia} from '@/lib/twin/screen-media';
import type {TwinBindingKind} from '@/types/twin';

/**
 * 씬의 `screen_image` 바인딩을 캔버스가 받는 노드별 이미지로 푼다. 뷰어와 편집기가 같은 훅을 쓴다 — 편집기에서
 * 이미지를 고르면 그 자리에서 화면에 보여야 어느 패널에 무엇을 걸었는지 확인할 수 있다. 주소는 host 의
 * `screenImages.imageUrl` 이 정한다(묶음이 없거나 주소가 `null` 이면 그 화면은 꺼진 채다). 지워진 이미지는 캔버스가
 * 읽지 못해 꺼진 채 남는다.
 */
export function useTwinScreenMedia(
  bindings: readonly {
    nodeId: string;
    slot: string;
    kind: TwinBindingKind;
    target: unknown;
  }[]
): Readonly<Record<string, TwinScreenMedia>> | undefined {
  const {screenImageUrl} = useHostFunctions();
  return useMemo(() => {
    const plan = screenMediaPlan(bindings);
    if (!screenImageUrl || Object.keys(plan).length === 0) {
      return undefined;
    }
    const out: Record<string, TwinScreenMedia> = {};
    for (const [nodeId, imageId] of Object.entries(plan)) {
      const url = screenImageUrl(imageId);
      if (url) {
        out[nodeId] = {imageId, url};
      }
    }
    return Object.keys(out).length > 0 ? out : undefined;
  }, [screenImageUrl, bindings]);
}
