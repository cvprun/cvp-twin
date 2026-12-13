import {act, renderHook} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import {
  createTwinEditor,
  useTwinEditor,
  useTwinEditorState,
} from '@/editor/hooks/useTwinEditor';
import {createTwinNode} from '@/lib/twin/document';

const NODES = [
  createTwinNode({kind: 'primitive', primitive: 'box', params: {}}, {id: 'n0'}),
  createTwinNode({kind: 'primitive', primitive: 'box', params: {}}, {id: 'n1'}),
];

describe('createTwinEditor', () => {
  it('actions 는 스토어의 액션이고 history 는 노드 기록을 되돌린다', () => {
    const editor = createTwinEditor({nodes: NODES});

    editor.actions.addNode({kind: 'asset', slug: 'press'});
    expect(editor.store.getState().nodes).toHaveLength(3);

    editor.history.undo();
    expect(editor.store.getState().nodes).toHaveLength(2);
    editor.history.redo();
    expect(editor.store.getState().nodes).toHaveLength(3);
  });

  it('세션마다 따로다', () => {
    const a = createTwinEditor({nodes: NODES});
    const b = createTwinEditor({nodes: NODES});

    a.actions.selectNode('n0');
    a.actions.removeSelected();
    b.history.undo();

    expect(a.store.getState().nodes.map(node => node.id)).toEqual(['n1']);
    expect(b.store.getState().nodes.map(node => node.id)).toEqual(['n0', 'n1']);
  });
});

describe('useTwinEditor', () => {
  // SceneTree 의 memo 행이 처리기를 받는다. 렌더마다 새 객체면 행이 모두 다시 그려진다.
  it('다시 그려도 같은 세션 · 같은 actions 다', () => {
    const {result, rerender} = renderHook(() => useTwinEditor());
    const first = result.current;

    rerender();
    act(() => result.current.actions.addNode({kind: 'asset', slug: 'press'}));
    rerender();

    expect(result.current).toBe(first);
    expect(result.current.actions).toBe(first.actions);
    expect(result.current.history).toBe(first.history);
  });

  it('init 은 처음 그릴 때만 읽는다', () => {
    const {result, rerender} = renderHook(({nodes}) => useTwinEditor({nodes}), {
      initialProps: {nodes: NODES},
    });

    rerender({nodes: []});

    expect(result.current.store.getState().nodes).toHaveLength(2);
  });

  it('마운트마다 새 세션이다', () => {
    const first = renderHook(() => useTwinEditor());
    const second = renderHook(() => useTwinEditor());

    expect(second.result.current).not.toBe(first.result.current);
  });
});

describe('useTwinEditorState', () => {
  it('고른 값을 돌려주고 바뀌면 따라온다', () => {
    const editor = createTwinEditor({nodes: NODES});
    const {result} = renderHook(() => useTwinEditorState(editor, s => s.selectedIds));

    expect(result.current).toEqual([]);
    act(() => editor.actions.selectNode('n1'));
    expect(result.current).toEqual(['n1']);
  });

  // 끄는 동안 노드가 프레임마다 바뀐다. 다른 값만 보는 조각까지 다시 그려지면 안 된다.
  it('고른 값이 바뀔 때만 다시 그린다', () => {
    const editor = createTwinEditor({nodes: NODES});
    let renders = 0;
    const {result} = renderHook(() => {
      renders += 1;
      return useTwinEditorState(editor, s => ({snap: s.snap, mode: s.transformMode}));
    });
    const first = result.current;
    const before = renders;

    act(() => {
      editor.actions.selectNode('n0');
      editor.actions.beginTransform();
      editor.actions.setNodeTransform('n0', {
        position: [1, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      });
      editor.actions.setBindings([]);
    });
    expect(renders).toBe(before);
    expect(result.current).toBe(first);

    act(() => editor.actions.toggleSnap());
    expect(renders).toBe(before + 1);
    expect(result.current).toEqual({snap: false, mode: 'translate'});
  });

  it('비교 함수를 주면 그것으로 같음을 본다', () => {
    const editor = createTwinEditor({nodes: NODES});
    let renders = 0;
    const {result} = renderHook(() => {
      renders += 1;
      return useTwinEditorState(
        editor,
        s => s.nodes.length,
        (a, b) => Math.sign(a - 2) === Math.sign(b - 2)
      );
    });
    const before = renders;

    // 2 → 3: 부호가 0 에서 1 로 바뀐다.
    act(() => editor.actions.addNode({kind: 'asset', slug: 'press'}));
    expect(renders).toBe(before + 1);
    expect(result.current).toBe(3);

    // 3 → 4: 같은 쪽이라 다시 그리지 않고 앞의 값을 둔다.
    act(() => editor.actions.addNode({kind: 'asset', slug: 'press'}));
    expect(renders).toBe(before + 1);
    expect(result.current).toBe(3);
  });
});
