import {useCallback, useMemo, useState} from 'react';

import {useTwinEditorState, type TwinEditor} from '@/editor/hooks/useTwinEditor';
import {bindingSummaryOf, type NodeBindingSummary} from '@/lib/twin/editor-bindings';

/** 펼친 행이 여는 서브탭(`NodeDetails` 의 `tab`). */
export type SceneTreeDetailsTab = 'properties' | 'bindings';

/**
 * 오브젝트 목록(`SceneTree`)과 펼친 행(`SceneNodeDetails`)이 받는 화면 상태와 처리기. 처리기는 모두 렌더마다 같은
 * 함수다 — 목록 행이 memo 라 끄는 동안 바뀌지 않는 행이 다시 그려지지 않는다(노드는 세션에서 그때그때 읽는다).
 */
export interface SceneTreeState {
  /** 펼친 오브젝트 행. */
  unfoldedIds: string[];
  /** 행 하나를 펼치거나 접는다. */
  toggleUnfold: (id: string) => void;
  /** 노드별 데이터 연결 요약(행 배지 · 서브탭 개수). 바인딩이 있는 노드만 들어 있다. */
  bindingSummary: ReadonlyMap<string, NodeBindingSummary>;
  toggleVisible: (id: string) => void;
  toggleLocked: (id: string) => void;
  /** 그 행의 노드만 지운다. 선택은 이력 밖이라 되돌리기 한 칸에 삭제만 남는다. */
  removeNode: (id: string) => void;
  /** 펼친 행이 여는 서브탭. 행마다 두지 않는다 — 여러 오브젝트를 차례로 데이터에 연결할 때 탭을 다시 고르게 된다. */
  detailsTab: SceneTreeDetailsTab;
  setDetailsTab: (tab: SceneTreeDetailsTab) => void;
}

/**
 * 오브젝트 목록의 펼침과 행 처리기. 선택이 노드 하나로 바뀌면 그 행만 펼친다 — 캔버스에서 고른 설비의 속성이
 * 곧바로 보여야 한다. 목록에서 그 행을 찾아 펼치게 하면, 배치하고 치수를 고치는 가장 흔한 흐름에 단계가 하나 더
 * 붙는다. 다중 선택은 펼침을 건드리지 않는다.
 */
export function useSceneTree(editor: TwinEditor): SceneTreeState {
  const {selectedIds, bindings} = useTwinEditorState(editor, state => ({
    selectedIds: state.selectedIds,
    bindings: state.bindings,
  }));
  const [unfoldedIds, setUnfoldedIds] = useState<string[]>([]);
  const [detailsTab, setDetailsTab] = useState<SceneTreeDetailsTab>('properties');

  const soleSelectedId = selectedIds.length === 1 ? selectedIds[0] : null;
  const [followedId, setFollowedId] = useState<string | null>(null);
  if (soleSelectedId !== followedId) {
    setFollowedId(soleSelectedId);
    if (soleSelectedId) {
      setUnfoldedIds([soleSelectedId]);
    }
  }

  const toggleUnfold = useCallback((id: string) => {
    setUnfoldedIds(current =>
      current.includes(id) ? current.filter(item => item !== id) : [...current, id]
    );
  }, []);
  const bindingSummary = useMemo(() => bindingSummaryOf(bindings), [bindings]);

  const {store, actions} = editor;
  const toggleVisible = useCallback(
    (id: string) => {
      const node = store.getState().nodes.find(item => item.id === id);
      if (node) {
        actions.setNodeVisible(id, !node.visible);
      }
    },
    [store, actions]
  );
  const toggleLocked = useCallback(
    (id: string) => {
      const node = store.getState().nodes.find(item => item.id === id);
      if (node) {
        actions.setNodeLocked(id, !node.locked);
      }
    },
    [store, actions]
  );
  const removeNode = useCallback(
    (id: string) => {
      actions.selectNode(id);
      actions.removeSelected();
    },
    [actions]
  );

  return {
    unfoldedIds,
    toggleUnfold,
    bindingSummary,
    toggleVisible,
    toggleLocked,
    removeNode,
    detailsTab,
    setDetailsTab,
  };
}
