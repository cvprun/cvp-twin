import {useCallback} from 'react';

import {useControllableState} from '@/ui/useControllableState';

export interface ResizableSidebarOptions {
  /** controlled 폭. 주면 끄는 동안에도 이 값을 그리고, 바꾸기는 `onWidthChange` 로 알린다. */
  width?: number;
  /** uncontrolled 일 때의 처음 폭. 처음 그릴 때만 읽는다. */
  defaultWidth: number;
  /** 끄는 동안 폭이 바뀔 때마다(포인터가 움직일 때마다) 부른다. */
  onWidthChange?: (width: number) => void;
  /**
   * 손을 뗄 때 마지막 폭으로 한 번 부른다. 움직이지 않고 떼도 부른다. 저장은 여기서 한다 — `onWidthChange` 에서
   * 쓰면 끄는 내내 저장소에 쓰기가 몰린다(Radix Slider 의 `onValueCommit` 과 같은 자리).
   */
  onWidthCommit?: (width: number) => void;
  min: number;
  max: number;
}

export interface ResizableSidebar {
  width: number;
  /** 구분선에서 포인터를 누른 자리(`clientX`)로 끌기를 시작한다. */
  startResize: (clientX: number) => void;
}

/**
 * 오른쪽 사이드바의 폭을 구분선 끌기로 바꾼다(편집기 화면 공용).
 *
 * 구분선이 사이드바의 왼쪽 가장자리에 붙어 있으므로 왼쪽으로 끌수록 넓어진다. 폭은 `useControllableState` 로
 * controlled 와 uncontrolled 를 함께 받는다. 저장소는 만지지 않는다 — 기억하려면 부르는 쪽이 `onWidthCommit` 에서
 * 저장하고 저장된 값을 `defaultWidth` 로 넘긴다(`TwinSceneEditor` 의 `usePersistentState`).
 */
export function useResizableSidebar({
  width: widthProp,
  defaultWidth,
  onWidthChange,
  onWidthCommit,
  min,
  max,
}: ResizableSidebarOptions): ResizableSidebar {
  const [width, setWidth] = useControllableState({
    value: widthProp,
    defaultValue: defaultWidth,
    onChange: onWidthChange,
  });

  const startResize = useCallback(
    (clientX: number) => {
      const startWidth = width;
      // 처리기는 누른 때의 클로저를 잡으므로 끄는 도중의 폭은 여기에 든다. 손을 뗄 때 이 값을 알린다.
      let latest = startWidth;
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      const onMove = (event: PointerEvent) => {
        latest = Math.min(max, Math.max(min, startWidth + (clientX - event.clientX)));
        setWidth(latest);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        onWidthCommit?.(latest);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [width, setWidth, onWidthCommit, min, max]
  );

  return {width, startResize};
}

/**
 * 저장된 폭의 글을 읽는다. 숫자가 아니거나 범위를 벗어나면(상수를 바꾼 뒤의 옛 값) `undefined` 다 — 사이드바가
 * 화면 밖으로 밀려나지 않게 기본 폭으로 시작한다(`usePersistentState` 의 `parse`).
 */
export function parseSidebarWidth(
  raw: string,
  {min, max}: {min: number; max: number}
): number | undefined {
  const width = Number(raw);
  return Number.isFinite(width) && width >= min && width <= max ? width : undefined;
}
