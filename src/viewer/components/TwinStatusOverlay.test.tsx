import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import type {DateTimeValue} from '@/lib/datetime';
import type {TwinNodeReading} from '@/lib/twin/readings';
import TwinStatusOverlay from '@/viewer/components/TwinStatusOverlay';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
  }),
}));

/** 시각 형식은 host 의 설정이다(D8). 시험은 받은 값을 그대로 적는다. */
const formatTime = (value: DateTimeValue) => `time:${String(value)}`;

const READINGS: TwinNodeReading[] = [
  {nodeId: 'pump', nodeName: 'Pump 1', slot: 'speed', status: 'warn', label: '82 rpm'},
  {nodeId: 'tank', nodeName: 'Tank A', slot: 'level', status: 'alarm', label: '3 %'},
  {nodeId: 'valve', nodeName: 'Valve 3', slot: 'open', status: 'ok', label: '1'},
];

describe('TwinStatusOverlay', () => {
  it('모드 · 상태 · 갱신 시각을 한 줄에 보인다', () => {
    render(
      <TwinStatusOverlay
        formatTime={formatTime}
        status="ready"
        readings={READINGS}
        updatedAt={Date.UTC(2026, 10, 17, 9, 0, 0)}
      />
    );

    expect(screen.getByText('viewer.modes.live')).toBeInTheDocument();
    expect(screen.getByText('viewer.status.ready')).toBeInTheDocument();
    expect(screen.getByRole('time')).toHaveAttribute(
      'dateTime',
      '2026-11-17T09:00:00.000Z'
    );
    // 시각은 사용자의 시간 형식 · 시간대로 보인다.
    expect(screen.getByRole('time')).toHaveTextContent(
      `time:${Date.UTC(2026, 10, 17, 9)}`
    );
  });

  it('갱신 시각의 dateTime · title 은 toISOString 이 주면 그것으로 적는다', () => {
    const at = Date.UTC(2026, 10, 17, 9, 0, 0);
    render(
      <TwinStatusOverlay
        formatTime={formatTime}
        toISOString={value => `iso:${String(value)}`}
        updatedAt={at}
      />
    );

    expect(screen.getByRole('time')).toHaveAttribute('dateTime', `iso:${at}`);
    expect(screen.getByRole('time')).toHaveAttribute('title', `iso:${at}`);
  });

  // 현장 화면은 흘깃 본다. 알람이 경고보다 먼저, 접히지 않고 늘 펼쳐져 있어야 한다.
  it('알람 · 경고를 펼친 목록으로 보이고 고르면 그 노드를 연다', async () => {
    const onFocusNode = vi.fn();
    render(
      <TwinStatusOverlay
        formatTime={formatTime}
        readings={READINGS}
        onFocusNode={onFocusNode}
      />
    );

    const heading = screen.getByText('viewer.alarms:{"count":2}');
    const list = heading.closest('div') as HTMLElement;
    const rows = within(list).getAllByRole('button');
    expect(rows.map(row => row.textContent)).toEqual([
      expect.stringContaining('Tank A'),
      expect.stringContaining('Pump 1'),
    ]);

    await userEvent.click(rows[0]);
    expect(onFocusNode).toHaveBeenCalledWith('tank');
  });

  it('알람 · 경고가 없으면 목록이 없다', () => {
    render(<TwinStatusOverlay formatTime={formatTime} readings={[READINGS[2]]} />);

    expect(screen.queryByText(/viewer\.alarms/)).toBeNull();
  });

  it('되감기를 읽지 못하면 그 이유를 보인다', () => {
    render(
      <TwinStatusOverlay
        formatTime={formatTime}
        mode="recorded"
        status="error"
        issues={['loadFailed']}
      />
    );

    expect(screen.getByText('viewer.status.error')).toBeInTheDocument();
    expect(screen.getByText('viewer.issues.loadFailed')).toBeInTheDocument();
  });

  // 끊긴 채널은 상태가 모름(회색)이라 알람 목록에 오르지 않는다. 멈춘 장치를 정상으로 읽지 않게 따로 펼쳐 둔다.
  it('끊긴 채널을 따로 펼치고 고르면 그 노드를 연다', async () => {
    const onFocusNode = vi.fn();
    render(
      <TwinStatusOverlay
        formatTime={formatTime}
        readings={[
          ...READINGS,
          {
            nodeId: 'belt',
            nodeName: 'Belt 2',
            slot: 'speed',
            status: 'unknown',
            label: '1.2 m/s',
            stale: true,
          },
        ]}
        issues={['stale']}
        onFocusNode={onFocusNode}
      />
    );

    const heading = screen.getByText('viewer.staleList:{"count":1}');
    const rows = within(heading.closest('div') as HTMLElement).getAllByRole('button');
    expect(rows.map(row => row.textContent)).toEqual([
      expect.stringContaining('Belt 2'),
    ]);
    expect(screen.getByText('viewer.alarms:{"count":2}')).toBeInTheDocument();
    expect(screen.getByText('viewer.issues.stale')).toBeInTheDocument();

    await userEvent.click(rows[0]);
    expect(onFocusNode).toHaveBeenCalledWith('belt');
  });

  it('끊긴 채널이 없으면 끊김 목록이 없다', () => {
    render(<TwinStatusOverlay formatTime={formatTime} readings={READINGS} />);

    expect(screen.queryByText(/viewer\.staleList/)).toBeNull();
  });
});
