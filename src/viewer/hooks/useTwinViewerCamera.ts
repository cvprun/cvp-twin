import {useCallback, useState, type RefObject} from 'react';

import type {TwinViewHotkeyHandlers} from '@/canvas/useTwinViewHotkeys';
import type {TwinNode} from '@/lib/twin/document';
import {nextCameraId} from '@/lib/twin/view-camera';
import type {PresetAxis} from '@/lib/twin/view-presets';

/** 캔버스 핸들의 시점 통로 중 뷰어가 쓰는 것(`TwinViewApi` 와 같은 꼴). */
export interface ViewerViewApi {
  preset: (view: PresetAxis, opposite?: boolean) => void;
  fit: (ids?: readonly string[]) => void;
}

/** 캔버스 핸들(`TwinCanvasHandle`) 중 뷰어의 보기가 쓰는 것. */
export interface ViewerCameraCanvasHandle {
  readonly view: ViewerViewApi | null;
}

export interface TwinViewerCamera {
  /** 시점으로 쓰는 카메라 노드. 그 노드가 씬에 없으면(문서가 바뀌었다) `null` 이다. */
  activeCameraId: string | null;
  setActiveCameraId: (id: string | null) => void;
  /** 축 프리셋. */
  preset: (view: PresetAxis, opposite: boolean) => void;
  /** 씬 전체에 맞춘다. */
  fit: () => void;
  /** 보기 단축키의 처리기(`useTwinViewHotkeys`). 거는 것은 화면이 한다 — 현장 몰입 중에는 끈다. */
  hotkeys: TwinViewHotkeyHandlers;
}

/**
 * 뷰어의 보기 — 활성 카메라 · 프리셋 · 맞춤. 활성 카메라는 페이지 상태다. 씬을 떠나면 사라지고 캔버스는 따라간다.
 * 프리셋 · 맞춤은 부를 때마다 캔버스의 `ref`(`canvasRef.current`)를 읽는다 — 캔버스가 서기 전에는 아무 일도 하지 않는다.
 */
export function useTwinViewerCamera(
  nodes: readonly TwinNode[],
  canvasRef: RefObject<ViewerCameraCanvasHandle | null>
): TwinViewerCamera {
  const [requestedCameraId, setActiveCameraId] = useState<string | null>(null);
  // 문서가 갈려 카메라가 사라지면 그 시점도 놓는다 — 파생값이라 효과 없이 즉시 null 이다.
  const activeCameraId =
    requestedCameraId && nodes.some(node => node.id === requestedCameraId)
      ? requestedCameraId
      : null;
  const preset = useCallback(
    (view: PresetAxis, opposite: boolean) => {
      canvasRef.current?.view?.preset(view, opposite);
    },
    [canvasRef]
  );
  const fit = useCallback(() => {
    canvasRef.current?.view?.fit();
  }, [canvasRef]);
  return {
    activeCameraId,
    setActiveCameraId,
    preset,
    fit,
    hotkeys: {
      preset,
      fit,
      nextCamera: () => setActiveCameraId(current => nextCameraId(nodes, current)),
      exitCamera: () => setActiveCameraId(null),
    },
  };
}
