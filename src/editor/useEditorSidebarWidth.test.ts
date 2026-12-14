import {act, renderHook} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {
  useEditorSidebarWidth,
  type EditorSidebarWidthOptions,
} from '@/editor/useEditorSidebarWidth';

const KEY = 'cvp.twin.sidebarWidth';

/** 구분선을 `from` 에서 눌러 `to` 까지 끌고 뗀다(왼쪽으로 끌수록 넓어진다). */
function drag(start: (clientX: number) => void, from: number, to: number) {
  act(() => start(from));
  act(() => {
    window.dispatchEvent(new MouseEvent('pointermove', {clientX: to}));
  });
  act(() => {
    window.dispatchEvent(new MouseEvent('pointerup', {clientX: to}));
  });
}

function renderWidth(options: EditorSidebarWidthOptions = {}) {
  return renderHook(() => useEditorSidebarWidth(options));
}

afterEach(() => {
  localStorage.removeItem(KEY);
});

describe('useEditorSidebarWidth', () => {
  it('폭을 받지 않으면 손을 뗄 때 기억하고 다음에 그 폭으로 시작한다', () => {
    const onSidebarWidthCommit = vi.fn();
    const first = renderWidth({onSidebarWidthCommit});
    expect(first.result.current.width).toBe(288);

    drag(first.result.current.startResize, 1000, 900);

    expect(localStorage.getItem(KEY)).toBe('388');
    expect(onSidebarWidthCommit).toHaveBeenCalledWith(388);
    first.unmount();
    expect(renderWidth().result.current.width).toBe(388);
  });

  it('범위를 벗어난 옛 값은 버리고 기본 폭으로 시작한다', () => {
    localStorage.setItem(KEY, '9999');

    expect(renderWidth().result.current.width).toBe(288);
  });

  it('처음 폭을 받으면 그 폭으로 시작하고 기억하지 않는다', () => {
    localStorage.setItem(KEY, '400');
    const {result} = renderWidth({defaultSidebarWidth: 300});
    expect(result.current.width).toBe(300);

    drag(result.current.startResize, 1000, 950);

    expect(result.current.width).toBe(350);
    expect(localStorage.getItem(KEY)).toBe('400');
  });

  it('controlled 폭은 바뀔 때마다 알리기만 하고 기억하지 않는다', () => {
    const onSidebarWidthChange = vi.fn();
    const {result} = renderWidth({sidebarWidth: 300, onSidebarWidthChange});

    drag(result.current.startResize, 1000, 950);

    expect(result.current.width).toBe(300);
    expect(onSidebarWidthChange).toHaveBeenCalledWith(350);
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});
