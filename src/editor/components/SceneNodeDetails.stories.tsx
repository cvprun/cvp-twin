import {useState} from 'react';

import type {NodeDetailsTab} from '@/editor/components/NodeDetails';
import SceneNodeDetails from '@/editor/components/SceneNodeDetails';
import {createTwinNode} from '@/lib/twin/document';
import type {TwinBindingInput} from '@/schemas/twin';

import type {Meta, StoryObj} from '@storybook/react-vite';

const NODE = createTwinNode(
  {kind: 'parametric', builderId: 'conveyor-belt', params: {length: 8}},
  {id: 'n1', name: 'Belt conveyor'}
);

function Details({
  initialTab,
  readOnly,
}: {
  initialTab: NodeDetailsTab;
  readOnly: boolean;
}) {
  const [tab, setTab] = useState(initialTab);
  const [bindings, setBindings] = useState<TwinBindingInput[]>([]);
  return (
    <div className="w-80 rounded border bg-muted/30">
      <SceneNodeDetails
        node={NODE}
        tab={tab}
        onTabChange={setTab}
        bindings={bindings}
        readOnly={readOnly}
        onDelete={readOnly ? undefined : () => {}}
        onBindingsChange={setBindings}
      />
    </div>
  );
}

const meta = {
  title: 'editor/components/SceneNodeDetails',
  component: Details,
  args: {initialTab: 'properties', readOnly: false},
} satisfies Meta<typeof Details>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 펼친 행의 속성 탭. */
export const Properties: Story = {};

/** 데이터 연결 탭 — 추가하면 이 노드의 바인딩이 생긴다. */
export const Bindings: Story = {args: {initialTab: 'bindings'}};

/** 읽기 전용 — 삭제 단추가 없고 데이터 연결을 고칠 수 없다. */
export const ReadOnly: Story = {args: {readOnly: true}};
