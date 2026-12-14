import ViewerNoticeBar from '@/viewer/components/ViewerNoticeBar';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'viewer/components/ViewerNoticeBar',
  component: ViewerNoticeBar,
  args: {message: '기록은 씬마다 20개까지입니다.', onDismiss: () => {}},
} satisfies Meta<typeof ViewerNoticeBar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 기록을 시작하지 못했다 — 닫을 수 있다. */
export const Dismissable: Story = {};

/** 세그먼트를 올리지 못했다 — 다시 올리면 걷히므로 닫기 단추가 없다. */
export const Persistent: Story = {
  args: {message: '세그먼트를 올리지 못했습니다.', onDismiss: undefined},
};
