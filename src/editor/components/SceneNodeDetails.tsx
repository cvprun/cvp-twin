import BindingPanel from '@/editor/components/BindingPanel';
import type {BindingScreenImages} from '@/editor/components/BindingTargets';
import NodeDetails, {type NodeDetailsTab} from '@/editor/components/NodeDetails';
import NodeInspector from '@/editor/components/NodeInspector';
import type {NodeTransform, Vec3} from '@/lib/modeler/types';
import type {TwinNode} from '@/lib/twin/document';
import type {NodeBindingSummary} from '@/lib/twin/editor-bindings';
import {nodeHasScreen} from '@/lib/twin/node-screen';
import type {ParamValues} from '@/lib/twin/parametric/types';
import type {TwinBindingInput} from '@/schemas/twin';
import type {TwinModel} from '@/types/twin';

export interface SceneNodeDetailsProps {
  /** 펼친 행의 노드. 편집은 고른 노드가 아니라 이 노드에 건다. */
  node: TwinNode;
  /** 서브탭(속성 · 데이터 연결). */
  tab?: NodeDetailsTab;
  onTabChange?: (tab: NodeDetailsTab) => void;
  /** 이 노드의 데이터 연결 요약(`bindingSummaryOf`). 없으면 연결이 없다. */
  summary?: NodeBindingSummary;
  /** 올린 모델 목록. `model` 노드의 이름 · 치수를 여기서 찾는다. */
  models?: readonly TwinModel[];
  /** 씬 전체의 바인딩. 데이터 연결 탭이 이 노드 것만 걸러 보인다. */
  bindings?: readonly TwinBindingInput[];
  /** 화면 이미지 바인딩이 고를 그림. 없으면 화면 이미지 종류가 없다. */
  screenImages?: BindingScreenImages;
  /** 읽기 전용이면 데이터 연결을 고칠 수 없다. */
  readOnly?: boolean;
  onRename?: (id: string, name: string) => void;
  /** 속성 칸의 위치 · 회전 · 크기. 고치지 않은 축은 노드의 지금 값으로 채워 변형 하나로 넘긴다. */
  onTransform?: (id: string, transform: NodeTransform) => void;
  onParams?: (id: string, params: ParamValues) => void;
  /** 없으면 삭제 단추가 없다(읽기 전용). */
  onDelete?: (id: string) => void;
  onBindingsChange?: (next: TwinBindingInput[]) => void;
}

/**
 * 오브젝트 목록에서 펼친 행의 본문(`SceneTree` 의 `renderDetails`) — 속성(`NodeInspector`)과 데이터
 * 연결(`BindingPanel`)을 서브탭(`NodeDetails`)으로 묶는다. 처리기는 노드 id 를 함께 받으므로 편집 세션의 액션을
 * 그대로 넘길 수 있다.
 */
export default function SceneNodeDetails({
  node,
  tab,
  onTabChange,
  summary,
  models,
  bindings,
  screenImages,
  readOnly = false,
  onRename,
  onTransform,
  onParams,
  onDelete,
  onBindingsChange,
}: SceneNodeDetailsProps) {
  return (
    <NodeDetails
      tab={tab}
      onTabChange={onTabChange}
      bindingCount={summary?.count ?? 0}
      bindingIncomplete={summary?.incomplete ?? false}
      properties={
        <NodeInspector
          node={node}
          models={models}
          onRename={name => onRename?.(node.id, name)}
          onTransform={patch => {
            onTransform?.(node.id, {
              position: (patch.position ?? node.position) as Vec3,
              rotation: (patch.rotation ?? node.rotation) as Vec3,
              scale: (patch.scale ?? node.scale) as Vec3,
            });
          }}
          onParams={params => onParams?.(node.id, params)}
          onDelete={onDelete && (() => onDelete(node.id))}
        />
      }
      bindings={
        <BindingPanel
          nodeId={node.id}
          nodeName={node.name}
          bindings={bindings}
          readOnly={readOnly}
          hasScreen={nodeHasScreen(node)}
          screenImages={screenImages}
          onChange={onBindingsChange}
        />
      }
    />
  );
}
