import SelectionToolbar from '@/editor/components/SelectionToolbar';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'editor/components/SelectionToolbar',
  component: SelectionToolbar,
  args: {
    onDuplicate: () => {},
    onDropToFloor: () => {},
    onAlign: () => {},
    onDelete: () => {},
  },
} satisfies Meta<typeof SelectionToolbar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 무엇을 고르면 캔버스 왼쪽 아래(씬 도구 막대 옆)에 나온다. */
export const Default: Story = {};

/** 처리기를 준 단추만 그린다. */
export const DeleteOnly: Story = {
  args: {onDuplicate: undefined, onDropToFloor: undefined, onAlign: undefined},
};
