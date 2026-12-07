import {type ReactNode} from 'react';

import {AlertCircle, FileText, RefreshCw, WifiOff} from 'lucide-react';

import StatePanel from '@/ui/StatePanel';
import {Button} from '@/ui/button';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'feedback/StatePanel',
  component: StatePanel,
  tags: ['autodocs'],
  args: {title: ''},
} satisfies Meta<typeof StatePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 로그 터미널과 같은 바탕 · 높이. */
function TerminalFrame({children}: {children: ReactNode}) {
  return (
    <div className="h-80 rounded-md bg-[#09090b] p-4 font-mono text-xs text-zinc-200">
      {children}
    </div>
  );
}

export const CardNeutral: Story = {
  args: {
    icon: <WifiOff />,
    title: '에이전트가 오프라인입니다',
    description:
      '저장소는 에이전트 머신에 있어 에이전트가 접속해 있을 때만 측정할 수 있습니다. 다시 접속하면 자동으로 측정합니다.',
  },
};

export const CardDanger: Story = {
  args: {
    tone: 'danger',
    icon: <AlertCircle />,
    title: '사용량을 측정하지 못했습니다',
    description: '에이전트가 60초 안에 응답하지 않았습니다.',
    action: (
      <Button size="sm">
        <RefreshCw />
        다시 측정
      </Button>
    ),
  },
};

export const TerminalDanger: Story = {
  args: {
    surface: 'terminal',
    tone: 'danger',
    icon: <AlertCircle />,
    title: '로그를 불러오지 못했습니다',
    description: '네트워크 연결을 확인한 뒤 다시 시도하세요.',
    action: (
      <Button size="sm" variant="secondary">
        <RefreshCw />
        다시 시도
      </Button>
    ),
  },
  decorators: [
    Story => (
      <TerminalFrame>
        <Story />
      </TerminalFrame>
    ),
  ],
};

export const TerminalNeutral: Story = {
  args: {
    surface: 'terminal',
    icon: <FileText />,
    title: '이 날짜의 로그가 비어 있습니다',
  },
  decorators: [
    Story => (
      <TerminalFrame>
        <Story />
      </TerminalFrame>
    ),
  ],
};

/** 카드 · 대화상자 안 — 여백 · 아이콘 · 제목을 줄인다. */
export const Compact: Story = {
  args: {
    tone: 'danger',
    size: 'compact',
    icon: <AlertCircle />,
    title: '불러오지 못했습니다',
    description: '네트워크 연결을 확인한 뒤 다시 시도하세요.',
    action: (
      <Button variant="outline" size="sm">
        <RefreshCw className="mr-1.5 size-4" />
        다시 시도
      </Button>
    ),
  },
  decorators: [
    Story => (
      <div className="max-w-sm">
        <Story />
      </div>
    ),
  ],
};
