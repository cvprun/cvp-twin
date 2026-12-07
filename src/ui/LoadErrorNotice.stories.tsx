import LoadErrorNotice from '@/ui/LoadErrorNotice';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'feedback/LoadErrorNotice',
  component: LoadErrorNotice,
  args: {onRetry: () => {}},
  decorators: [
    Story => (
      <div className="max-w-2xl space-y-3 p-4">
        <Story />
        <div className="rounded-md border border-border bg-card p-4 text-sm">
          받아 둔 내용은 그대로 남는다.
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof LoadErrorNotice>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const NoRetry: Story = {
  args: {onRetry: undefined},
};
