import EditorSkeleton from '@/editor/components/EditorSkeleton';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'editor/components/EditorSkeleton',
  component: EditorSkeleton,
  parameters: {layout: 'fullscreen'},
  decorators: [
    Story => (
      <div className="flex h-[32rem] flex-col">
        <Story />
      </div>
    ),
  ],
  args: {sidebarWidth: 288},
} satisfies Meta<typeof EditorSkeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 씬을 받는 동안의 편집기 틀. 목록 · 사이드바는 넓은 화면에서만 보인다. */
export const Default: Story = {};
