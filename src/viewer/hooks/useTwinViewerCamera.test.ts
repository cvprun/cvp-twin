import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import type {TwinNode} from '@/lib/twin/document';
import {useTwinViewerCamera} from '@/viewer/hooks/useTwinViewerCamera';

const camera = (id: string) =>
  ({
    id,
    name: id,
    source: {kind: 'parametric', builderId: 'scene-camera', params: {}},
  }) as TwinNode;

describe('useTwinViewerCamera', () => {
  it('프리셋 · 맞춤은 캔버스가 준 시점 통로로 보낸다', () => {
    const {result} = renderHook(() => useTwinViewerCamera([]));
    const api = {preset: vi.fn(), fit: vi.fn()};

    act(() => result.current.onViewReady(api));
    act(() => result.current.preset('top', true));
    act(() => result.current.fit());

    expect(api.preset).toHaveBeenCalledWith('top', true);
    expect(api.fit).toHaveBeenCalledWith();
  });

  it('단축키로 다음 카메라를 고르고 풀며, 그 노드가 사라지면 시점도 놓는다', () => {
    const {result, rerender} = renderHook(({nodes}) => useTwinViewerCamera(nodes), {
      initialProps: {nodes: [camera('cam-1'), camera('cam-2')]},
    });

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
