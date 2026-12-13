import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {useWallDrawing, type WallDrawingOptions} from '@/editor/hooks/useWallDrawing';
import type {Vec3} from '@/lib/modeler/types';
import type {TwinNode} from '@/lib/twin/document';

function setup(overrides: Partial<WallDrawingOptions> = {}) {
  const onWall = vi.fn();
  const view = renderHook((props: WallDrawingOptions) => useWallDrawing(props), {
    initialProps: {
      height: 3,
      thickness: 0.15,
      snap: false,
      onWall,
      ...overrides,
    },
  });
  return {view, onWall};
}

function pick(view: ReturnType<typeof setup>['view'], point: Vec3, shiftKey = false) {
  act(() => view.result.current.pick(point, {shiftKey}));
}

function paramsOf(node: TwinNode): Record<string, unknown> {
  return (node.source as {params: Record<string, unknown>}).params;
}

describe('useWallDrawing', () => {
  it('첫 클릭은 시작점만 잡는다', () => {
    const {view, onWall} = setup();
    pick(view, [1, 0, 2]);

    expect(onWall).not.toHaveBeenCalled();
    expect(view.result.current.last).toEqual([1, 0, 2]);
  });

  it('둘째 클릭에 벽 하나가 선다', () => {
    const {view, onWall} = setup();
    pick(view, [0, 0, 0]);
    pick(view, [4, 0, 0]);

    expect(onWall).toHaveBeenCalledTimes(1);
    const node = onWall.mock.calls[0][0] as TwinNode;
    expect(paramsOf(node)).toMatchObject({length: 4, height: 3, thickness: 0.15});
    expect(node.position).toEqual([2, 0, 0]);
    expect(node.rotation[1]).toBeCloseTo(0, 6);
  });

  // 방 하나를 네 번 클릭으로 두르는 것이 기본 사용이다.
  it('이어 그린다 — 세 점이면 벽 둘', () => {
    const {view, onWall} = setup();
    pick(view, [0, 0, 0]);
    pick(view, [4, 0, 0]);
    pick(view, [4, 0, 3]);

    expect(onWall).toHaveBeenCalledTimes(2);
    const second = onWall.mock.calls[1][0] as TwinNode;
    expect(paramsOf(second).length).toBe(3);
    // +Z 로 뻗은 벽은 yaw -90° 다(three 의 y 회전은 +Z→+X 가 음수).
    expect(second.rotation[1]).toBeCloseTo(-90, 3);
  });

  // 직각이 나오지 않으면 벽이 미세하게 어긋나 모서리가 벌어진다.
  it('Shift 는 긴 축만 살린다', () => {
    const {view, onWall} = setup();
    pick(view, [0, 0, 0]);
    pick(view, [5, 0, 0.4], true);

    const node = onWall.mock.calls[0][0] as TwinNode;
    expect(paramsOf(node).length).toBe(5);
    expect(node.position[2]).toBe(0);
  });

  it('Shift 로 세로도 고정한다', () => {
    const {view, onWall} = setup();
    pick(view, [0, 0, 0]);
    pick(view, [0.4, 0, 5], true);

    const node = onWall.mock.calls[0][0] as TwinNode;
    expect(paramsOf(node).length).toBe(5);
    expect(node.position[0]).toBe(0);
  });

  it('스냅을 켜면 0.25 m 로 떨어진다', () => {
    const {view, onWall} = setup({snap: true});
    pick(view, [0.06, 0, 0]);
    pick(view, [3.9, 0, 0]);

    const node = onWall.mock.calls[0][0] as TwinNode;
    // 0.06 → 0, 3.9 → 4.0
    expect(paramsOf(node).length).toBe(4);
  });

  it('같은 자리를 두 번 누르면 벽이 서지 않는다', () => {
    const {view, onWall} = setup();
    pick(view, [1, 0, 1]);
    pick(view, [1, 0, 1]);

    expect(onWall).not.toHaveBeenCalled();
    expect(view.result.current.last).toEqual([1, 0, 1]);
  });

  // Esc 로 줄기를 끊어도 이미 선 벽은 남는다.
  it('cancel 은 줄기만 끊는다', () => {
    const {view, onWall} = setup();
    pick(view, [0, 0, 0]);
    pick(view, [4, 0, 0]);
    act(() => view.result.current.cancel());

    expect(view.result.current.last).toBeNull();

    pick(view, [10, 0, 10]);
    expect(onWall).toHaveBeenCalledTimes(1);
  });

  it('툴바에서 바꾼 높이·두께는 다음 벽부터 적용된다', () => {
    const {view, onWall} = setup();
    pick(view, [0, 0, 0]);
    pick(view, [4, 0, 0]);

    view.rerender({
      height: 4.5,
      thickness: 0.3,
      snap: false,
      onWall,
    });
    pick(view, [4, 0, 4]);

    expect(paramsOf(onWall.mock.calls[0][0] as TwinNode)).toMatchObject({height: 3});
    expect(paramsOf(onWall.mock.calls[1][0] as TwinNode)).toMatchObject({
      height: 4.5,
      thickness: 0.3,
    });
  });
});
