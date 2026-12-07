import {useState} from 'react';

import {createTwinNode} from '@/lib/twin/document';
import NodeDetails, {type NodeDetailsTab} from '@/components/editor/NodeDetails';
import NodeInspector from '@/components/editor/NodeInspector';

import type {Meta, StoryObj} from '@storybook/react-vite';

const NODE = createTwinNode(
  {kind: 'parametric', builderId: 'conveyor-belt', params: {length: 8}},
  {id: 'n1', name: 'Belt conveyor'}
);

function Details({
  initialTab,
  bindingCount,
  bindingIncomplete,
}: {
  initialTab: NodeDetailsTab;
  bindingCount: number;
  bindingIncomplete: boolean;
}) {
  const [tab, setTab] = useState(initialTab);
  return (
    <div className="w-72 rounded border bg-muted/30">
      <NodeDetails
        tab={tab}
        onTabChange={setTab}
        bindingCount={bindingCount}
        bindingIncomplete={bindingIncomplete}
        properties={<NodeInspector node={NODE} onDelete={() => undefined} />}
        bindings={<p className="p-3 text-sm text-muted-foreground">바인딩</p>}
      />
    </div>
  );
}

const meta = {
  title: 'components/twin/editor/NodeDetails',
  component: Details,
} satisfies Meta<typeof Details>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 펼친 행의 기본 — 속성 탭. */
export const Properties: Story = {
  args: {initialTab: 'properties', bindingCount: 0, bindingIncomplete: false},
};

/** 데이터 연결 탭. 바인딩이 없으면 안내와 추가 단추만 보인다. */
export const Bindings: Story = {
  args: {initialTab: 'bindings', bindingCount: 0, bindingIncomplete: false},
};

/** 빈 칸이 남은 바인딩이 있다 — 속성 탭에서도 개수가 경고색으로 보인다. */
export const IncompleteBindings: Story = {
  args: {initialTab: 'properties', bindingCount: 2, bindingIncomplete: true},
};
