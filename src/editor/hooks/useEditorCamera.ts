import {useCallback, useState, type RefObject} from 'react';

import {useTwinViewHotkeys} from '@/canvas/useTwinViewHotkeys';
import {useTwinEditorState, type TwinEditor} from '@/editor/hooks/useTwinEditor';
import type {Vec3} from '@/lib/modeler/types';
import {
  isSceneCameraNode,
  nextCameraId,
  nodeTransformFromCamera,
} from '@/lib/twin/view-camera';
import type {PresetAxis} from '@/lib/twin/view-presets';

/** 캔버스 핸들의 시점 통로(`TwinViewApi` 와 같은 꼴). */
export interface EditorViewApi {
  preset: (view: PresetAxis, opposite?: boolean) => void;
  fit: (ids?: readonly string[]) => void;
  currentView: () => {
    position: Vec3;
    quaternion: [number, number, number, number];
    fov: number;
  };
}

/** 캔버스 핸들(`TwinCanvasHandle`) 중 편집기의 보기가 쓰는 것. */
export interface EditorCameraCanvasHandle {
  readonly view: EditorViewApi | null;
}

export interface EditorCameraOptions {
  /** 캔버스의 `ref`. 부를 때마다 `current` 를 읽는다 — 캔버스가 서기 전 · 사라진 뒤에는 아무 일도 하지 않는다. */
  canvasRef: RefObject<EditorCameraCanvasHandle | null>;
  /** 쓸 수 있는 씬. 아니면 "시점을 카메라에 맞추기" 를 할 수 없다. */
  canAuthor: boolean;
  /** 보기 단축키(키패드 · Esc)를 `window` 에 건다. 기본은 켠다. */
  hotkeys?: boolean;
}

export interface EditorCamera {
  /** 시점으로 쓰는 카메라 노드. 그 노드가 씬에 없으면(지웠거나 되돌렸다) `null` 이다. */
  activeCameraId: string | null;
  setActiveCameraId: (id: string | null) => void;
  /** 축 프리셋. */
  preset: (view: PresetAxis, opposite: boolean) => void;
  /** `selection` 이면 고른 노드에, 아니면 전체에 맞춘다. */
  fit: (selection: boolean) => void;
  /**
   * 지금 시점을 고른 카메라에 맞춘다(Blender Ctrl+Alt+Numpad 0). 변형은 드래그와 같은 begin/commit 한 스텝이고,
   * 화각은 파라미터라 한 스텝 더 든다.
   */
  alignCameraToView: () => void;
  /** 마지막에 고른 노드가 잠기지 않은 카메라이고 쓸 수 있다. */
  canAlignCamera: boolean;
}

/**
 * 편집기의 보기 — 활성 카메라 · 프리셋 · 맞춤 · 시점을 카메라에 맞추기와 그 단축키. 활성 카메라는 세션 밖(화면
 * 상태)이다 — 되돌리기 기록과 얽히지 않는다.
 */
export function useEditorCamera(
  editor: TwinEditor,
  {canvasRef, canAuthor, hotkeys = true}: EditorCameraOptions
): EditorCamera {
  const {nodes, selectedIds} = useTwinEditorState(editor, state => ({
    nodes: state.nodes,
    selectedIds: state.selectedIds,
  }));
  const [requestedCameraId, setActiveCameraId] = useState<string | null>(null);
  // 활성 카메라를 지우면(또는 언두로 사라지면) 그 시점도 놓는다 — 파생값이라 효과 없이 즉시 null 이다.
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
  const fit = useCallback(
    (selection: boolean) => {
      const ids = selection ? editor.store.getState().selectedIds : undefined;
      canvasRef.current?.view?.fit(ids);
    },
    [canvasRef, editor]
  );

  const alignCameraToView = useCallback(() => {
    const api = canvasRef.current?.view;
    const state = editor.store.getState();
    const anchorId = state.selectedIds[state.selectedIds.length - 1];
    const node = state.nodes.find(item => item.id === anchorId);
    if (!api || !node || !isSceneCameraNode(node) || node.locked) {
      return;
    }
    const view = api.currentView();
    editor.actions.beginTransform();
    editor.actions.commitTransform(
      node.id,
      nodeTransformFromCamera(view.position, view.quaternion, node)
    );
    editor.actions.setNodeParams(node.id, {fov: Math.round(view.fov)});
  }, [canvasRef, editor]);
  const anchor = nodes.find(item => item.id === selectedIds[selectedIds.length - 1]);
  const canAlignCamera =
    canAuthor && Boolean(anchor && isSceneCameraNode(anchor) && !anchor.locked);

  useTwinViewHotkeys(hotkeys, {
    preset,
    fit: () => fit(false),
    nextCamera: () => setActiveCameraId(current => nextCameraId(nodes, current)),
    exitCamera: () => setActiveCameraId(null),
    alignCameraToView: canAlignCamera ? alignCameraToView : undefined,
  });

  return {
    activeCameraId,
    setActiveCameraId,
    preset,
    fit,
    alignCameraToView,
    canAlignCamera,
  };
}
