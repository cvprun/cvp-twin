import {useState} from 'react';

import TwinEnterSiteMenu, {
  type TwinEnterSiteMenuProps,
} from '@/viewer/components/TwinEnterSiteMenu';
import {createTwinNode} from '@/lib/twin/document';
import type {TwinBinding} from '@/types/twin';

import type {Meta, StoryObj} from '@storybook/react-vite';

const people = [
  createTwinNode(
    {kind: 'parametric', builderId: 'worker', params: {}},
    {id: 'w1', name: 'Line worker'}
  ),
  createTwinNode(
    {kind: 'parametric', builderId: 'supervisor', params: {}},
    {id: 's1', name: 'Shift supervisor'}
  ),
];

const walking: TwinBinding[] = [
  {
    id: 'b1',
    nodeId: 'w1',
    slot: 'position',
    kind: 'value',
    key: 'w1.position',
    target: {initial: 0},
    rules: {},
  },
];

function Interactive(props: Partial<TwinEnterSiteMenuProps>) {
  const [spawnChoice, setSpawnChoice] = useState<string | null>('w1');
  const [follow, setFollow] = useState(false);
  const [active, setActive] = useState<TwinEnterSiteMenuProps['active']>(null);
  return (
    <TwinEnterSiteMenu
      className="absolute right-3 top-3"
      nodes={people}
      bindings={walking}
      spawnChoice={spawnChoice}
      onSpawnChoice={setSpawnChoice}
      follow={follow}
      onFollowChange={setFollow}
      active={active}
      onEnter={mode => setActive({mode, avatarId: spawnChoice, follow})}
      onExit={() => setActive(null)}
      {...props}
    />
  );
}

const meta = {
  title: 'viewer/components/TwinEnterSiteMenu',
  component: Interactive,
  decorators: [
    Story => (
      <div className="relative h-56 w-[32rem] rounded-md bg-slate-900">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Interactive>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoHeadset: Story = {};

export const HeadsetAvailable: Story = {args: {xrSupported: true}};

export const NoPeople: Story = {args: {nodes: []}};

export const Immersed: Story = {
  args: {active: {mode: 'desktop', avatarId: 'w1', follow: false}},
};
