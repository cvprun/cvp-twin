import TwinImmersiveOverlay from '@/viewer/components/TwinImmersiveOverlay';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'viewer/components/TwinImmersiveOverlay',
  component: TwinImmersiveOverlay,
  decorators: [
    Story => (
      <div className="relative h-80 w-[40rem] rounded-md bg-slate-900">
        <Story />
      </div>
    ),
  ],
  args: {onResume: () => {}, onLeave: () => {}},
} satisfies Meta<typeof TwinImmersiveOverlay>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Start: Story = {args: {phase: 'start'}};

export const Paused: Story = {args: {phase: 'paused'}};
