import FloorplanImportDialog from '@/components/editor/FloorplanImportDialog';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/twin/editor/FloorplanImportDialog',
  component: FloorplanImportDialog,
} satisfies Meta<typeof FloorplanImportDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 열린 직후 — 도면을 고르기 전. 레이어 표·미리보기는 실제 DXF 를 읽어야
 * 나타나므로 스토리로는 재현하지 않는다.
 */
export const Open: Story = {
  args: {open: true},
};

export const Closed: Story = {
  args: {open: false},
};
