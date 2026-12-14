import EntryDeleteDialog from '@/viewer/components/EntryDeleteDialog';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'viewer/components/EntryDeleteDialog',
  component: EntryDeleteDialog,
  args: {
    kind: 'recording',
    entry: {name: '11/17 09:00'},
    onCancel: () => {},
    onConfirm: () => {},
  },
} satisfies Meta<typeof EntryDeleteDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 되감기에서 고른 기록을 지우기 전. */
export const Recording: Story = {};

/** What-if 에서 고른 각본을 지우기 전. */
export const Scenario: Story = {args: {kind: 'scenario', entry: {name: '야간 교대'}}};

/** 지우는 중. */
export const Deleting: Story = {args: {deleting: true}};

/** 지우지 못했다 — 이유를 보이고 연 채로 둔다. */
export const Failed: Story = {args: {error: '권한이 없습니다.'}};
