import ModelImportDialog from '@/components/editor/ModelImportDialog';
import {withHost} from '@/host/story';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'components/twin/editor/ModelImportDialog',
  component: ModelImportDialog,
  // 올리기는 host 의 `models.useImportModel` 이다(가짜 host 는 메모리에 둔다).
  decorators: [withHost()],
} satisfies Meta<typeof ModelImportDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * 열린 직후 — 파일을 고르기 전. 검사 결과·미리보기는 파일을 고른 뒤에 나타나며,
 * 실제 GLB 파싱이 필요해 스토리로는 재현하지 않는다.
 */
export const Open: Story = {
  args: {open: true},
};

export const Closed: Story = {
  args: {open: false},
};
