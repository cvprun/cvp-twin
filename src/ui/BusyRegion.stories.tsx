import BusyRegion from '@/ui/BusyRegion';
import ShimmerBlock from '@/ui/ShimmerBlock';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'feedback/BusyRegion',
  component: BusyRegion,
  args: {
    label: '런 목록을 불러오는 중…',
    className: 'max-w-xl space-y-3 p-4',
    children: (
      <>
        <ShimmerBlock className="h-4 w-48" />
        <ShimmerBlock className="h-3 w-full" delayMs={100} />
        <ShimmerBlock className="h-3 w-3/4" delayMs={200} />
      </>
    ),
  },
} satisfies Meta<typeof BusyRegion>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 골격만 보이고, 무엇을 기다리는지는 숨은 문구가 한 번 알린다. */
export const Default: Story = {};
