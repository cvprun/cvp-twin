import EditorHeaderActions from '@/editor/components/EditorHeaderActions';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'editor/components/EditorHeaderActions',
  component: EditorHeaderActions,
  args: {onSave: () => {}, onOpenViewer: () => {}, onExit: () => {}},
} satisfies Meta<typeof EditorHeaderActions>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 바뀐 것이 없다. */
export const Clean: Story = {};

/** 저장하지 않은 변경이 있다. */
export const Dirty: Story = {args: {dirty: true}};

/** 저장 중 — 단추가 돌고 눌리지 않는다. */
export const Saving: Story = {args: {dirty: true, saving: true}};

/** 쓸 수 없는 씬 — 저장 단추가 없다. */
export const ReadOnly: Story = {args: {onSave: undefined}};
