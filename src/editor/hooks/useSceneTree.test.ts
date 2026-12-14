import {act, renderHook} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import {useSceneTree} from '@/editor/hooks/useSceneTree';
import {createTwinEditor} from '@/editor/hooks/useTwinEditor';
import {createTwinNode} from '@/lib/twin/document';

const NODES = [
  createTwinNode({kind: 'primitive', primitive: 'box', params: {}}, {id: 'belt-1'}),
  createTwinNode({kind: 'primitive', primitive: 'box', params: {}}, {id: 'lamp-1'}),
];

function renderTree() {
  const editor = createTwinEditor({nodes: NODES});
  const view = renderHook(() => useSceneTree(editor));
  return {...view, editor};
}

describe('useSceneTree', () => {
  it('하나를 고르면 그 행만 펼치고, 더해 고르면 펼침을 두고, 선택을 비워도 펼침을 둔다', () => {
    const {result, editor} = renderTree();
    expect(result.current.unfoldedIds).toEqual([]);

    act(() => editor.actions.selectNode('belt-1'));
    expect(result.current.unfoldedIds).toEqual(['belt-1']);

    act(() => editor.actions.selectNode('lamp-1', true));
    expect(result.current.unfoldedIds).toEqual(['belt-1']);

    act(() => editor.actions.selectNode('lamp-1'));
    expect(result.current.unfoldedIds).toEqual(['lamp-1']);

    act(() => editor.actions.selectNode(null));
    expect(result.current.unfoldedIds).toEqual(['lamp-1']);
  });

  it('행을 펼치고 접으며, 서브탭은 행을 바꿔도 남는다', () => {
    const {result, editor} = renderTree();

    act(() => result.current.toggleUnfold('belt-1'));
    act(() => result.current.toggleUnfold('lamp-1'));
    expect(result.current.unfoldedIds).toEqual(['belt-1', 'lamp-1']);
    act(() => result.current.toggleUnfold('belt-1'));
    expect(result.current.unfoldedIds).toEqual(['lamp-1']);

    act(() => result.current.setDetailsTab('bindings'));
    act(() => editor.actions.selectNode('belt-1'));
    expect(result.current.detailsTab).toBe('bindings');
  });

  it('보이기 · 잠그기를 뒤집고, 행의 삭제는 그 노드만 지워 되돌리기 한 칸이다', () => {
    const {result, editor} = renderTree();

    act(() => result.current.toggleVisible('belt-1'));
    act(() => result.current.toggleLocked('lamp-1'));
    expect(
      editor.store.getState().nodes.map(node => [node.visible, node.locked])
    ).toEqual([
      [false, false],
      [true, true],
    ]);

    act(() => editor.actions.selectNode('lamp-1'));
    const before = editor.store.temporal.getState().pastStates.length;
    act(() => result.current.removeNode('belt-1'));
    expect(editor.store.getState().nodes.map(node => node.id)).toEqual(['lamp-1']);
    expect(editor.store.temporal.getState().pastStates).toHaveLength(before + 1);
  });

  it('처리기는 렌더가 거듭되어도 같은 함수다', () => {
    const {result, editor, rerender} = renderTree();
    const first = result.current;

    act(() => editor.actions.selectNode('belt-1'));
    rerender();

    expect(result.current.toggleUnfold).toBe(first.toggleUnfold);
    expect(result.current.toggleVisible).toBe(first.toggleVisible);
    expect(result.current.toggleLocked).toBe(first.toggleLocked);
    expect(result.current.removeNode).toBe(first.removeNode);
  });

  it('노드별 데이터 연결 요약을 세션의 바인딩으로 센다', () => {
    const {result, editor} = renderTree();
    expect(result.current.bindingSummary.size).toBe(0);

    act(() =>
      editor.actions.setBindings([
        {
          nodeId: 'lamp-1',
          slot: 'state',
          kind: 'value',
          key: 'lamp-1.state',
          target: {initial: true, input: {kind: 'toggle'}},
          rules: {},
        },
      ])
    );

    expect(result.current.bindingSummary.get('lamp-1')).toMatchObject({count: 1});
  });
});
