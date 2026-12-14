import ScenePhaseFrame from '@/scene/ScenePhaseFrame';
import ViewerSkeleton from '@/viewer/components/ViewerSkeleton';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'scene/ScenePhaseFrame',
  component: ScenePhaseFrame,
  parameters: {layout: 'fullscreen'},
  decorators: [
    Story => (
      <div className="h-[32rem]">
        <Story />
      </div>
    ),
  ],
  args: {phase: 'loading', skeleton: <ViewerSkeleton />, onRetry: () => {}},
} satisfies Meta<typeof ScenePhaseFrame>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 받는 중 — 제목 줄의 이름 자리와 본문이 골격이다. */
export const Loading: Story = {};

/** 받지 못했다 — 다시 시도를 묻는다. */
export const Failed: Story = {args: {phase: 'failed'}};

/** 조회는 끝났는데 씬이 없다. */
export const NotFound: Story = {args: {phase: 'ready'}};
