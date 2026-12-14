import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {
  useEditorCamera,
  type EditorCameraCanvasHandle,
  type EditorCameraOptions,
  type EditorViewApi,
} from '@/editor/hooks/useEditorCamera';
import {createTwinEditor} from '@/editor/hooks/useTwinEditor';
import type {Vec3} from '@/lib/modeler/types';
import {createTwinNode} from '@/lib/twin/document';
import {nodeTransformFromCamera} from '@/lib/twin/view-camera';

const BOX = createTwinNode(
  {kind: 'primitive', primitive: 'box', params: {}},
  {id: 'box'}
);
const CAMERA = createTwinNode(
  {kind: 'parametric', builderId: 'scene-camera', params: {}},
  {id: 'cam-1', name: '입구 카메라', position: [9, 1, 9]}
);
const VIEW = {
  position: [1, 2, 3] as Vec3,
  quaternion: [0, 0, 0, 1] as [number, number, number, number],
  fov: 47.6,
};

function viewApi(): EditorViewApi {
  return {preset: vi.fn(), fit: vi.fn(), currentView: () => VIEW};
}

/** 캔버스의 `ref`. 처음에는 캔버스가 서기 전(`null`)이다. */
function renderCamera(
  options: Omit<EditorCameraOptions, 'canvasRef'> = {canAuthor: true}
) {
  const editor = createTwinEditor({nodes: [BOX, CAMERA]});
  const canvasRef: {current: EditorCameraCanvasHandle | null} = {current: null};
  const view = renderHook(() => useEditorCamera(editor, {canvasRef, ...options}));
  return {...view, editor, canvasRef};
}

function pressNumpad(code: string) {
  window.dispatchEvent(
    new KeyboardEvent('keydown', {code, key: code, cancelable: true})
  );
}

describe('useEditorCamera', () => {
  it('고른 카메라가 시점이고, 그 노드가 사라지면 시점을 놓는다', () => {
    const {result, editor} = renderCamera();

    act(() => result.current.setActiveCameraId('cam-1'));
    expect(result.current.activeCameraId).toBe('cam-1');

    act(() => {
      editor.actions.selectNode('cam-1');
      editor.actions.removeSelected();
    });
    expect(result.current.activeCameraId).toBeNull();

    act(() => editor.history.undo());
    expect(result.current.activeCameraId).toBe('cam-1');
  });

  it('프리셋 · 맞춤을 캔버스의 시점 통로로 넘기고, 선택 맞춤은 고른 노드를 준다', () => {
    const {result, editor, canvasRef} = renderCamera();
    const api = viewApi();
    canvasRef.current = {view: api};
    act(() => editor.actions.selectNode('box'));

    result.current.preset('top', true);
    result.current.fit(true);
    result.current.fit(false);

    expect(api.preset).toHaveBeenCalledWith('top', true);
    expect(api.fit).toHaveBeenNthCalledWith(1, ['box']);
    expect(api.fit).toHaveBeenNthCalledWith(2, undefined);
  });

  it('카메라를 고른 채 시점에 맞추면 위치 · 회전 · 화각을 바꾸고, 변형과 화각이 각각 되돌리기 한 칸이다', () => {
    const {result, editor, canvasRef} = renderCamera();
    canvasRef.current = {view: viewApi()};
    act(() => editor.actions.selectNode('cam-1'));
    expect(result.current.canAlignCamera).toBe(true);

    act(() => result.current.alignCameraToView());

    const expected = nodeTransformFromCamera(VIEW.position, VIEW.quaternion, CAMERA);
    expect(editor.store.getState().nodes[1]).toMatchObject({
      position: expected.position,
      rotation: expected.rotation,
      source: {params: {fov: 48}},
    });
    expect(editor.store.temporal.getState().pastStates).toHaveLength(2);
  });

  it('캔버스가 서기 전이면 프리셋 · 맞춤 · 시점에 맞추기가 아무 일도 하지 않는다', () => {
    const {result, editor, canvasRef} = renderCamera();
    act(() => editor.actions.selectNode('cam-1'));

    result.current.preset('top', false);
    result.current.fit(false);
    canvasRef.current = {view: null};
    act(() => result.current.alignCameraToView());

    expect(editor.store.getState().nodes[1]).toEqual(CAMERA);
    expect(editor.store.temporal.getState().pastStates).toHaveLength(0);
  });

  it('부를 때마다 지금 핸들을 읽는다(캔버스가 다시 서면 새 통로로 간다)', () => {
    const {result, canvasRef} = renderCamera();
    const first = viewApi();
    const second = viewApi();
    canvasRef.current = {view: first};
    result.current.preset('front', false);
    canvasRef.current = {view: second};
    result.current.preset('side', true);

    expect(first.preset).toHaveBeenCalledExactlyOnceWith('front', false);
    expect(second.preset).toHaveBeenCalledExactlyOnceWith('side', true);
  });

  it('카메라가 아니거나 잠겼거나 쓸 수 없으면 맞출 수 없다', () => {
    const {result, editor} = renderCamera();
    act(() => editor.actions.selectNode('box'));
    expect(result.current.canAlignCamera).toBe(false);

    act(() => {
      editor.actions.selectNode('cam-1');
      editor.actions.setNodeLocked('cam-1', true);
    });
    expect(result.current.canAlignCamera).toBe(false);

    const readOnly = renderCamera({canAuthor: false});
    act(() => readOnly.editor.actions.selectNode('cam-1'));
    expect(readOnly.result.current.canAlignCamera).toBe(false);
  });

  it('보기 단축키는 켰을 때만 건다', () => {
    const on = renderCamera();
    const api = viewApi();
    on.canvasRef.current = {view: api};
    pressNumpad('Numpad7');
    expect(api.preset).toHaveBeenCalledWith('top', false);
    act(() => pressNumpad('Numpad0'));
    expect(on.result.current.activeCameraId).toBe('cam-1');
    on.unmount();

    const off = renderCamera({canAuthor: true, hotkeys: false});
    const quiet = viewApi();
    off.canvasRef.current = {view: quiet};
    pressNumpad('Numpad7');
    expect(quiet.preset).not.toHaveBeenCalled();
  });
});
