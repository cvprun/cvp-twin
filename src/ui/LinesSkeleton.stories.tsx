import LinesSkeleton from '@/ui/LinesSkeleton';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'skeletons/LinesSkeleton',
  component: LinesSkeleton,
  decorators: [
    Story => (
      <div className="max-w-xl p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof LinesSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const FiveLines: Story = {args: {lines: 5}};

/** 로그 터미널 안. */
export const Terminal: Story = {
  args: {tone: 'terminal', lines: 6},
  decorators: [
    Story => (
      <div className="rounded-md bg-[#09090b] p-4">
        <Story />
      </div>
    ),
  ],
};
