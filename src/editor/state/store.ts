/**
 * 트윈 에디터 편집 세션 스토어 (zustand + zundo).
 *
 * 모델러 스토어(`stores/modeler.ts`)와 같은 3단계 변형 규약(begin/set/commit)을
 * 쓴다 — 드래그 한 번이 undo 한 스텝이어야 한다는 요구가 같기 때문이다. 다른 점은
 * 둘이다.
 *
 * 1. 노드가 `TwinNode` 다 — 프리미티브 말고 카탈로그 에셋·파라메트릭 빌더도 담는다.
 * 2. **다중 선택**을 지원한다. 배치 작업은 "이 다섯 개를 X 로 정렬"처럼 여럿을 한꺼번에
 *    다루는 일이 기본이라, 단일 선택만 두면 정렬·복제가 전부 다섯 번의 반복이 된다.
 *
 * 저장 여부(`dirty` · `bindingsDirty`)도 여기서 센다. 컴포넌트가 각자 세면 어느 하나가 빠뜨렸을 때
 * "저장 안 됨"을 모른 채 페이지를 떠나게 된다.
 *
 * 스토어는 `createTwinEditorStore()` 가 편집 세션마다 하나씩 만든다. 드래그 기준과 되돌리기 기록도 인스턴스의
 * 것이라, 한 페이지에 편집기를 여럿 그려도 서로의 노드 · 선택 · 기록이 섞이지 않는다. React 에는 기대지 않는다
 * (`@/editor/hooks/useTwinEditor` 가 감싼다).
 */
import type {TemporalState} from 'zundo';
import {temporal} from 'zundo';
import {createStore, type StoreApi} from 'zustand/vanilla';

import type {NodeTransform, TransformMode, Vec3} from '@/lib/modeler/types';
import {createTwinNode, type TwinNode, type TwinNodeSource} from '@/lib/twin/document';
import type {ParamValues} from '@/lib/twin/parametric/types';
import type {TwinBindingInput} from '@/schemas/twin';

/** 편집 세션의 값. 되돌리기 기록에 남는 것은 `nodes` 뿐이다. */
export interface TwinEditorSnapshot {
  nodes: TwinNode[];
  /** 선택된 노드 id. 마지막 항목이 짐벌이 붙는 기준 노드다. */
  selectedIds: string[];
  transformMode: TransformMode;
  snap: boolean;
  /** 마지막 저장 이후 노드에 변경이 있었는가. */
  dirty: boolean;
  /**
   * 데이터 연결. 문서와 별개 표라 되돌리기 기록 밖이다 — 배치를 되돌린다고 데이터 연결까지 되돌아가면, 잘못
   * 놓은 설비 하나를 고치다 연결 전체를 잃는다.
   */
  bindings: TwinBindingInput[];
  /** 마지막 저장 이후 데이터 연결에 변경이 있었는가. */
  bindingsDirty: boolean;
}

export interface TwinEditorActions {
  // --- 생성/삭제 ---
  addNode: (source: TwinNodeSource, overrides?: Partial<TwinNode>) => string;
  /**
   * 여러 노드를 **한 번에** 넣는다. 임포트가 `addNode` 를 반복하면 zundo 가 노드마다
   * 한 칸씩 기록해, 도면 하나를 되돌리려면 Ctrl+Z 를 수백 번 눌러야 한다.
   */
  addNodes: (nodes: readonly TwinNode[]) => string[];
  removeSelected: () => void;
  duplicateSelected: () => void;

  // --- 선택 ---
  selectNode: (id: string | null, additive?: boolean) => void;
  selectAll: () => void;
  setTransformMode: (mode: TransformMode) => void;
  toggleSnap: () => void;

  // --- 노드 편집 ---
  renameNode: (id: string, name: string) => void;
  setNodeColor: (id: string, color: string) => void;
  setNodeParams: (id: string, params: ParamValues) => void;
  setNodeVisible: (id: string, visible: boolean) => void;
  setNodeLocked: (id: string, locked: boolean) => void;

  // --- 변형(드래그 3단계) ---
  beginTransform: () => void;
  setNodeTransform: (id: string, transform: NodeTransform) => void;
  commitTransform: (id: string, transform: NodeTransform) => void;

  // --- 정렬 ---
  alignSelected: (axis: 0 | 1 | 2) => void;
  dropSelectedToFloor: () => void;

  // --- 데이터 연결 ---
  /** 데이터 연결을 바꾼다. 되돌리기 기록에 남지 않고 `bindingsDirty` 를 세운다. */
  setBindings: (next: readonly TwinBindingInput[]) => void;

  // --- 문서 ---
  /** 받은 씬으로 편집 상태를 덮는다. 선택 · 바뀜 표시 · 되돌리기 기록을 비운다. */
  loadScene: (input: {
    nodes: readonly TwinNode[];
    bindings: readonly TwinBindingInput[];
  }) => void;
  /**
   * 저장이 끝났다. 보낸 것이 지금 것일 때만 그 바뀜 표시를 걷는다. 저장이 도는 동안의 편집은 저장되지 않았으므로
   * 바뀐 것으로 남는다. 보낸 것은 저장을 시작할 때 세션에서 읽은 배열 그대로다(참조로 견준다. 고칠 때마다 새 배열이
   * 된다).
   */
  markSaved: (sent: TwinEditorSaved) => void;
}

/** 저장이 보낸 것(`markSaved`). */
export interface TwinEditorSaved {
  /** 저장을 시작할 때의 `nodes`. */
  nodes: readonly TwinNode[];
  /** 저장을 시작할 때의 `bindings`. */
  bindings: readonly TwinBindingInput[];
  /**
   * host 가 받은 데이터 연결(씬에 없는 노드의 것을 떨군 목록). 보낸 `bindings` 가 지금 것일 때만 이것으로 바꾼다.
   * 데이터 연결을 보내지 않았으면 주지 않는다.
   */
  savedBindings?: readonly TwinBindingInput[];
}

export type TwinEditorState = TwinEditorSnapshot & TwinEditorActions;

/** 편집 세션 스토어. `temporal` 이 노드의 되돌리기 기록이다. */
export type TwinEditorStore = StoreApi<TwinEditorState> & {
  temporal: StoreApi<TemporalState<{nodes: TwinNode[]}>>;
};

/** 세션을 처음 채울 값. 없으면 빈 씬이다. 처음 값은 바뀜이 아니고 되돌리기 기록에도 없다. */
export interface TwinEditorInit {
  nodes?: readonly TwinNode[];
  bindings?: readonly TwinBindingInput[];
}

function applyTransform(node: TwinNode, t: NodeTransform): TwinNode {
  return {...node, position: t.position, rotation: t.rotation, scale: t.scale};
}

/**
 * 편집 세션의 스토어를 만든다(React · host 없음). 드래그 기준과 되돌리기 기록은 인스턴스마다 따로다. 화면에서는
 * `createTwinEditor` · `useTwinEditor` 가 이것을 감싼 세션을 쓴다.
 */
export function createTwinEditorStore(init: TwinEditorInit = {}): TwinEditorStore {
  /** 드래그를 시작할 때의 노드. 끝날 때 이 값에서 한 번에 넘어가야 되돌리기 한 칸이 된다. */
  let dragBaseline: TwinNode[] | null = null;

  /** UI 전용 상태 변경 — 히스토리에 남기지 않는다. */
  function withoutHistory(mutate: () => void): void {
    const history = store.temporal.getState();
    history.pause();
    mutate();
    history.resume();
  }

  const store: TwinEditorStore = createStore<TwinEditorState>()(
    temporal(
      (set, get) => ({
        nodes: [...(init.nodes ?? [])],
        selectedIds: [],
        transformMode: 'translate',
        snap: true,
        dirty: false,
        bindings: [...(init.bindings ?? [])],
        bindingsDirty: false,

        addNode: (source, overrides) => {
          const node = createTwinNode(source, overrides);
          set({nodes: [...get().nodes, node], selectedIds: [node.id], dirty: true});
          return node.id;
        },

        addNodes: incoming => {
          if (incoming.length === 0) {
            return [];
          }
          const added = incoming.map(node => ({...node}));
          const ids = added.map(node => node.id);
          // set 한 번 = undo 한 칸. 넣은 것을 전부 선택해 두면 사용자가 곧바로
          // 통째로 옮기거나 지울 수 있다.
          set({nodes: [...get().nodes, ...added], selectedIds: ids, dirty: true});
          return ids;
        },

        removeSelected: () => {
          const doomed = new Set(get().selectedIds);
          if (doomed.size === 0) {
            return;
          }
          set({
            nodes: get().nodes.filter(node => !doomed.has(node.id)),
            selectedIds: [],
            dirty: true,
          });
        },

        duplicateSelected: () => {
          const selected = new Set(get().selectedIds);
          const copies = get()
            .nodes.filter(node => selected.has(node.id))
            .map(node =>
              createTwinNode(node.source, {
                name: `${node.name} copy`,
                // 원본 위에 정확히 겹쳐 놓으면 복제됐는지 알 수 없고, 짐벌도 어느
                // 쪽에 붙었는지 보이지 않는다.
                position: [
                  node.position[0] + 0.5,
                  node.position[1],
                  node.position[2] + 0.5,
                ] as Vec3,
                rotation: node.rotation,
                scale: node.scale,
                color: node.color,
              })
            );
          if (copies.length === 0) {
            return;
          }
          set({
            nodes: [...get().nodes, ...copies],
            selectedIds: copies.map(node => node.id),
            dirty: true,
          });
        },

        selectNode: (id, additive = false) => {
          withoutHistory(() => {
            if (id === null) {
              set({selectedIds: []});
              return;
            }
            const current = get().selectedIds;
            if (!additive) {
              set({selectedIds: [id]});
              return;
            }
            set({
              selectedIds: current.includes(id)
                ? current.filter(item => item !== id)
                : [...current, id],
            });
          });
        },

        selectAll: () => {
          withoutHistory(() => {
            set({
              selectedIds: get()
                .nodes.filter(n => !n.locked)
                .map(n => n.id),
            });
          });
        },

        setTransformMode: mode => {
          withoutHistory(() => set({transformMode: mode}));
        },

        toggleSnap: () => {
          withoutHistory(() => set({snap: !get().snap}));
        },

        renameNode: (id, name) => {
          set({
            nodes: get().nodes.map(n => (n.id === id ? {...n, name} : n)),
            dirty: true,
          });
        },

        setNodeColor: (id, color) => {
          set({
            nodes: get().nodes.map(n => (n.id === id ? {...n, color} : n)),
            dirty: true,
          });
        },

        setNodeParams: (id, params) => {
          set({
            nodes: get().nodes.map(node => {
              if (node.id !== id || node.source.kind !== 'parametric') {
                return node;
              }
              return {
                ...node,
                source: {...node.source, params: {...node.source.params, ...params}},
              };
            }),
            dirty: true,
          });
        },

        setNodeVisible: (id, visible) => {
          set({
            nodes: get().nodes.map(n => (n.id === id ? {...n, visible} : n)),
            dirty: true,
          });
        },

        setNodeLocked: (id, locked) => {
          set({
            nodes: get().nodes.map(n => (n.id === id ? {...n, locked} : n)),
            dirty: true,
          });
        },

        beginTransform: () => {
          dragBaseline = get().nodes;
          store.temporal.getState().pause();
        },

        setNodeTransform: (id, transform) => {
          set({
            nodes: get().nodes.map(n =>
              n.id === id ? applyTransform(n, transform) : n
            ),
          });
        },

        commitTransform: (id, transform) => {
          const history = store.temporal.getState();
          if (dragBaseline) {
            set({nodes: dragBaseline});
          }
          dragBaseline = null;
          history.resume();
          set({
            nodes: get().nodes.map(n =>
              n.id === id ? applyTransform(n, transform) : n
            ),
            dirty: true,
          });
        },

        alignSelected: axis => {
          const selected = new Set(get().selectedIds);
          const picked = get().nodes.filter(node => selected.has(node.id));
          if (picked.length < 2) {
            return;
          }
          // 마지막으로 고른 노드에 맞춘다. "기준을 마지막에 클릭한다"가 도면
          // 도구들의 공통 관습이라, 평균으로 모으면 기준이 어디인지 알 수 없다.
          const anchorId = get().selectedIds[get().selectedIds.length - 1];
          const anchor = picked.find(node => node.id === anchorId) ?? picked[0];
          set({
            nodes: get().nodes.map(node => {
              if (!selected.has(node.id) || node.id === anchor.id || node.locked) {
                return node;
              }
              const position = [...node.position] as [number, number, number];
              position[axis] = anchor.position[axis];
              return {...node, position: position as Vec3};
            }),
            dirty: true,
          });
        },

        dropSelectedToFloor: () => {
          const selected = new Set(get().selectedIds);
          if (selected.size === 0) {
            return;
          }
          // 빌더 규약상 에셋의 원점이 발밑이므로, 바닥에 앉히는 것은 y 를 0 으로
          // 되돌리는 일이다. 높이를 따로 재지 않는 이유가 그 규약이다.
          set({
            nodes: get().nodes.map(node =>
              selected.has(node.id) && !node.locked
                ? {...node, position: [node.position[0], 0, node.position[2]] as Vec3}
                : node
            ),
            dirty: true,
          });
        },

        setBindings: next => {
          // 기록에 남는 것은 노드뿐이지만 zundo 는 set 마다 한 칸을 쌓는다. 멈추지 않으면 되돌리기 한 번이
          // 아무것도 바꾸지 않는 칸을 지난다.
          withoutHistory(() => set({bindings: [...next], bindingsDirty: true}));
        },

        loadScene: ({nodes, bindings}) => {
          set({
            nodes: [...nodes],
            bindings: [...bindings],
            selectedIds: [],
            dirty: false,
            bindingsDirty: false,
          });
          store.temporal.getState().clear();
        },

        markSaved: sent => {
          const current = get();
          // 참조가 같으면 저장을 시작한 뒤로 고친 것이 없다(되돌려서 같아진 것도 같은 배열이다).
          const nodesSaved = current.nodes === sent.nodes;
          const bindingsSaved = current.bindings === sent.bindings;
          withoutHistory(() =>
            set({
              ...(nodesSaved && {dirty: false}),
              ...(bindingsSaved && {
                bindingsDirty: false,
                ...(sent.savedBindings && {bindings: [...sent.savedBindings]}),
              }),
            })
          );
        },
      }),
      {
        partialize: state => ({nodes: state.nodes}),
        limit: 100,
      }
    )
  );
  return store;
}
