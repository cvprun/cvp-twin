import TwinViewMenu from '@/components/TwinViewMenu';
import {createTwinNode} from '@/lib/twin/document';

import type {Meta, StoryObj} from '@storybook/react-vite';

const cameras = [
  createTwinNode(
    {kind: 'parametric', builderId: 'scene-camera', params: {fov: 50}},
    {id: 'cam1', name: 'Dock camera'}
  ),
  createTwinNode(
    {kind: 'parametric', builderId: 'scene-camera', params: {fov: 35}},
    {id: 'cam2', name: 'Line overview'}
  ),
];

const meta = {
  title: 'components/twin/TwinViewMenu',
  component: TwinViewMenu,
  decorators: [
    Story => (
      <div className="relative h-40 w-[32rem] rounded-md bg-slate-900">
        <Story />
      </div>
    ),
  ],
  args: {className: 'absolute right-3 top-3'},
} satisfies Meta<typeof TwinViewMenu>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoCameras: Story = {args: {nodes: []}};

export const WithCameras: Story = {args: {nodes: cameras, hasSelection: true}};

export const LookingThroughCamera: Story = {
  args: {nodes: cameras, activeCameraId: 'cam2'},
};

export const Editor: Story = {
  args: {nodes: cameras, hasSelection: true, onAlignCameraToView: () => {}},
};
