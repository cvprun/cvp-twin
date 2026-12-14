import ViewerSkeleton from '@/viewer/components/ViewerSkeleton';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'viewer/components/ViewerSkeleton',
  component: ViewerSkeleton,
  parameters: {layout: 'fullscreen'},
  decorators: [
    Story => (
      <div className="flex h-[32rem] flex-col">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ViewerSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 씬을 받는 동안의 뷰어 틀. 캔버스 자리는 옅은 빛 상자, 보기 메뉴 자리만 골격이다. */
export const Default: Story = {};
