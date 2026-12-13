import TwinStatusOverlay from '@/viewer/components/TwinStatusOverlay';
import type {DateTimeValue} from '@/lib/datetime';
import type {TwinNodeReading} from '@/lib/twin/readings';

import type {Meta, StoryObj} from '@storybook/react-vite';

const READINGS: TwinNodeReading[] = [
  {nodeId: 'pump', nodeName: 'Pump 1', slot: 'speed', status: 'warn', label: '82 rpm'},
  {nodeId: 'tank', nodeName: 'Tank A', slot: 'level', status: 'ok', label: '64 %'},
  {nodeId: 'valve', nodeName: 'Valve 3', slot: 'open', status: 'alarm', label: '0'},
];

/** 갱신 시각의 표시는 host 의 설정(시간대 · 형식)이다. 스토리는 UTC 의 시 · 분 · 초로 적는다. */
function formatTime(value: DateTimeValue): string {
  return new Date(value).toISOString().slice(11, 19);
}

const meta = {
  title: 'viewer/components/TwinStatusOverlay',
  component: TwinStatusOverlay,
  decorators: [
    Story => (
      <div className="relative h-80 w-[40rem] rounded-md bg-slate-200 p-3">
        <Story />
      </div>
    ),
  ],
  args: {mode: 'live', readings: READINGS, onFocusNode: () => {}, formatTime},
} satisfies Meta<typeof TwinStatusOverlay>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 서버의 채널 값이 흐른다. 알람 · 경고가 펼쳐져 있다. */
export const Live: Story = {
  args: {status: 'ready', updatedAt: Date.UTC(2026, 10, 17, 9, 0, 0)},
};

/** 끊김 기준을 넘긴 채널이 있다. 마지막 값을 회색으로 그리고 따로 펼친다. */
export const Stale: Story = {
  args: {
    status: 'degraded',
    updatedAt: Date.UTC(2026, 10, 17, 9, 0, 0),
    issues: ['stale'],
    readings: [
      ...READINGS,
      {
        nodeId: 'belt',
        nodeName: 'Belt 2',
        slot: 'speed',
        status: 'unknown',
        label: '1.2 m/s',
        stale: true,
      },
    ],
  },
};

/** 값을 다시 읽지 못했다. 마지막으로 받은 값을 그대로 그린다. */
export const ValuesFailed: Story = {
  args: {status: 'degraded', issues: ['valuesFailed']},
};

/** 바인딩이 없는 씬. */
export const NoBindings: Story = {args: {status: 'idle', readings: []}};

/** 기록을 불러오는 중. */
export const ReplayLoading: Story = {args: {mode: 'recorded', status: 'connecting'}};

/** 기록을 읽지 못했다. */
export const ReplayFailed: Story = {
  args: {mode: 'recorded', status: 'error', issues: ['loadFailed']},
};

/** What-if 각본. */
export const Simulated: Story = {args: {mode: 'simulated', status: 'ready'}};
