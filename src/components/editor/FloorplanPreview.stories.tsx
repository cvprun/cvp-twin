import FloorplanPreview from '@/components/editor/FloorplanPreview';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/twin/editor/FloorplanPreview',
  component: FloorplanPreview,
  decorators: [
    Story => (
      <div className="h-96 w-96">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof FloorplanPreview>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 방 하나 — 외벽 넷, 문 하나, 창 하나, 기둥 둘. */
export const Room: Story = {
  args: {
    className: 'h-full w-full',
    slab: {center: [6, 4], length: 12, width: 8},
    walls: [
      {a: [0, 0], b: [12, 0], thickness: 0.2},
      {
        a: [12, 0],
        b: [12, 8],
        thickness: 0.2,
        opening: {kind: 'door', offset: 4, width: 0.9},
      },
      {
        a: [12, 8],
        b: [0, 8],
        thickness: 0.2,
        opening: {kind: 'window', offset: 6, width: 2.4},
      },
      {a: [0, 8], b: [0, 0], thickness: 0.2},
      {a: [6, 0], b: [6, 8], thickness: 0.15},
    ],
    columns: [
      {center: [3, 2], profile: 'round', size: 0.4},
      {center: [9, 6], profile: 'square', size: 0.5},
    ],
  },
};

/** 가까운 벽을 못 찾은 문이 빨간 점으로 남는다. */
export const WithUnassigned: Story = {
  args: {
    ...Room.args,
    unassigned: [{kind: 'door', center: [6, 4], width: 0.9}],
  },
};

export const Empty: Story = {
  args: {className: 'h-full w-full'},
};
