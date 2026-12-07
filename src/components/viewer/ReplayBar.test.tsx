import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import ReplayBar from '@/components/viewer/ReplayBar';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

const ITEMS = [
  {id: 'r1', name: '11/17 09:00'},
  {id: 'r2', name: '11/17 10:00', note: '끝나지 않음'},
];

describe('ReplayBar', () => {
  it('고르기 전에는 재생 · 반복 · 위치를 조작할 수 없다', () => {
    render(<ReplayBar recordings={ITEMS} />);

    expect(screen.getByRole('button', {name: 'replay.play'})).toBeDisabled();
    expect(screen.getByRole('button', {name: 'replay.loop'})).toBeDisabled();
    expect(screen.getByRole('slider', {name: 'replay.position'})).toHaveAttribute(
      'data-disabled'
    );
  });

  it('상태가 있는 항목은 이름 뒤에 붙여 보인다', async () => {
    const onPick = vi.fn();
    render(<ReplayBar recordings={ITEMS} onPick={onPick} />);

    await userEvent.click(screen.getByRole('combobox', {name: 'replay.pick'}));
    await userEvent.click(
      screen.getByRole('option', {name: '11/17 10:00 · 끝나지 않음'})
    );

    expect(onPick).toHaveBeenCalledWith('r2');
  });

  // 현장에서 되짚는 단위는 "그 사고 12분쯤" 이다. 한 시간이 넘으면 시를 붙인다.
  it('위치와 길이를 분:초로 보인다', () => {
    render(
      <ReplayBar
        recordings={ITEMS}
        recordingId="r1"
        positionMs={754_000}
        durationMs={3_600_000}
      />
    );

    expect(screen.getByText('12:34 / 1:00:00')).toBeInTheDocument();
  });

  it('재생 · 반복을 누르면 바뀐 값을 올린다', async () => {
    const onPlayingChange = vi.fn();
    const onLoopChange = vi.fn();
    render(
      <ReplayBar
        recordings={ITEMS}
        recordingId="r1"
        durationMs={10_000}
        onPlayingChange={onPlayingChange}
        onLoopChange={onLoopChange}
      />
    );

    await userEvent.click(screen.getByRole('button', {name: 'replay.play'}));
    await userEvent.click(screen.getByRole('button', {name: 'replay.loop'}));

    expect(onPlayingChange).toHaveBeenCalledWith(true);
    expect(onLoopChange).toHaveBeenCalledWith(true);
  });
});
