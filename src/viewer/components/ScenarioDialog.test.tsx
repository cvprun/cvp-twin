import {fireEvent, render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import type {TwinScenario} from '@/types/twin';
import ScenarioDialog from '@/viewer/components/ScenarioDialog';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

const KEYS = ['line1.speed', 'line1.temp'];

const NIGHT: TwinScenario = {
  id: 's-night',
  name: '야간 교대',
  description: '',
  spec: {
    version: 1,
    durationMs: 120_000,
    seed: 7,
    initial: {},
    events: [{kind: 'set', t: 5000, key: 'line1.speed', value: 3}],
  },
};

const OVERHEAT: TwinScenario = {
  id: 's-heat',
  name: '과열',
  description: '',
  spec: {
    version: 1,
    durationMs: 30_000,
    seed: 2,
    initial: {},
    events: [
      {kind: 'ramp', t: 0, key: 'line1.temp', from: 20, to: 90, durationMs: 10_000},
    ],
  },
};

const nameInput = () => screen.getByLabelText('scenario.name');
const durationInput = () => screen.getByLabelText('scenario.duration');
const saveButton = () => screen.getByRole('button', {name: 'common.save'});
const eventItems = () => screen.queryAllByRole('listitem');

describe('ScenarioDialog', () => {
  it('새로 열면 빈 각본이고, 이름이 없으면 저장할 수 없다', () => {
    render(<ScenarioDialog open valueKeys={KEYS} />);

    expect(nameInput()).toHaveValue('');
    expect(durationInput()).toHaveValue(60);
    expect(screen.getByText('scenario.noEvents')).toBeInTheDocument();
    expect(saveButton()).toBeDisabled();
  });

  it('씬이 읽는 값이 없으면 이벤트를 더할 수 없다고 알린다', () => {
    render(<ScenarioDialog open />);

    expect(screen.getByText('scenario.noKeys')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'scenario.addEvent'})).toBeDisabled();
  });

  it('고칠 각본이면 그 이름 · 길이 · 시드 · 이벤트가 들어 있다', () => {
    render(<ScenarioDialog open scenario={NIGHT} valueKeys={KEYS} />);

    expect(nameInput()).toHaveValue('야간 교대');
    expect(durationInput()).toHaveValue(120);
    expect(screen.getByLabelText('scenario.seed')).toHaveValue(7);
    expect(eventItems()).toHaveLength(1);
    expect(screen.getByLabelText('scenario.at')).toHaveValue(5);
    expect(screen.getByLabelText('scenario.fields.value')).toHaveValue(3);
  });

  // 앞 각본이 남으면 새로 만들려던 사람이 남의 이벤트를 그대로 저장한다.
  it('다른 대상으로 다시 열면 앞 각본의 이름과 이벤트가 남지 않는다', () => {
    const {rerender} = render(
      <ScenarioDialog open scenario={NIGHT} valueKeys={KEYS} />
    );

    rerender(<ScenarioDialog open={false} scenario={NIGHT} valueKeys={KEYS} />);
    rerender(<ScenarioDialog open scenario={OVERHEAT} valueKeys={KEYS} />);
    expect(nameInput()).toHaveValue('과열');
    expect(screen.getByLabelText('scenario.fields.from')).toHaveValue(20);
    expect(screen.queryByLabelText('scenario.fields.value')).not.toBeInTheDocument();

    rerender(<ScenarioDialog open={false} valueKeys={KEYS} />);
    rerender(<ScenarioDialog open valueKeys={KEYS} />);
    expect(nameInput()).toHaveValue('');
    expect(eventItems()).toHaveLength(0);
  });

  it('닫았다 같은 대상으로 다시 열면 고치다 만 값을 버린다', () => {
    const {rerender} = render(
      <ScenarioDialog open scenario={NIGHT} valueKeys={KEYS} />
    );
    fireEvent.change(nameInput(), {target: {value: '고치다 만 이름'}});

    rerender(<ScenarioDialog open={false} scenario={NIGHT} valueKeys={KEYS} />);
    rerender(<ScenarioDialog open scenario={NIGHT} valueKeys={KEYS} />);

    expect(nameInput()).toHaveValue('야간 교대');
  });

  // 남은 필드를 그대로 두면 파서가 이벤트를 통째로 버린다.
  it('종류를 바꾸면 시각과 채널을 두고 그 종류의 기본 모양이 된다', async () => {
    const onSubmit = vi.fn();
    render(
      <ScenarioDialog open scenario={NIGHT} valueKeys={KEYS} onSubmit={onSubmit} />
    );

    await userEvent.click(screen.getByRole('combobox', {name: 'scenario.kind'}));
    await userEvent.click(screen.getByRole('option', {name: 'scenario.kinds.noise'}));
    await userEvent.click(saveButton());

    expect(screen.getByLabelText('scenario.fields.center')).toHaveValue(50);
    expect(onSubmit.mock.calls[0][0].spec.events).toEqual([
      {
        kind: 'noise',
        t: 5000,
        key: 'line1.speed',
        center: 50,
        amplitude: 5,
        periodMs: 500,
      },
    ]);
  });

  it('초로 넣은 길이와 시각은 ms 로 나간다', async () => {
    const onSubmit = vi.fn();
    render(<ScenarioDialog open valueKeys={KEYS} onSubmit={onSubmit} />);

    fireEvent.change(nameInput(), {target: {value: '  램프  '}});
    fireEvent.change(durationInput(), {target: {value: '90'}});
    await userEvent.click(screen.getByRole('button', {name: 'scenario.addEvent'}));
    await userEvent.click(screen.getByRole('button', {name: 'scenario.addEvent'}));
    const second = eventItems()[1];
    fireEvent.change(within(second).getByLabelText('scenario.at'), {
      target: {value: '12'},
    });
    await userEvent.click(saveButton());

    expect(onSubmit).toHaveBeenCalledWith({
      name: '램프',
      spec: {
        version: 1,
        durationMs: 90_000,
        seed: 1,
        initial: {},
        events: [
          {kind: 'set', t: 0, key: 'line1.speed', value: 0},
          {kind: 'set', t: 12_000, key: 'line1.speed', value: 0},
        ],
      },
    });
  });

  it('이벤트를 지우면 그 이벤트만 빠진다', async () => {
    const onSubmit = vi.fn();
    render(
      <ScenarioDialog open scenario={OVERHEAT} valueKeys={KEYS} onSubmit={onSubmit} />
    );
    await userEvent.click(screen.getByRole('button', {name: 'scenario.addEvent'}));
    expect(eventItems()).toHaveLength(2);

    await userEvent.click(
      within(eventItems()[0]).getByRole('button', {name: 'scenario.removeEvent'})
    );
    await userEvent.click(saveButton());

    expect(onSubmit.mock.calls[0][0].spec.events).toEqual([
      {kind: 'set', t: 1000, key: 'line1.speed', value: 0},
    ]);
  });

  it('제출하는 동안에는 저장 단추가 꺼진다', () => {
    render(<ScenarioDialog open scenario={NIGHT} valueKeys={KEYS} isSubmitting />);

    expect(saveButton()).toBeDisabled();
  });

  it('Enter 로 제출하되, 제출하는 동안에는 다시 보내지 않는다', () => {
    const onSubmit = vi.fn();
    const {rerender} = render(
      <ScenarioDialog open scenario={NIGHT} valueKeys={KEYS} onSubmit={onSubmit} />
    );
    fireEvent.keyDown(nameInput(), {key: 'Enter'});
    expect(onSubmit).toHaveBeenCalledTimes(1);

    rerender(
      <ScenarioDialog
        open
        scenario={NIGHT}
        valueKeys={KEYS}
        onSubmit={onSubmit}
        isSubmitting
      />
    );
    fireEvent.keyDown(nameInput(), {key: 'Enter'});
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('오류 문구를 보인다', () => {
    render(<ScenarioDialog open valueKeys={KEYS} error="이름이 겹칩니다." />);

    expect(screen.getByText('이름이 겹칩니다.')).toBeInTheDocument();
  });

  it('취소는 닫기를 올린다', async () => {
    const onOpenChange = vi.fn();
    render(<ScenarioDialog open valueKeys={KEYS} onOpenChange={onOpenChange} />);

    await userEvent.click(screen.getByRole('button', {name: 'common.cancel'}));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
