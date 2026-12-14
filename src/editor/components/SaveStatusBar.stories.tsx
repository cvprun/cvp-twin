import SaveStatusBar from '@/editor/components/SaveStatusBar';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'editor/components/SaveStatusBar',
  component: SaveStatusBar,
  args: {onReload: () => {}, onOverwrite: () => {}},
} satisfies Meta<typeof SaveStatusBar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 저장 실패. */
export const Failed: Story = {args: {error: '네트워크에 연결하지 못했습니다.'}};

/** 남이 먼저 저장했다. */
export const Conflict: Story = {args: {conflict: {version: 7}}};
