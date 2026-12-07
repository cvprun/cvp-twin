import {useState} from 'react';

import {createTwinNode, type TwinNode} from '@/lib/twin/document';
import NodeDetails, {type NodeDetailsTab} from '@/components/editor/NodeDetails';
import NodeInspector from '@/components/editor/NodeInspector';
import SceneTree from '@/components/editor/SceneTree';

import type {Meta, StoryObj} from '@storybook/react-vite';

const NODES: TwinNode[] = [
  createTwinNode({kind: 'asset', slug: 'kenney-press'}, {id: 'n1', name: 'Press #1'}),
  createTwinNode(
    {kind: 'parametric', builderId: 'conveyor-belt', params: {}},
    {id: 'n2', name: 'Belt A'}
  ),
  createTwinNode(
    {kind: 'parametric', builderId: 'pallet-rack', params: {}},
    {id: 'n3', name: 'Rack (hidden)', visible: false}
  ),
  createTwinNode(
    {kind: 'primitive', primitive: 'box', params: {}},
    {id: 'n4', name: 'Wall (locked)', locked: true}
  ),
];

const SUMMARY = new Map([
  ['n1', {count: 2, incomplete: false}],
  ['n2', {count: 1, incomplete: true}],
]);

/**
 * 페이지와 같은 조립 — 고르면 그 행이 펼쳐지고, 화살표로 접고 펼친다. 상세는 속성과
 * 데이터 연결 서브탭이다(데이터 연결 본문은 이 스토리에서 비워 둔다).
 */
function Sidebar({
  initialSelected,
  initialUnfolded,
}: {
  initialSelected: string[];
  initialUnfolded: string[];
}) {
  const [nodes, setNodes] = useState(NODES);
  const [selectedIds, setSelectedIds] = useState(initialSelected);
  const [unfoldedIds, setUnfoldedIds] = useState(initialUnfolded);
  const [tab, setTab] = useState<NodeDetailsTab>('properties');
  const patch = (id: string, change: Partial<TwinNode>) =>
    setNodes(current =>
      current.map(node => (node.id === id ? {...node, ...change} : node))
    );
  return (
    <div className="flex h-[36rem] w-80 flex-col border bg-sidebar">
      <SceneTree
        className="min-h-0 flex-1"
        nodes={nodes}
        selectedIds={selectedIds}
        unfoldedIds={unfoldedIds}
        bindingSummary={SUMMARY}
        onSelect={id => {
          setSelectedIds([id]);
          setUnfoldedIds([id]);
        }}
        onToggleUnfold={id =>
          setUnfoldedIds(current =>
            current.includes(id)
              ? current.filter(item => item !== id)
              : [...current, id]
          )
        }
        onToggleVisible={id => {
          const node = nodes.find(item => item.id === id);
          patch(id, {visible: !node?.visible});
        }}
        onToggleLocked={id => {
          const node = nodes.find(item => item.id === id);
          patch(id, {locked: !node?.locked});
        }}
        renderDetails={node => (
          <NodeDetails
            tab={tab}
            onTabChange={setTab}
            bindingCount={SUMMARY.get(node.id)?.count ?? 0}
            bindingIncomplete={SUMMARY.get(node.id)?.incomplete ?? false}
            properties={
              <NodeInspector
                node={node}
                onRename={name => patch(node.id, {name})}
                onDelete={() => undefined}
              />
            }
            bindings={null}
          />
        )}
      />
    </div>
  );
}

const meta = {
  title: 'components/twin/editor/SceneTree',
  component: Sidebar,
} satisfies Meta<typeof Sidebar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {
  render: () => (
    <div className="h-96 w-72 border bg-sidebar">
      <SceneTree className="h-full" nodes={[]} />
    </div>
  ),
  args: {initialSelected: [], initialUnfolded: []},
};

/** 아무것도 고르지 않았다 — 행만 있고 모두 접혀 있다. */
export const Populated: Story = {
  args: {initialSelected: [], initialUnfolded: []},
};

/** 컨베이어를 골랐다 — 그 행 아래에 파라미터까지 펼쳐진다. */
export const SelectedUnfolded: Story = {
  args: {initialSelected: ['n2'], initialUnfolded: ['n2']},
};
