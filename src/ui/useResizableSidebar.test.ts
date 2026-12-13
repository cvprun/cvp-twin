import {act, renderHook} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {
  parseSidebarWidth,
  type ResizableSidebarOptions,
  useResizableSidebar,
} from '@/ui/useResizableSidebar';

const RANGE = {min: 220, max: 640};
const OPTIONS: ResizableSidebarOptions = {...RANGE, defaultWidth: 288};

function pointer(type: string, clientX: number) {
  // jsdom 에는 PointerEvent 생성자가 없을 수 있다. 처리기가 읽는 것은 clientX 뿐이다.
  window.dispatchEvent(new MouseEvent(type, {clientX}));
}

function renderSidebar(options: ResizableSidebarOptions = OPTIONS) {
  return renderHook(props => useResizableSidebar(props), {initialProps: options});
}

describe('useResizableSidebar', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('처음 폭으로 시작한다', () => {
    const {result} = renderSidebar();

    expect(result.current.width).toBe(288);
  });

  it('왼쪽으로 끌면 넓어지며 움직일 때마다 알리고, 손을 뗄 때 한 번 확정한다', () => {
    const onWidthChange = vi.fn();
    const onWidthCommit = vi.fn();
    const {result} = renderSidebar({...OPTIONS, onWidthChange, onWidthCommit});

    act(() => {
      result.current.startResize(1000);
    });
    act(() => {
      pointer('pointermove', 950);
    });
    act(() => {
      pointer('pointermove', 900);
    });

    expect(result.current.width).toBe(388);
    expect(onWidthChange.mock.calls).toEqual([[338], [388]]);
    expect(onWidthCommit).not.toHaveBeenCalled();

    act(() => {
      pointer('pointerup', 900);
    });

    expect(onWidthCommit).toHaveBeenCalledExactlyOnceWith(388);
  });

  it('움직이지 않고 손을 떼도 지금 폭으로 확정한다', () => {
    const onWidthCommit = vi.fn();
    const {result} = renderSidebar({...OPTIONS, onWidthCommit});

    act(() => {
      result.current.startResize(1000);
    });
    act(() => {
      pointer('pointerup', 1000);
    });

    expect(onWidthCommit).toHaveBeenCalledExactlyOnceWith(288);
  });

  it('범위를 넘겨 끌어도 상한·하한에서 멈춘다', () => {
    const {result} = renderSidebar();

    act(() => {
      result.current.startResize(1000);
    });
    act(() => {
      pointer('pointermove', 0);
    });
    expect(result.current.width).toBe(640);

    act(() => {
      pointer('pointermove', 2000);
    });
    expect(result.current.width).toBe(220);

    act(() => {
      pointer('pointerup', 2000);
    });
  });

  it('손을 떼면 더 이상 포인터를 따라가지 않는다', () => {
    const {result} = renderSidebar();

    act(() => {
      result.current.startResize(1000);
    });
    act(() => {
      pointer('pointermove', 950);
      pointer('pointerup', 950);
    });
    act(() => {
      pointer('pointermove', 500);
    });

    expect(result.current.width).toBe(338);
    expect(document.body.style.cursor).toBe('');
  });

  it('controlled 면 바깥 폭을 그리고 끌기는 알리기만 한다', () => {
    const onWidthChange = vi.fn();
    const onWidthCommit = vi.fn();
    const {result, rerender} = renderSidebar({
      ...OPTIONS,
      width: 300,
      onWidthChange,
      onWidthCommit,
    });

    act(() => {
      result.current.startResize(1000);
    });
    act(() => {
      pointer('pointermove', 900);
    });

    expect(result.current.width).toBe(300);
    expect(onWidthChange).toHaveBeenCalledExactlyOnceWith(400);

    rerender({...OPTIONS, width: 400, onWidthChange, onWidthCommit});
    expect(result.current.width).toBe(400);

    act(() => {
      pointer('pointerup', 900);
    });
    expect(onWidthCommit).toHaveBeenCalledExactlyOnceWith(400);
  });

  it('저장소를 만지지 않는다', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem');
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const {result} = renderSidebar();

    act(() => {
      result.current.startResize(1000);
    });
    act(() => {
      pointer('pointermove', 900);
      pointer('pointerup', 900);
    });

    expect(getItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });
});

describe('parseSidebarWidth', () => {
  it('범위 안의 숫자만 폭으로 읽는다', () => {
    expect(parseSidebarWidth('400', RANGE)).toBe(400);
    expect(parseSidebarWidth('220', RANGE)).toBe(220);
    expect(parseSidebarWidth('640', RANGE)).toBe(640);
  });

  // 상한·하한을 바꾼 뒤에 남은 옛 값이 사이드바를 화면 밖으로 밀어내면 안 된다.
  it('범위를 벗어나거나 숫자가 아니면 읽지 않는다', () => {
    expect(parseSidebarWidth('5000', RANGE)).toBeUndefined();
    expect(parseSidebarWidth('100', RANGE)).toBeUndefined();
    expect(parseSidebarWidth('wide', RANGE)).toBeUndefined();
    expect(parseSidebarWidth('', RANGE)).toBeUndefined();
  });
});
