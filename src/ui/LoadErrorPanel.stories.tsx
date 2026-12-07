import LoadErrorPanel from '@/ui/LoadErrorPanel';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'feedback/LoadErrorPanel',
  component: LoadErrorPanel,
  tags: ['autodocs'],
  args: {onRetry: () => {}},
  decorators: [
    Story => (
      <div className="max-w-3xl p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof LoadErrorPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 목록 · 상세의 결과 자리 전체. */
export const Default: Story = {};

/** 카드 · 대화상자 · 사이드 패널 안. */
export const Compact: Story = {
  args: {size: 'compact'},
  decorators: [
    Story => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
};

/** 로그 터미널 안 — 바탕이 늘 어둡다. */
export const Terminal: Story = {
  args: {surface: 'terminal'},
  decorators: [
    Story => (
      <div className="h-72 rounded-md bg-[#09090b] p-4 font-mono text-xs text-zinc-200">
        <Story />
      </div>
    ),
  ],
};

/** 다시 시도할 수 없는 자리(공개 화면의 만료 등). */
export const NoRetry: Story = {
  args: {onRetry: undefined},
};
