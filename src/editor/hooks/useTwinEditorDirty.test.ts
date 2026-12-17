import {act, renderHook} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import {createTwinEditor} from '@/editor/hooks/useTwinEditor';
import {useTwinEditorDirty} from '@/editor/hooks/useTwinEditorDirty';
import {createTwinNode} from '@/lib/twin/document';

const NODE = createTwinNode(
  {kind: 'primitive', primitive: 'box', params: {}},
  {id: 'belt-1'}
);

describe('useTwinEditorDirty', () => {
  it('배치나 데이터 연결 중 하나만 바뀌어도 참이고, 저장하면 거짓이다', () => {
    const editor = createTwinEditor({nodes: [NODE]});
    const {result} = renderHook(() => useTwinEditorDirty(editor));
    expect(result.current).toBe(false);

    act(() => editor.actions.renameNode('belt-1', '컨베이어'));
    expect(result.current).toBe(true);
    act(() => editor.actions.markSaved(editor.store.getState()));
    expect(result.current).toBe(false);

    act(() =>
      editor.actions.setBindings([
        {
          nodeId: 'belt-1',
          slot: 'state',
          kind: 'value',
          key: 'k',
          target: {initial: true, input: {kind: 'toggle'}},
          rules: {},
        },
      ])
    );
    expect(result.current).toBe(true);
    act(() => editor.actions.markSaved(editor.store.getState()));
    expect(result.current).toBe(false);
  });
});
