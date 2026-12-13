import {beforeEach, describe, expect, it} from 'vitest';

import {createTwinNode} from '@/lib/twin/document';
import {useTwinEditorStore} from '@/editor/state/store';

function reset() {
  useTwinEditorStore.getState().clear();
}

function seed(count: number) {
  const nodes = Array.from({length: count}, (_, index) =>
    createTwinNode(
      {kind: 'parametric', builderId: 'pallet', params: {}},
      {id: `n${index}`, name: `Node ${index}`, position: [index, 0, index * 2]}
    )
  );
  useTwinEditorStore.getState().loadNodes(nodes);
  return nodes;
}

describe('twin editor store', () => {
  beforeEach(reset);

  it('노드를 추가하면 선택되고 문서가 더러워진다', () => {
    const id = useTwinEditorStore
      .getState()
      .addNode({kind: 'asset', slug: 'kenney-press'});

    const state = useTwinEditorStore.getState();
    expect(state.nodes).toHaveLength(1);
    expect(state.selectedIds).toEqual([id]);
    expect(state.dirty).toBe(true);
  });

  // 방금 연 씬이 "저장 안 됨"으로 표시되면 사용자는 저장 표시를 믿지 않게 된다.
  it('문서를 로드하면 깨끗한 상태로 시작한다', () => {
    seed(2);
    expect(useTwinEditorStore.getState().dirty).toBe(false);
  });

  describe('선택', () => {
    it('기본 선택은 이전 선택을 대체한다', () => {
      seed(3);
      const store = useTwinEditorStore.getState();
      store.selectNode('n0');
      store.selectNode('n1');

      expect(useTwinEditorStore.getState().selectedIds).toEqual(['n1']);
    });

    it('추가 선택은 쌓이고, 같은 항목을 다시 고르면 빠진다', () => {
      seed(3);
      const store = useTwinEditorStore.getState();
      store.selectNode('n0');
      store.selectNode('n1', true);
      store.selectNode('n2', true);
      expect(useTwinEditorStore.getState().selectedIds).toEqual(['n0', 'n1', 'n2']);

      useTwinEditorStore.getState().selectNode('n1', true);
      expect(useTwinEditorStore.getState().selectedIds).toEqual(['n0', 'n2']);
    });

    // 선택은 일시 UI 상태다. 히스토리에 남으면 undo 한 번이 배치가 아니라
    // 클릭 하나를 되돌린다.
    it('선택은 undo 히스토리에 남지 않는다', () => {
      seed(2);
      useTwinEditorStore.getState().selectNode('n0');
      expect(useTwinEditorStore.temporal.getState().pastStates).toHaveLength(0);
    });

    it('잠긴 노드는 전체 선택에서 빠진다', () => {
      seed(3);
      useTwinEditorStore.getState().setNodeLocked('n1', true);
      useTwinEditorStore.getState().selectAll();

      expect(useTwinEditorStore.getState().selectedIds).toEqual(['n0', 'n2']);
    });
  });

  describe('복제', () => {
    it('선택 전부를 복제하고 새 사본을 선택한다', () => {
      seed(3);
      const store = useTwinEditorStore.getState();
      store.selectNode('n0');
      store.selectNode('n2', true);
      useTwinEditorStore.getState().duplicateSelected();

      const state = useTwinEditorStore.getState();
      expect(state.nodes).toHaveLength(5);
      expect(state.selectedIds).toHaveLength(2);
      expect(state.selectedIds).not.toContain('n0');
    });

    // 원본 위에 정확히 겹쳐 놓으면 복제됐는지 알 수 없다.
    it('사본은 원본과 겹치지 않는다', () => {
      seed(1);
      useTwinEditorStore.getState().selectNode('n0');
      useTwinEditorStore.getState().duplicateSelected();

      const [original, copy] = useTwinEditorStore.getState().nodes;
      expect(copy.position).not.toEqual(original.position);
      expect(copy.id).not.toBe(original.id);
    });
  });

  describe('정렬', () => {
    it('마지막으로 고른 노드를 기준으로 맞춘다', () => {
      seed(3);
      const store = useTwinEditorStore.getState();
      store.selectNode('n0');
      store.selectNode('n1', true);
      store.selectNode('n2', true);
      useTwinEditorStore.getState().alignSelected(0);

      const positions = useTwinEditorStore
        .getState()
        .nodes.map(node => node.position[0]);
      expect(positions).toEqual([2, 2, 2]);
    });

    it('선택이 하나뿐이면 아무것도 하지 않는다', () => {
      seed(2);
      useTwinEditorStore.getState().selectNode('n0');
      useTwinEditorStore.getState().alignSelected(0);

      expect(useTwinEditorStore.getState().nodes[0].position[0]).toBe(0);
      expect(useTwinEditorStore.getState().dirty).toBe(false);
    });

    it('잠긴 노드는 정렬에서 움직이지 않는다', () => {
      seed(3);
      const store = useTwinEditorStore.getState();
      store.setNodeLocked('n0', true);
      store.selectNode('n0');
      store.selectNode('n2', true);
      useTwinEditorStore.getState().alignSelected(0);

      expect(useTwinEditorStore.getState().nodes[0].position[0]).toBe(0);
    });
  });

  // 빌더 규약상 에셋의 원점이 발밑이라, 바닥에 앉히는 것은 y 를 0 으로 되돌리는 일이다.
  it('바닥에 앉히면 y 만 0 이 된다', () => {
    seed(1);
    const store = useTwinEditorStore.getState();
    store.selectNode('n0');
    store.commitTransform('n0', {
      position: [1, 3, 2],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    });
    useTwinEditorStore.getState().dropSelectedToFloor();

    expect(useTwinEditorStore.getState().nodes[0].position).toEqual([1, 0, 2]);
  });

  describe('변형 히스토리', () => {
    // 드래그 한 번이 undo 여러 스텝이 되면, 되돌리기가 프레임 단위로 쪼개져
    // 사용자는 같은 버튼을 수십 번 눌러야 한다.
    it('드래그 한 번이 undo 한 스텝이다', () => {
      seed(1);
      const store = useTwinEditorStore.getState();
      store.beginTransform();
      for (let i = 1; i <= 5; i++) {
        useTwinEditorStore.getState().setNodeTransform('n0', {
          position: [i, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
        });
      }
      useTwinEditorStore.getState().commitTransform('n0', {
        position: [5, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      });

      expect(useTwinEditorStore.temporal.getState().pastStates).toHaveLength(1);

      useTwinEditorStore.temporal.getState().undo();
      expect(useTwinEditorStore.getState().nodes[0].position).toEqual([0, 0, 0]);
    });
  });

  describe('파라미터', () => {
    it('파라메트릭 노드의 파라미터를 병합한다', () => {
      useTwinEditorStore
        .getState()
        .loadNodes([
          createTwinNode(
            {kind: 'parametric', builderId: 'conveyor-belt', params: {length: 4}},
            {id: 'c1'}
          ),
        ]);
      useTwinEditorStore.getState().setNodeParams('c1', {width: 0.8});

      const source = useTwinEditorStore.getState().nodes[0].source;
      expect(source).toMatchObject({params: {length: 4, width: 0.8}});
    });

    // 프리미티브·에셋 노드에는 빌더 파라미터가 없다. 그대로 넣으면 문서에
    // 아무도 읽지 않는 값이 쌓인다.
    it('파라메트릭이 아닌 노드는 건드리지 않는다', () => {
      useTwinEditorStore
        .getState()
        .loadNodes([createTwinNode({kind: 'asset', slug: 'press'}, {id: 'a1'})]);
      useTwinEditorStore.getState().setNodeParams('a1', {width: 1});

      expect(useTwinEditorStore.getState().nodes[0].source).toEqual({
        kind: 'asset',
        slug: 'press',
      });
    });
  });

  it('저장 표시는 markSaved 로만 꺼진다', () => {
    seed(1);
    useTwinEditorStore.getState().renameNode('n0', 'Renamed');
    expect(useTwinEditorStore.getState().dirty).toBe(true);

    useTwinEditorStore.getState().markSaved();
    expect(useTwinEditorStore.getState().dirty).toBe(false);
  });
});

describe('여러 노드 한 번에 넣기', () => {
  beforeEach(reset);

  function batch(count: number) {
    return Array.from({length: count}, (_, index) =>
      createTwinNode(
        {kind: 'parametric', builderId: 'interior-wall', params: {}},
        {id: `w${index}`, name: `Wall ${index + 1}`}
      )
    );
  }

  it('넣은 것을 모두 선택한다', () => {
    seed(1);
    const ids = useTwinEditorStore.getState().addNodes(batch(3));

    const state = useTwinEditorStore.getState();
    expect(state.nodes).toHaveLength(4);
    expect(state.selectedIds).toEqual(ids);
    expect(state.dirty).toBe(true);
  });

  // `addNode` 를 반복하면 zundo 가 노드마다 한 칸씩 기록해, 도면 하나를
  // 되돌리려면 Ctrl+Z 를 수백 번 눌러야 한다.
  it('되돌리기 한 칸에 전부 사라진다', () => {
    seed(1);
    useTwinEditorStore.temporal.getState().clear();

    useTwinEditorStore.getState().addNodes(batch(50));
    expect(useTwinEditorStore.getState().nodes).toHaveLength(51);
    expect(useTwinEditorStore.temporal.getState().pastStates).toHaveLength(1);

    useTwinEditorStore.temporal.getState().undo();
    expect(useTwinEditorStore.getState().nodes).toHaveLength(1);
  });

  it('빈 목록은 아무것도 하지 않는다', () => {
    seed(2);
    useTwinEditorStore.temporal.getState().clear();

    expect(useTwinEditorStore.getState().addNodes([])).toEqual([]);
    expect(useTwinEditorStore.getState().nodes).toHaveLength(2);
    expect(useTwinEditorStore.temporal.getState().pastStates).toHaveLength(0);
  });
});
