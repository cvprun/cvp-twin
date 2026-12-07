/**
 * 트윈 에디터 씬 그래프 스토어 (zustand + zundo).
 *
 * 모델러 스토어(`stores/modeler.ts`)와 같은 3단계 변형 규약(begin/set/commit)을
 * 쓴다 — 드래그 한 번이 undo 한 스텝이어야 한다는 요구가 같기 때문이다. 다른 점은
 * 둘이다.
 *
 * 1. 노드가 `TwinNode` 다 — 프리미티브 말고 카탈로그 에셋·파라메트릭 빌더도 담는다.
 * 2. **다중 선택**을 지원한다. 배치 작업은 "이 다섯 개를 X 로 정렬"처럼 여럿을 한꺼번에
 *    다루는 일이 기본이라, 단일 선택만 두면 정렬·복제가 전부 다섯 번의 반복이 된다.
 *
 * 저장 여부(`dirty`)도 여기서 센다. 컴포넌트가 각자 세면 어느 하나가 빠뜨렸을 때
 * "저장 안 됨"을 모른 채 페이지를 떠나게 된다.
 */
import {temporal} from 'zundo';
import {create} from 'zustand';

import type {NodeTransform, TransformMode, Vec3} from '@/lib/modeler/types';
import {createTwinNode, type TwinNode, type TwinNodeSource} from '@/lib/twin/document';
import type {ParamValues} from '@/lib/twin/parametric/types';

export interface TwinEditorState {
  nodes: TwinNode[];
  /** 선택된 노드 id. 마지막 항목이 짐벌이 붙는 기준 노드다. */
  selectedIds: string[];
  transformMode: TransformMode;
  snap: boolean;
  /** 마지막 저장 이후 변경이 있었는가. */
  dirty: boolean;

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

  // --- 문서 ---
  loadNodes: (nodes: TwinNode[]) => void;
  markSaved: () => void;
  clear: () => void;
}

const SNAP_TRANSLATE = 0.25;
const SNAP_ROTATE_DEG = 15;
const SNAP_SCALE = 0.1;

/** 스냅 단위. 회전 15° 는 설비가 라인에 직각·45° 로 붙는 현장 관습에서 왔다. */
export const TWIN_SNAP_STEPS = {
  translate: SNAP_TRANSLATE,
  rotateDeg: SNAP_ROTATE_DEG,
  scale: SNAP_SCALE,
} as const;

function applyTransform(node: TwinNode, t: NodeTransform): TwinNode {
  return {...node, position: t.position, rotation: t.rotation, scale: t.scale};
}

let dragBaseline: TwinNode[] | null = null;

/** UI 전용 상태 변경 — 히스토리에 남기지 않는다. */
function withoutHistory(mutate: () => void): void {
  const temporal = useTwinEditorStore.temporal.getState();
  temporal.pause();
  mutate();
  temporal.resume();
}

export const useTwinEditorStore = create<TwinEditorState>()(
  temporal(
    (set, get) => ({
      nodes: [],
      selectedIds: [],
      transformMode: 'translate',
      snap: true,
      dirty: false,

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
        useTwinEditorStore.temporal.getState().pause();
      },

      setNodeTransform: (id, transform) => {
        set({
          nodes: get().nodes.map(n => (n.id === id ? applyTransform(n, transform) : n)),
        });
      },

      commitTransform: (id, transform) => {
        const temporal = useTwinEditorStore.temporal.getState();
        if (dragBaseline) {
          set({nodes: dragBaseline});
        }
        dragBaseline = null;
        temporal.resume();
        set({
          nodes: get().nodes.map(n => (n.id === id ? applyTransform(n, transform) : n)),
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

      loadNodes: nodes => {
        set({nodes, selectedIds: [], dirty: false});
        useTwinEditorStore.temporal.getState().clear();
      },

      markSaved: () => {
        withoutHistory(() => set({dirty: false}));
      },

      clear: () => {
        set({nodes: [], selectedIds: [], dirty: false});
        useTwinEditorStore.temporal.getState().clear();
      },
    }),
    {
      partialize: state => ({nodes: state.nodes}),
      limit: 100,
    }
  )
);
