import {useImperativeHandle, useLayoutEffect} from 'react';

import type {
  TwinCanvasComponent,
  TwinCanvasHandle,
  TwinCanvasProps,
} from '@/canvas/TwinCanvas';

/**
 * 캔버스의 대역. WebGL 이 없는 곳(jsdom)에서 뷰어 · 편집기를 그릴 때 `TwinCanvas` 의 자리에 넣는다. 캔버스가 받은
 * props 를 시험이 읽고, 캔버스가 `ref` 로 내는 통로를 시험이 정한다.
 *
 * 시험 틀(vitest · Testing Library)을 가져오지 않는다. 시험 틀이 무엇이든 쓸 수 있고, 진입점
 * `@cvprun/twin/testing` 이 낸다. three 에도 닿지 않는다(`TwinCanvas` 에서는 타입만 가져온다).
 */
export interface TwinCanvasDoubleOptions {
  /**
   * `ref` 로 내는 통로. 주지 않은 항목은 렌더러가 서기 전과 같다(`view: null` · `capture: () => null` ·
   * `immersive: null`). 통로는 부를 때마다 이 객체에서 읽으므로, 시험이 도중에 `handle.capture` 를 바꿔도 된다.
   */
  handle?: Partial<TwinCanvasHandle>;
  /** 그리는 상자의 `data-testid`. 기본은 `twin-canvas-double` 이다. */
  testId?: string;
}

export interface TwinCanvasDouble {
  /**
   * 본문의 `Canvas` prop 이나 캔버스 모듈의 자리에 넣는다. 빈 상자 하나를 그린다. 상자에는 받은 `className` 과 노드
   * 수(`data-node-count`)가 실린다.
   */
  Canvas: TwinCanvasComponent;
  /** 붙어 있는 캔버스가 마지막으로 받은 props. 붙지 않았으면 `null` 이다. */
  readonly props: TwinCanvasProps | null;
}

/** 대역의 기본 `data-testid`. */
export const TWIN_CANVAS_DOUBLE_TEST_ID = 'twin-canvas-double';

/**
 * 캔버스 대역을 만든다. 대역 하나는 캔버스 하나의 자리다. 한 화면에 캔버스가 둘이면 둘을 만든다.
 *
 * ```tsx
 * const canvas = createTwinCanvasDouble({handle: {capture: () => 'data:image/webp;base64,AA=='}});
 * render(<TwinViewerBody {...viewer.body} Canvas={canvas.Canvas} />);
 * canvas.props?.onSelect?.('node-1', false);
 * ```
 */
export function createTwinCanvasDouble(
  options: TwinCanvasDoubleOptions = {}
): TwinCanvasDouble {
  const given = options.handle ?? {};
  const testId = options.testId ?? TWIN_CANVAS_DOUBLE_TEST_ID;
  let mounted: TwinCanvasProps | null = null;

  const handle: TwinCanvasHandle = {
    get view() {
      return given.view ?? null;
    },
    capture: () => given.capture?.() ?? null,
    get immersive() {
      return given.immersive ?? null;
    },
  };

  function TwinCanvasDoubleView(props: TwinCanvasProps) {
    useImperativeHandle(props.ref, () => handle, []);

    // 그린 것이 화면에 반영된 뒤에 적는다. 버려진 렌더의 props 를 시험이 읽지 않는다.
    useLayoutEffect(() => {
      mounted = props;
    });

    useLayoutEffect(() => {
      return () => {
        mounted = null;
      };
    }, []);

    return (
      <div
        data-testid={testId}
        data-node-count={props.nodes.length}
        className={props.className}
      />
    );
  }

  return {
    Canvas: TwinCanvasDoubleView,
    get props() {
      return mounted;
    },
  };
}
