import {useState} from 'react';

import ValuesPanel, {type ValuesPanelProps} from '@/viewer/components/ValuesPanel';
import type {DateTimeValue} from '@/lib/datetime';
import type {TwinValueBindingEntry} from '@/lib/twin/readings';
import type {TwinValueReading} from '@/types/twin';

import type {Meta, StoryObj} from '@storybook/react-vite';

const ENTRIES: TwinValueBindingEntry[] = [
  {
    key: 'lamp::state',
    channel: 'lamp-1.state',
    nodeId: 'lamp',
    nodeName: '경광등',
    slot: 'state',
    target: {initial: true, input: {kind: 'toggle'}},
  },
  {
    key: 'lamp::temperature',
    channel: 'lamp-1.temperature',
    nodeId: 'lamp',
    nodeName: '경광등',
    slot: 'temperature',
    target: {initial: 42, input: {kind: 'number', min: 0, max: 120, step: 1}},
  },
  {
    key: 'press::count',
    channel: 'press.count',
    nodeId: 'press',
    nodeName: '프레스',
    slot: 'count',
    target: {initial: 3, input: {kind: 'number'}, staleAfterSec: 10},
  },
  {
    key: 'line::mode',
    channel: 'line.mode',
    nodeId: 'line',
    nodeName: '라인',
    slot: 'mode',
    target: {
      initial: 'run',
      input: {kind: 'select', options: ['run', 'stop', 'maintenance']},
    },
  },
  {
    key: 'line::note',
    channel: 'line.note',
    nodeId: 'line',
    nodeName: '라인',
    slot: 'note',
    target: {initial: '정상 가동', input: {kind: 'text'}},
  },
];

const AT = '2026-12-04T09:00:00.000Z';
const RECEIVED: Record<string, TwinValueReading> = {
  'lamp-1.temperature': {value: 58, at: AT},
  'press.count': {value: 12, at: '2026-12-04T08:58:30.000Z'},
};

type PanelProps = Pick<
  ValuesPanelProps,
  'entries' | 'readOnly' | 'staleKeys' | 'pending' | 'error'
>;

/** 받은 시각의 표시는 host 의 설정(시간대 · 형식)이다. 스토리는 UTC 의 시 · 분 · 초로 적는다. */
function formatTime(value: DateTimeValue): string {
  return new Date(value).toISOString().slice(11, 19);
}

/** 뷰어처럼 서버 값을 들고 있는 틀. 바꾼 값은 곧바로 받은 값이 된다. */
function Panel(props: PanelProps) {
  const [channels, setChannels] = useState(RECEIVED);
  return (
    <div className="w-80 rounded-lg border bg-card">
      <ValuesPanel
        entries={ENTRIES}
        {...props}
        channels={channels}
        formatTime={formatTime}
        onChange={(channel, value) =>
          setChannels(current => ({...current, [channel]: {value, at: AT}}))
        }
        onReset={() => setChannels({})}
      />
    </div>
  );
}

const meta = {
  title: 'viewer/components/ValuesPanel',
  component: Panel,
} satisfies Meta<typeof Panel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 쓸 수 있다 — 값을 바꾸면 host 에 쓴다. */
export const Editor: Story = {};

/** 쓸 수 없다 — 값을 보기만 한다. */
export const ReadOnly: Story = {args: {readOnly: true}};

/** 끊김 기준(10초)을 넘긴 채널이 있다. */
export const Stale: Story = {args: {staleKeys: new Set(['press::count'])}};

/** 묶어 둔 쓰기를 보내는 중이다. */
export const Saving: Story = {args: {pending: true}};

/** 쓰기가 실패했다. */
export const Failed: Story = {
  args: {error: '값을 쓰지 못했습니다. 권한이 없습니다.'},
};

/** 값 바인딩이 없는 씬. */
export const Empty: Story = {args: {entries: []}};
