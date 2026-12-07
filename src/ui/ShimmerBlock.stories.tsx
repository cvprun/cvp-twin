import ShimmerBlock from '@/ui/ShimmerBlock';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'feedback/ShimmerBlock',
  component: ShimmerBlock,
  tags: ['autodocs'],
  args: {className: 'h-4 w-48'},
} satisfies Meta<typeof ShimmerBlock>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Surface: Story = {
  decorators: [
    Story => (
      <div className="rounded-md border border-border bg-card p-5">
        <Story />
      </div>
    ),
  ],
};

export const Terminal: Story = {
  args: {tone: 'terminal', className: 'h-3 w-64'},
  decorators: [
    Story => (
      <div className="rounded-md bg-[#09090b] p-4">
        <Story />
      </div>
    ),
  ],
};

const LINE_WIDTHS = ['w-56', 'w-72', 'w-40', 'w-64', 'w-48'];

/** 지연을 150ms 씩 늘려 막대마다 빛이 조금씩 늦게 지나간다. */
export const StaggeredLines: Story = {
  render: () => (
    <div className="space-y-3 rounded-md border border-border bg-card p-5">
      {LINE_WIDTHS.map((width, i) => (
        <ShimmerBlock key={width} className={`h-3.5 ${width}`} delayMs={i * 150} />
      ))}
    </div>
  ),
};
