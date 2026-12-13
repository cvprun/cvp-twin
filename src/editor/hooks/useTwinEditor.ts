import {useRef, useState} from 'react';

import {useStore} from 'zustand';
import {shallow} from 'zustand/vanilla/shallow';

import {
  createTwinEditorStore,
  type TwinEditorActions,
  type TwinEditorInit,
  type TwinEditorSnapshot,
  type TwinEditorState,
  type TwinEditorStore,
} from '@/editor/state/store';

/**
 * 편집 세션. 화면 조각과 데이터 훅은 이 객체를 인자로 받는다(컨텍스트를 두지 않는다). 한 페이지에 편집기를 여럿
 * 그려도 세션마다 노드 · 선택 · 되돌리기 기록이 따로다.
 */
export interface TwinEditor {
  readonly store: TwinEditorStore;
  /** 세션마다 한 번 만든 같은 객체. 처리기로 그대로 넘겨도 memo 조각이 다시 그려지지 않는다. */
  readonly actions: TwinEditorActions;
  /** 노드의 되돌리기 · 다시 하기. 데이터 연결 · 선택은 기록 밖이다. */
  readonly history: {undo(): void; redo(): void};
}

/** 상태에서 액션만 고른다. 액션은 스토어를 만들 때 한 번 만들어지고 바뀌지 않는다. */
function actionsOf(state: TwinEditorState): TwinEditorActions {
  const {
    nodes: _nodes,
    selectedIds: _selectedIds,
    transformMode: _transformMode,
    snap: _snap,
    dirty: _dirty,
    bindings: _bindings,
    bindingsDirty: _bindingsDirty,
    ...actions
  } = state;
  return actions;
}

/** 편집 세션을 만든다. 훅 밖(시험 · 여러 화면이 한 세션을 나눠 쓸 때)에서 쓴다. */
export function createTwinEditor(init?: TwinEditorInit): TwinEditor {
  const store = createTwinEditorStore(init);
  return {
    store,
    actions: actionsOf(store.getState()),
    history: {
      undo: () => store.temporal.getState().undo(),
      redo: () => store.temporal.getState().redo(),
    },
  };
}

/** 마운트마다 편집 세션 하나를 만든다. `init` 은 처음 그릴 때만 읽는다. 세션은 컴포넌트와 함께 사라진다. */
export function useTwinEditor(init?: TwinEditorInit): TwinEditor {
  const [editor] = useState(() => createTwinEditor(init));
  return editor;
}

/**
 * 세션의 값을 골라 구독한다. 고른 값이 `equal`(기본은 얕은 비교)로 같으면 다시 그리지 않는다. 그래서 여러 값을
 * 객체로 골라도(`s => ({nodes: s.nodes, dirty: s.dirty})`) 다른 값이 바뀔 때는 다시 그려지지 않는다.
 */
export function useTwinEditorState<T>(
  editor: TwinEditor,
  select: (state: TwinEditorSnapshot) => T,
  equal: (a: T, b: T) => boolean = shallow
): T {
  // zustand 의 `useShallow` 와 같은 방식이다. 앞의 값과 같으면 앞의 값을 그대로 돌려줘야 `useSyncExternalStore`
  // 가 바뀌지 않았다고 본다. 비교 함수를 받는 것만 다르다.
  const previous = useRef<{value: T} | null>(null);
  return useStore(editor.store, state => {
    const next = select(state);
    if (previous.current && equal(previous.current.value, next)) {
      return previous.current.value;
    }
    previous.current = {value: next};
    return next;
  });
}
