import {useCallback, useState} from 'react';

import {useTwinEditorState, type TwinEditor} from '@/editor/hooks/useTwinEditor';
import {useWallDrawing} from '@/editor/hooks/useWallDrawing';
import type {Vec3} from '@/lib/modeler/types';

export interface WallDrawingTool {
  /** 그리는 중이다(캔버스의 `drawMode`). */
  drawing: boolean;
  start: () => void;
  /** 그리기를 끝낸다 — 모드를 끄고 줄기와 고스트를 함께 지운다. 이미 선 벽은 남는다. */
  stop: () => void;
  /** 도구 막대의 단추(`SelectionToolbar` 의 `onDrawingChange`). 참이면 `start`, 거짓이면 `stop` 이다. */
  onDrawingChange: (drawing: boolean) => void;
  /** Esc. 그리는 중일 때만 끝내고 `true` 다 — 아니면 다이얼로그가 함께 닫혀 한 번의 Esc 로 둘을 잃는다. */
  escape: () => boolean;
  /** 그리는 벽의 높이(m). */
  height: number;
  onHeightChange: (height: number) => void;
  /** 그리는 벽의 두께(m). */
  thickness: number;
  onThicknessChange: (thickness: number) => void;
  /** 커서가 지금 가리키는 바닥 점. 고스트 벽의 끝이다. */
  cursor: Vec3 | null;
  /** 캔버스의 `drawPreview`. 시작점을 찍었고 커서가 있을 때만 있다. */
  preview: {from: Vec3; to: Vec3; thickness: number} | null;
  /** 캔버스의 `onDrawPick`. 두 점마다 벽 하나를 세션에 더한다(되돌리기 한 칸). */
  pick: (point: Vec3, modifiers: {shiftKey: boolean}) => void;
}

/** 탑뷰 벽 그리기 도구. `useWallDrawing`(클릭 둘이 벽 하나) 에 모드 · 치수 · 커서를 더해 세션에 잇는다. */
export function useWallDrawingTool(editor: TwinEditor): WallDrawingTool {
  const snap = useTwinEditorState(editor, state => state.snap);
  const [drawing, setDrawing] = useState(false);
  const [height, setHeight] = useState(3);
  const [thickness, setThickness] = useState(0.15);
  const [cursor, setCursor] = useState<Vec3 | null>(null);

  const {actions} = editor;
  const wallDrawing = useWallDrawing({
    height,
    thickness,
    snap,
    onWall: node => actions.addNodes([node]),
  });

  const stop = useCallback(() => {
    setDrawing(false);
    setCursor(null);
    wallDrawing.cancel();
  }, [wallDrawing]);

  return {
    drawing,
    start: () => setDrawing(true),
    stop,
    onDrawingChange: next => (next ? setDrawing(true) : stop()),
    escape: () => {
      if (!drawing) {
        return false;
      }
      stop();
      return true;
    },
    height,
    onHeightChange: setHeight,
    thickness,
    onThicknessChange: setThickness,
    cursor,
    preview:
      drawing && wallDrawing.last && cursor
        ? {from: wallDrawing.last, to: cursor, thickness}
        : null,
    pick: (point, modifiers) => {
      wallDrawing.pick(point, modifiers);
      setCursor(point);
    },
  };
}
