import {createTwinNode} from '@/lib/twin/document';
import NodeInspector from '@/components/editor/NodeInspector';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/twin/editor/NodeInspector',
  component: NodeInspector,
} satisfies Meta<typeof NodeInspector>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {args: {node: null}};

export const Parametric: Story = {
  args: {
    node: createTwinNode(
      {kind: 'parametric', builderId: 'conveyor-belt', params: {length: 8}},
      {name: 'Belt conveyor'}
    ),
  },
};

export const CatalogAsset: Story = {
  args: {node: createTwinNode({kind: 'asset', slug: 'kenney-press'})},
};

/** 페이지가 넘기는 모양 — 표시·잠금은 오브젝트 행에 있어 삭제 단추만 남는다. */
export const WithDelete: Story = {
  args: {
    node: createTwinNode({kind: 'parametric', builderId: 'pallet-rack', params: {}}),
    onDelete: () => undefined,
  },
  decorators: [
    Story => (
      <div className="w-72 rounded border bg-muted/30">
        <Story />
      </div>
    ),
  ],
};
