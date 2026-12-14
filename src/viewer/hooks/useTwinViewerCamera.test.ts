import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import type {TwinNode} from '@/lib/twin/document';
import {
  useTwinViewerCamera,
  type ViewerCameraCanvasHandle,
} from '@/viewer/hooks/useTwinViewerCamera';

const camera = (id: string) =>
  ({
    id,
    name: id,
    source: {kind: 'parametric', builderId: 'scene-camera', params: {}},
  }) as TwinNode;

/** 캔버스의 `ref`. 처음에는 캔버스가 서기 전(`null`)이다. */
function canvasRef(): {current: ViewerCameraCanvasHandle | null} {
  return {current: null};
}

describe('useTwinViewerCamera', () => {
  it('프리셋 · 맞춤은 캔버스 핸들의 시점 통로로 보낸다', () => {
    const ref = canvasRef();
    const {result} = renderHook(() => useTwinViewerCamera([], ref));
    const api = {preset: vi.fn(), fit: vi.fn()};

    ref.current = {view: api};
    act(() => result.current.preset('top', true));
    act(() => result.current.fit());

    expect(api.preset).toHaveBeenCalledWith('top', true);
    expect(api.fit).toHaveBeenCalledWith();
  });

  it('캔버스가 서기 전이면 프리셋 · 맞춤이 아무 일도 하지 않는다', () => {
    const ref = canvasRef();
    const {result} = renderHook(() => useTwinViewerCamera([], ref));

    expect(() => {
      result.current.preset('top', false);
      result.current.fit();
      ref.current = {view: null};
      result.current.hotkeys.preset('top', false);
      result.current.hotkeys.fit();
    }).not.toThrow();
  });

  it('단축키로 다음 카메라를 고르고 풀며, 그 노드가 사라지면 시점도 놓는다', () => {
    const ref = canvasRef();
    const {result, rerender} = renderHook(
      ({nodes}) => useTwinViewerCamera(nodes, ref),
      {initialProps: {nodes: [camera('cam-1'), camera('cam-2')]}}
    );

    act(() => result.current.hotkeys.nextCamera());
    expect(result.current.activeCameraId).toBe('cam-1');
    act(() => result.current.hotkeys.nextCamera());
    expect(result.current.activeCameraId).toBe('cam-2');
    act(() => result.current.hotkeys.exitCamera());
    expect(result.current.activeCameraId).toBeNull();

    act(() => result.current.setActiveCameraId('cam-2'));
    rerender({nodes: [camera('cam-1')]});
    expect(result.current.activeCameraId).toBeNull();
  });
});
