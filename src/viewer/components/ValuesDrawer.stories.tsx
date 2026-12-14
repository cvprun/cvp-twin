import type {TwinNode} from '@/lib/twin/document';
import type {TwinNodeReading} from '@/lib/twin/readings';
import ValuesDrawer from '@/viewer/components/ValuesDrawer';

import type {Meta, StoryObj} from '@storybook/react-vite';

const OVEN = {
  id: 'oven-1',
  name: '오븐',
  source: {kind: 'parametric', builderId: 'machine-cabinet', params: {}},
} as TwinNode;

const READINGS: TwinNodeReading[] = [
  {nodeId: 'oven-1', nodeName: '오븐', slot: 'temp', status: 'warn', label: '82 °C'},
  {nodeId: 'oven-1', nodeName: '오븐', slot: 'door', status: 'ok', label: '닫힘'},
];

const meta = {
  title: 'viewer/components/ValuesDrawer',
  component: ValuesDrawer,
  decorators: [
    Story => (
      <div className="flex h-96 justify-end">
        <Story />
      </div>
    ),
  ],
  args: {node: OVEN, readings: READINGS, onCloseNode: () => {}},
} satisfies Meta<typeof ValuesDrawer>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 고른 노드의 읽기. */
export const FocusedNode: Story = {};

/** 고른 노드가 데이터를 읽지 않는다. */
export const NoBindings: Story = {args: {readings: []}};

/** 값 패널(자리 표시)과 고른 노드. */
export const WithValues: Story = {
  args: {values: <section className="p-3 text-sm">값 패널</section>},
};
