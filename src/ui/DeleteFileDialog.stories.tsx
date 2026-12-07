import DeleteFileDialog from '@/ui/DeleteFileDialog';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/storage/DeleteFileDialog',
  component: DeleteFileDialog,
} satisfies Meta<typeof DeleteFileDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    open: true,
    fileName: 'conveyor-line.glb',
    isDeleting: false,
  },
};

export const Deleting: Story = {
  args: {
    open: true,
    fileName: 'conveyor-line.glb',
    isDeleting: true,
  },
};

/** 지우지 못했다 — 이유를 보이고 '취소' 로 닫을 수 있다. 다시 지울 수 없으면 삭제 단추를 끈다. */
export const Failed: Story = {
  args: {
    open: true,
    fileName: 'conveyor-line.glb',
    error: 'The storage is not reachable. Try again in a moment.',
    confirmDisabled: true,
  },
};
