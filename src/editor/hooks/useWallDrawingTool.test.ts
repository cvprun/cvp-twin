import {act, renderHook} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import {createTwinEditor} from '@/editor/hooks/useTwinEditor';
import {useWallDrawingTool} from '@/editor/hooks/useWallDrawingTool';

function renderTool() {
  const editor = createTwinEditor();
  const view = renderHook(() => useWallDrawingTool(editor));
  return {...view, editor};
}

describe('useWallDrawingTool', () => {
  it('두 점마다 지금 높이 · 두께의 벽 하나를 세션에 더한다', () => {
    const {result, editor} = renderTool();
    act(() => result.current.start());
    act(() => result.current.onHeightChange(4));
    act(() => result.current.onThicknessChange(0.2));

    act(() => result.current.pick([0, 0, 0], {shiftKey: false}));
    act(() => result.current.pick([0, 0, 4], {shiftKey: false}));

    expect(editor.store.getState().nodes).toHaveLength(1);
    expect(editor.store.getState().nodes[0]).toMatchObject({
      position: [0, 0, 2],
      rotation: [0, -90, 0],
      source: {
        builderId: 'interior-wall',
        params: {length: 4, height: 4, thickness: 0.2},
      },
    });
  });

  it('시작점을 찍으면 커서까지 고스트 벽을 낸다', () => {
    const {result} = renderTool();
    act(() => result.current.start());
    expect(result.current.preview).toBeNull();

    act(() => result.current.pick([1, 0, 1], {shiftKey: false}));

    expect(result.current.cursor).toEqual([1, 0, 1]);
    expect(result.current.preview).toEqual({
      from: [1, 0, 1],
      to: [1, 0, 1],
      thickness: 0.15,
    });
  });

  it('Esc 는 그리는 중일 때만 끝내고 참이다', () => {
    const {result} = renderTool();
    let handled = true;
    act(() => {
      handled = result.current.escape();
    });
    expect(handled).toBe(false);

    act(() => result.current.onDrawingChange(true));
    act(() => result.current.pick([1, 0, 1], {shiftKey: false}));
    act(() => {
      handled = result.current.escape();
    });

    expect(handled).toBe(true);
    expect(result.current.drawing).toBe(false);
    expect(result.current.cursor).toBeNull();
    expect(result.current.preview).toBeNull();
  });

  it('그리기를 끄면 줄기를 끊어, 다시 켜고 찍은 점은 새 시작점이다', () => {
    const {result, editor} = renderTool();
    act(() => result.current.start());
    act(() => result.current.pick([0, 0, 0], {shiftKey: false}));

    act(() => result.current.onDrawingChange(false));
    act(() => result.current.start());
    act(() => result.current.pick([0, 0, 4], {shiftKey: false}));

    expect(editor.store.getState().nodes).toHaveLength(0);
  });
});
