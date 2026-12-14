import LeaveConfirmDialog from '@/editor/components/LeaveConfirmDialog';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'editor/components/LeaveConfirmDialog',
  component: LeaveConfirmDialog,
  args: {open: true, onConfirm: () => {}, onCancel: () => {}},
} satisfies Meta<typeof LeaveConfirmDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 저장하지 않은 변경을 들고 나가기 · 뷰어로 가기를 눌렀다. */
export const Open: Story = {};
