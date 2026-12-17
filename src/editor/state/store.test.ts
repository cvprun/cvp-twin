import {beforeEach, describe, expect, it} from 'vitest';

import {createTwinEditorStore, type TwinEditorStore} from '@/editor/state/store';
import {createTwinNode, parseTwinDocument, type TwinNode} from '@/lib/twin/document';
import type {TwinBindingInput} from '@/schemas/twin';

let editorStore: TwinEditorStore;

function reset() {
  editorStore = createTwinEditorStore();
}

/** 문서를 실은 것처럼 노드를 채운다(바인딩 없음). */
function load(store: TwinEditorStore, nodes: TwinNode[]) {
  store.getState().loadScene({nodes, bindings: []});
}

function seed(count: number) {
  const nodes = Array.from({length: count}, (_, index) =>
    createTwinNode(
      {kind: 'parametric', builderId: 'pallet', params: {}},
      {id: `n${index}`, name: `Node ${index}`, position: [index, 0, index * 2]}
    )
  );
  load(editorStore, nodes);
  return nodes;
}

describe('twin editor store', () => {
  beforeEach(reset);

  it('노드를 추가하면 선택되고 문서가 더러워진다', () => {
    const id = editorStore.getState().addNode({kind: 'asset', slug: 'kenney-press'});

    const state = editorStore.getState();
    expect(state.nodes).toHaveLength(1);
    expect(state.selectedIds).toEqual([id]);
    expect(state.dirty).toBe(true);
  });

  // 방금 연 씬이 "저장 안 됨"으로 표시되면 사용자는 저장 표시를 믿지 않게 된다.
  it('문서를 로드하면 깨끗한 상태로 시작한다', () => {
    seed(2);
    expect(editorStore.getState().dirty).toBe(false);
  });

  describe('선택', () => {
    it('기본 선택은 이전 선택을 대체한다', () => {
      seed(3);
      const store = editorStore.getState();
      store.selectNode('n0');
      store.selectNode('n1');

      expect(editorStore.getState().selectedIds).toEqual(['n1']);
    });

    it('추가 선택은 쌓이고, 같은 항목을 다시 고르면 빠진다', () => {
      seed(3);
      const store = editorStore.getState();
      store.selectNode('n0');
      store.selectNode('n1', true);
      store.selectNode('n2', true);
      expect(editorStore.getState().selectedIds).toEqual(['n0', 'n1', 'n2']);

      editorStore.getState().selectNode('n1', true);
      expect(editorStore.getState().selectedIds).toEqual(['n0', 'n2']);
    });

    // 선택은 일시 UI 상태다. 히스토리에 남으면 undo 한 번이 배치가 아니라
    // 클릭 하나를 되돌린다.
    it('선택은 undo 히스토리에 남지 않는다', () => {
      seed(2);
      editorStore.getState().selectNode('n0');
      expect(editorStore.temporal.getState().pastStates).toHaveLength(0);
    });

    it('잠긴 노드는 전체 선택에서 빠진다', () => {
      seed(3);
      editorStore.getState().setNodeLocked('n1', true);
      editorStore.getState().selectAll();

      expect(editorStore.getState().selectedIds).toEqual(['n0', 'n2']);
    });
  });

  describe('복제', () => {
    it('선택 전부를 복제하고 새 사본을 선택한다', () => {
      seed(3);
      const store = editorStore.getState();
      store.selectNode('n0');
      store.selectNode('n2', true);
      editorStore.getState().duplicateSelected();

      const state = editorStore.getState();
      expect(state.nodes).toHaveLength(5);
      expect(state.selectedIds).toHaveLength(2);
      expect(state.selectedIds).not.toContain('n0');
    });

    // 원본 위에 정확히 겹쳐 놓으면 복제됐는지 알 수 없다.
    it('사본은 원본과 겹치지 않는다', () => {
      seed(1);
      editorStore.getState().selectNode('n0');
      editorStore.getState().duplicateSelected();

      const [original, copy] = editorStore.getState().nodes;
      expect(copy.position).not.toEqual(original.position);
      expect(copy.id).not.toBe(original.id);
    });
  });

  describe('정렬', () => {
    it('마지막으로 고른 노드를 기준으로 맞춘다', () => {
      seed(3);
      const store = editorStore.getState();
      store.selectNode('n0');
      store.selectNode('n1', true);
      store.selectNode('n2', true);
      editorStore.getState().alignSelected(0);

      const positions = editorStore.getState().nodes.map(node => node.position[0]);
      expect(positions).toEqual([2, 2, 2]);
    });

    it('선택이 하나뿐이면 아무것도 하지 않는다', () => {
      seed(2);
      editorStore.getState().selectNode('n0');
      editorStore.getState().alignSelected(0);

      expect(editorStore.getState().nodes[0].position[0]).toBe(0);
      expect(editorStore.getState().dirty).toBe(false);
    });

    it('잠긴 노드는 정렬에서 움직이지 않는다', () => {
      seed(3);
      const store = editorStore.getState();
      store.setNodeLocked('n0', true);
      store.selectNode('n0');
      store.selectNode('n2', true);
      editorStore.getState().alignSelected(0);

      expect(editorStore.getState().nodes[0].position[0]).toBe(0);
    });
  });

  // 빌더 규약상 에셋의 원점이 발밑이라, 바닥에 앉히는 것은 y 를 0 으로 되돌리는 일이다.
  it('바닥에 앉히면 y 만 0 이 된다', () => {
    seed(1);
    const store = editorStore.getState();
    store.selectNode('n0');
    store.commitTransform('n0', {
      position: [1, 3, 2],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    });
    editorStore.getState().dropSelectedToFloor();

    expect(editorStore.getState().nodes[0].position).toEqual([1, 0, 2]);
  });

  describe('변형 히스토리', () => {
    // 드래그 한 번이 undo 여러 스텝이 되면, 되돌리기가 프레임 단위로 쪼개져
    // 사용자는 같은 버튼을 수십 번 눌러야 한다.
    it('드래그 한 번이 undo 한 스텝이다', () => {
      seed(1);
      const store = editorStore.getState();
      store.beginTransform();
      for (let i = 1; i <= 5; i++) {
        editorStore.getState().setNodeTransform('n0', {
          position: [i, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
        });
      }
      editorStore.getState().commitTransform('n0', {
        position: [5, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      });

      expect(editorStore.temporal.getState().pastStates).toHaveLength(1);

      editorStore.temporal.getState().undo();
      expect(editorStore.getState().nodes[0].position).toEqual([0, 0, 0]);
    });
  });

  describe('파라미터', () => {
    it('파라메트릭 노드의 파라미터를 병합한다', () => {
      load(editorStore, [
        createTwinNode(
          {kind: 'parametric', builderId: 'conveyor-belt', params: {length: 4}},
          {id: 'c1'}
        ),
      ]);
      editorStore.getState().setNodeParams('c1', {width: 0.8});

      const source = editorStore.getState().nodes[0].source;
      expect(source).toMatchObject({params: {length: 4, width: 0.8}});
    });

    // 프리미티브·에셋 노드에는 빌더 파라미터가 없다. 그대로 넣으면 문서에
    // 아무도 읽지 않는 값이 쌓인다.
    it('파라메트릭이 아닌 노드는 건드리지 않는다', () => {
      load(editorStore, [createTwinNode({kind: 'asset', slug: 'press'}, {id: 'a1'})]);
      editorStore.getState().setNodeParams('a1', {width: 1});

      expect(editorStore.getState().nodes[0].source).toEqual({
        kind: 'asset',
        slug: 'press',
      });
    });
  });

  it('저장 표시는 markSaved 로만 꺼진다', () => {
    seed(1);
    editorStore.getState().renameNode('n0', 'Renamed');
    expect(editorStore.getState().dirty).toBe(true);

    editorStore.getState().markSaved(editorStore.getState());
    expect(editorStore.getState().dirty).toBe(false);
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
    const ids = editorStore.getState().addNodes(batch(3));

    const state = editorStore.getState();
    expect(state.nodes).toHaveLength(4);
    expect(state.selectedIds).toEqual(ids);
    expect(state.dirty).toBe(true);
  });

  // `addNode` 를 반복하면 zundo 가 노드마다 한 칸씩 기록해, 도면 하나를
  // 되돌리려면 Ctrl+Z 를 수백 번 눌러야 한다.
  it('되돌리기 한 칸에 전부 사라진다', () => {
    seed(1);
    editorStore.temporal.getState().clear();

    editorStore.getState().addNodes(batch(50));
    expect(editorStore.getState().nodes).toHaveLength(51);
    expect(editorStore.temporal.getState().pastStates).toHaveLength(1);

    editorStore.temporal.getState().undo();
    expect(editorStore.getState().nodes).toHaveLength(1);
  });

  it('빈 목록은 아무것도 하지 않는다', () => {
    seed(2);
    editorStore.temporal.getState().clear();

    expect(editorStore.getState().addNodes([])).toEqual([]);
    expect(editorStore.getState().nodes).toHaveLength(2);
    expect(editorStore.temporal.getState().pastStates).toHaveLength(0);
  });
});

const BINDING: TwinBindingInput = {
  nodeId: 'n0',
  slot: 'state',
  kind: 'value',
  key: 'n0.state',
  target: {initial: true, input: {kind: 'toggle'}},
  rules: {},
} as TwinBindingInput;

function nodes(count: number) {
  return Array.from({length: count}, (_, index) =>
    createTwinNode(
      {kind: 'parametric', builderId: 'pallet', params: {}},
      {id: `n${index}`, name: `Node ${index}`}
    )
  );
}

const MOVED = {position: [5, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1]} as const;

describe('세션 인스턴스', () => {
  it('처음 값은 바뀜이 아니고 되돌리기 기록에도 없다', () => {
    const store = createTwinEditorStore({nodes: nodes(2), bindings: [BINDING]});

    const state = store.getState();
    expect(state.nodes.map(node => node.id)).toEqual(['n0', 'n1']);
    expect(state.bindings).toEqual([BINDING]);
    expect(state.dirty).toBe(false);
    expect(state.bindingsDirty).toBe(false);
    expect(store.temporal.getState().pastStates).toHaveLength(0);
  });

  // 한 페이지의 편집기 둘이 한 스토어를 나눠 쓰면 한쪽에 놓은 설비가 다른 쪽에 함께 그려진다.
  it('두 인스턴스는 노드 · 선택 · 기록을 나누지 않는다', () => {
    const a = createTwinEditorStore({nodes: nodes(2)});
    const b = createTwinEditorStore({nodes: nodes(2)});

    a.getState().selectNode('n0');
    a.getState().removeSelected();
    a.getState().addNode({kind: 'asset', slug: 'press'});

    expect(a.getState().nodes).toHaveLength(2);
    expect(b.getState().nodes.map(node => node.id)).toEqual(['n0', 'n1']);
    expect(b.getState().selectedIds).toEqual([]);
    expect(b.getState().dirty).toBe(false);
    expect(a.temporal.getState().pastStates).toHaveLength(2);
    expect(b.temporal.getState().pastStates).toHaveLength(0);

    b.temporal.getState().undo();
    expect(a.getState().nodes).toHaveLength(2);
    expect(a.getState().nodes.map(node => node.id)).not.toContain('n0');
  });

  // 드래그 기준이 모듈 하나였으면 다른 편집기의 commit 이 이 편집기의 드래그 전 노드로 되돌아간다.
  it('한쪽의 드래그 중이 다른 쪽 commit 에 영향을 주지 않는다', () => {
    const a = createTwinEditorStore({nodes: nodes(1)});
    const b = createTwinEditorStore({nodes: nodes(2)});

    a.getState().beginTransform();
    a.getState().setNodeTransform('n0', {...MOVED, position: [1, 0, 0]});

    b.getState().beginTransform();
    b.getState().commitTransform('n1', {...MOVED});

    expect(b.getState().nodes.map(node => node.id)).toEqual(['n0', 'n1']);
    expect(b.getState().nodes[1].position).toEqual([5, 0, 0]);
    expect(b.temporal.getState().pastStates).toHaveLength(1);
    // a 는 아직 드래그 중이다. 기록이 멈춰 있고 끄는 중의 위치가 남는다.
    expect(a.temporal.getState().isTracking).toBe(false);
    expect(a.getState().nodes[0].position).toEqual([1, 0, 0]);

    a.getState().commitTransform('n0', {...MOVED, position: [2, 0, 0]});
    expect(a.temporal.getState().pastStates).toHaveLength(1);
    a.temporal.getState().undo();
    expect(a.getState().nodes[0].position).toEqual([0, 0, 0]);
    expect(b.getState().nodes[1].position).toEqual([5, 0, 0]);
  });
});

describe('데이터 연결', () => {
  it('setBindings 는 바뀜을 세우고 되돌리기 기록에 남지 않는다', () => {
    const store = createTwinEditorStore({nodes: nodes(1)});

    store.getState().setBindings([BINDING]);

    expect(store.getState().bindings).toEqual([BINDING]);
    expect(store.getState().bindingsDirty).toBe(true);
    expect(store.getState().dirty).toBe(false);
    expect(store.temporal.getState().pastStates).toHaveLength(0);
  });

  // 잘못 놓은 설비 하나를 되돌리다 데이터 연결 전체를 잃지 않는다.
  it('배치를 되돌려도 데이터 연결은 그대로다', () => {
    const store = createTwinEditorStore({nodes: nodes(1)});
    store.getState().addNode({kind: 'asset', slug: 'press'});
    store.getState().setBindings([BINDING]);

    store.temporal.getState().undo();

    expect(store.getState().nodes).toHaveLength(1);
    expect(store.getState().bindings).toEqual([BINDING]);
    expect(store.getState().bindingsDirty).toBe(true);
  });

  it('markSaved 는 보낸 것이 지금 것이면 두 바뀜을 걷고, 저장된 데이터 연결로 바꾼다', () => {
    const store = createTwinEditorStore({nodes: nodes(1)});
    store.getState().renameNode('n0', 'Renamed');
    store.getState().setBindings([BINDING, {...BINDING, slot: 'other'}]);
    const pastStates = store.temporal.getState().pastStates.length;

    const {nodes: sentNodes, bindings: sentBindings} = store.getState();
    store
      .getState()
      .markSaved({nodes: sentNodes, bindings: sentBindings, savedBindings: [BINDING]});

    expect(store.getState().dirty).toBe(false);
    expect(store.getState().bindingsDirty).toBe(false);
    expect(store.getState().bindings).toEqual([BINDING]);
    expect(store.temporal.getState().pastStates).toHaveLength(pastStates);
  });

  it('markSaved 에 저장된 데이터 연결을 주지 않으면 지금 것을 둔다', () => {
    const store = createTwinEditorStore({bindings: [BINDING]});
    store.getState().setBindings([]);

    store.getState().markSaved(store.getState());

    expect(store.getState().bindings).toEqual([]);
    expect(store.getState().bindingsDirty).toBe(false);
  });

  it('markSaved 는 보낸 뒤에 고친 쪽의 바뀜을 두고, 그 데이터 연결을 덮지 않는다', () => {
    const store = createTwinEditorStore({nodes: nodes(1), bindings: [BINDING]});
    store.getState().renameNode('n0', 'Renamed');
    const sent = {nodes: store.getState().nodes, bindings: store.getState().bindings};

    // 노드만 더 고쳤다.
    store.getState().renameNode('n0', 'Renamed again');
    store.getState().markSaved({...sent, savedBindings: []});
    expect(store.getState().dirty).toBe(true);
    expect(store.getState().bindingsDirty).toBe(false);
    expect(store.getState().bindings).toEqual([]);

    // 데이터 연결만 더 고쳤다.
    const next = {nodes: store.getState().nodes, bindings: store.getState().bindings};
    store.getState().setBindings([BINDING, {...BINDING, slot: 'other'}]);
    store.getState().markSaved({...next, savedBindings: []});
    expect(store.getState().dirty).toBe(false);
    expect(store.getState().bindingsDirty).toBe(true);
    expect(store.getState().bindings).toHaveLength(2);
  });

  // markSaved 는 배열의 참조로 "보낸 뒤에 고쳤는가" 를 본다. 고치는 동작이 배열을 제자리에서 바꾸면 이 판정이 틀린다.
  it('노드 · 데이터 연결을 고치는 동작은 늘 새 배열을 만든다', () => {
    const store = createTwinEditorStore({nodes: nodes(2), bindings: [BINDING]});
    const transform = {
      position: [1, 0, 0] as [number, number, number],
      rotation: [0, 0, 0] as [number, number, number],
      scale: [1, 1, 1] as [number, number, number],
    };
    const edits: (() => void)[] = [
      () => store.getState().renameNode('n0', 'Renamed'),
      () => store.getState().setNodeColor('n0', '#ff0000'),
      () => store.getState().setNodeVisible('n0', false),
      () => store.getState().setNodeLocked('n1', true),
      () => store.getState().setNodeTransform('n0', transform),
      () => {
        store.getState().beginTransform();
        store.getState().commitTransform('n0', {...transform, position: [2, 0, 0]});
      },
      () => store.getState().addNode({kind: 'asset', slug: 'press'}),
      () => {
        store.getState().selectNode('n0');
        store.getState().duplicateSelected();
      },
      () => {
        store.getState().selectNode('n0');
        store.getState().dropSelectedToFloor();
      },
      () => {
        store.getState().selectNode('n0');
        store.getState().removeSelected();
      },
    ];
    for (const edit of edits) {
      const before = store.getState().nodes;
      edit();
      expect(store.getState().nodes).not.toBe(before);
    }

    const before = store.getState().bindings;
    store.getState().setBindings(before);
    expect(store.getState().bindings).not.toBe(before);
  });
});

describe('loadScene', () => {
  // 문서에 같은 id 가 둘 오면 파서가 뒤의 것에 새 id 를 매긴다(`parseTwinDocument`). 세션은 id 로 고르고 지운다.
  it('겹친 id 의 노드 하나를 지우면 그 노드만 지워진다', () => {
    const store = createTwinEditorStore();
    store.getState().loadScene({
      nodes: parseTwinDocument({
        version: 2,
        nodes: [
          {id: 'dup', name: 'A', source: {kind: 'asset', slug: 'a'}},
          {id: 'dup', name: 'B', source: {kind: 'asset', slug: 'b'}},
        ],
      }),
      bindings: [],
    });

    store.getState().selectNode(store.getState().nodes[1].id);
    store.getState().removeSelected();

    expect(store.getState().nodes.map(node => node.name)).toEqual(['A']);
  });

  // 앞 씬의 배치로 되돌아가는 칸이 남으면 실행 취소가 다른 씬을 그린다.
  it('노드 · 데이터 연결을 덮고 선택 · 바뀜 · 기록을 비운다', () => {
    const store = createTwinEditorStore({nodes: nodes(1)});
    store.getState().addNode({kind: 'asset', slug: 'press'});
    store.getState().setBindings([BINDING]);
    expect(store.temporal.getState().pastStates).toHaveLength(1);

    store.getState().loadScene({nodes: nodes(3), bindings: []});

    const state = store.getState();
    expect(state.nodes).toHaveLength(3);
    expect(state.bindings).toEqual([]);
    expect(state.selectedIds).toEqual([]);
    expect(state.dirty).toBe(false);
    expect(state.bindingsDirty).toBe(false);
    expect(store.temporal.getState().pastStates).toHaveLength(0);
    expect(store.temporal.getState().futureStates).toHaveLength(0);
  });
});
