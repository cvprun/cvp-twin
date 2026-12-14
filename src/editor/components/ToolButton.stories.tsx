import {Copy, Magnet} from 'lucide-react';

import ToolButton from '@/editor/components/ToolButton';
import {TooltipProvider} from '@/ui/tooltip';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'editor/components/ToolButton',
  component: ToolButton,
  decorators: [
    Story => (
      <TooltipProvider delayDuration={300}>
        <div className="inline-flex rounded-lg border bg-background/95 p-1 shadow-sm">
          <Story />
        </div>
      </TooltipProvider>
    ),
  ],
  args: {label: '복제', icon: Copy, onClick: () => {}},
} satisfies Meta<typeof ToolButton>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 실행 버튼 — 누름 상태가 없다. */
export const Action: Story = {};

/** 켜고 끄는 토글이 켜진 상태. */
export const Pressed: Story = {args: {label: '스냅', icon: Magnet, pressed: true}};
