import {fireEvent, render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import type {DateTimeValue} from '@/lib/datetime';
import type {TwinValueBindingEntry} from '@/lib/twin/readings';
import ValuesPanel from '@/viewer/components/ValuesPanel';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

const ENTRIES: TwinValueBindingEntry[] = [
  {
    key: 'lamp::state',
    channel: 'lamp.state',
    nodeId: 'lamp',
    nodeName: '경광등',
    slot: 'state',
    target: {initial: true, input: {kind: 'toggle'}},
  },
  {
    key: 'tank::level',
    channel: 'tank.level',
    nodeId: 'tank',
    nodeName: '탱크',
    slot: 'level',
    target: {initial: 42, input: {kind: 'number', min: 0, max: 100}},
  },
  {
    key: 'press::count',
    channel: 'press.count',
    nodeId: 'press',
    nodeName: '프레스',
    slot: 'count',
    target: {initial: 3},
  },
  {
    key: 'line::mode',
    channel: 'line.mode',
    nodeId: 'line',
    nodeName: '라인',
    slot: 'mode',
    target: {initial: 'run', input: {kind: 'select', options: ['run', 'stop']}},
  },
];

const AT = '2026-12-04T09:00:00.000Z';

/** 시각 형식은 host 의 설정이다(D8). 시험은 받은 값을 그대로 적는다. */
const formatTime = (value: DateTimeValue) => `time:${String(value)}`;

describe('ValuesPanel', () => {
  it('입력 형태대로 조작 칸을 그리고, 채널 키와 처음 값 표시를 단다', () => {
    render(<ValuesPanel formatTime={formatTime} entries={ENTRIES} />);

    expect(screen.getByRole('switch', {name: '경광등 · state'})).toBeChecked();
    // 최소 · 최대가 다 있으면 끌기, 아니면 숫자 칸이다.
    expect(screen.getByRole('slider', {name: '탱크 · level'})).toHaveAttribute(
      'aria-valuenow',
      '42'
    );
    expect(screen.getByRole('spinbutton', {name: '프레스 · count'})).toHaveValue(3);
    expect(screen.getByRole('combobox', {name: '라인 · mode'})).toHaveTextContent(
      'run'
    );
    expect(screen.getByText('tank.level')).toBeInTheDocument();
    expect(screen.getAllByText('values.initial')).toHaveLength(4);
  });

  it('서버 값이 있으면 처음 값 대신 그것과 받은 시각을 보인다', () => {
    render(
      <ValuesPanel
        formatTime={formatTime}
        entries={ENTRIES}
        channels={{'lamp.state': {value: false, at: AT}}}
      />
    );

    expect(screen.getByRole('switch', {name: '경광등 · state'})).not.toBeChecked();
    const time = screen.getByRole('time');
    expect(time).toHaveAttribute('dateTime', AT);
    expect(time).toHaveTextContent(`values.updated:{"time":"time:${AT}"}`);
  });

  it('받은 시각의 title 은 toISOString 으로 적고, 없으면 ISO 문자열이다', () => {
    const channels = {'lamp.state': {value: false, at: AT}};
    const {rerender} = render(
      <ValuesPanel formatTime={formatTime} entries={ENTRIES} channels={channels} />
    );
    expect(screen.getByRole('time')).toHaveAttribute('title', AT);

    rerender(
      <ValuesPanel
        formatTime={formatTime}
        toISOString={value => `iso:${String(value)}`}
        entries={ENTRIES}
        channels={channels}
      />
    );
    expect(screen.getByRole('time')).toHaveAttribute('title', `iso:${AT}`);
  });

  it('조작하면 채널 키와 새 값을 올린다', async () => {
    const onChange = vi.fn();
    render(
      <ValuesPanel formatTime={formatTime} entries={ENTRIES} onChange={onChange} />
    );

    await userEvent.click(screen.getByRole('switch', {name: '경광등 · state'}));
    fireEvent.change(screen.getByRole('spinbutton', {name: '프레스 · count'}), {
      target: {value: '7'},
    });

    expect(onChange).toHaveBeenNthCalledWith(1, 'lamp.state', false);
    expect(onChange).toHaveBeenNthCalledWith(2, 'press.count', 7);
  });

  it('받은 값이 없으면 처음 값으로 단추가 꺼져 있고, 있으면 켜진다', async () => {
    const onReset = vi.fn();
    const {rerender} = render(
      <ValuesPanel formatTime={formatTime} entries={ENTRIES} onReset={onReset} />
    );
    expect(screen.getByRole('button', {name: 'values.reset'})).toBeDisabled();

    rerender(
      <ValuesPanel
        formatTime={formatTime}
        entries={ENTRIES}
        channels={{'tank.level': {value: 50, at: AT}}}
        onReset={onReset}
      />
    );
    await userEvent.click(screen.getByRole('button', {name: 'values.reset'}));
    expect(onReset).toHaveBeenCalledTimes(1);
  });

  // 쓰기는 editor 이상이다. 그 아래는 값을 보기만 한다.
  it('읽기 전용이면 조작 칸이 꺼지고 까닭을 보이며 되돌리기가 없다', () => {
    render(
      <ValuesPanel
        formatTime={formatTime}
        entries={ENTRIES}
        channels={{'tank.level': {value: 50, at: AT}}}
        readOnly
      />
    );

    expect(screen.getByText('values.readOnly')).toBeInTheDocument();
    expect(screen.getByRole('switch', {name: '경광등 · state'})).toBeDisabled();
    expect(screen.getByRole('spinbutton', {name: '프레스 · count'})).toBeDisabled();
    expect(screen.getByRole('combobox', {name: '라인 · mode'})).toBeDisabled();
    expect(screen.queryByRole('button', {name: 'values.reset'})).toBeNull();
  });

  it('끊긴 채널에 표지를 단다', () => {
    render(
      <ValuesPanel
        formatTime={formatTime}
        entries={ENTRIES}
        staleKeys={new Set(['tank::level'])}
      />
    );

    expect(screen.getAllByText('values.stale')).toHaveLength(1);
  });

  it('쓰는 중 표시와 실패 까닭을 보인다', () => {
    render(
      <ValuesPanel
        formatTime={formatTime}
        entries={ENTRIES}
        pending
        error="쓰지 못했다"
      />
    );

    expect(screen.getByLabelText('values.saving')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('쓰지 못했다');
  });

  it('노드 이름을 누르면 그 노드를 연다', async () => {
    const onFocusNode = vi.fn();
    render(
      <ValuesPanel
        formatTime={formatTime}
        entries={ENTRIES}
        onFocusNode={onFocusNode}
      />
    );

    await userEvent.click(screen.getByRole('button', {name: '탱크'}));

    expect(onFocusNode).toHaveBeenCalledWith('tank');
  });

  it('값 바인딩이 없으면 안내만 보인다', () => {
    render(<ValuesPanel formatTime={formatTime} />);

    expect(screen.getByText('values.empty')).toBeInTheDocument();
  });
});
