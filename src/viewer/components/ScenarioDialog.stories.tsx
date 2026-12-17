import ScenarioDialog from '@/viewer/components/ScenarioDialog';

import type {Meta, StoryObj} from '@storybook/react-vite';

const meta = {
  title: 'viewer/components/ScenarioDialog',
  component: ScenarioDialog,
  args: {
    open: true,
    valueKeys: ['line1.speed', 'line1.temp', 'press.state'],
    onOpenChange: () => {},
    onSubmit: () => {},
  },
} satisfies Meta<typeof ScenarioDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 새 각본. 이벤트가 아직 없다. */
export const New: Story = {};

/** 고칠 각본. 종류마다 입력 칸이 다르다. */
export const Editing: Story = {
  args: {
    scenario: {
      id: 's-night',
      name: '야간 교대',
      description: '',
      spec: {
        version: 1,
        durationMs: 120_000,
        seed: 7,
        initial: {},
        events: [
          {kind: 'set', t: 0, key: 'press.state', value: 1},
          {
            kind: 'ramp',
            t: 5000,
            key: 'line1.temp',
            from: 20,
            to: 90,
            durationMs: 30_000,
          },
          {
            kind: 'noise',
            t: 40_000,
            key: 'line1.speed',
            center: 1.2,
            amplitude: 0.3,
            periodMs: 800,
          },
        ],
      },
    },
  },
};

/** 씬에 데이터 연결이 없다 — 각본이 적을 채널이 없다. */
export const NoKeys: Story = {args: {valueKeys: []}};

/** 저장하는 중. */
export const Submitting: Story = {
  args: {...Editing.args, isSubmitting: true},
};

/** 저장하지 못했다 — 이유를 보이고 연 채로 둔다. */
export const Failed: Story = {args: {...Editing.args, error: '이름이 겹칩니다.'}};
