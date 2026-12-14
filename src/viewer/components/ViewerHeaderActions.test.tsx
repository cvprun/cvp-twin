import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import ViewerHeaderActions from '@/viewer/components/ViewerHeaderActions';

describe('ViewerHeaderActions', () => {
  it('콜백이 없으면 그 단추가 없다', () => {
    const {container} = render(<ViewerHeaderActions />);

    expect(container.querySelectorAll('button')).toHaveLength(0);
  });

  it('단추마다 제 콜백을 부른다', async () => {
    const handlers = {
      onRecordToggle: vi.fn(),
      onValuesOpenChange: vi.fn(),
      onReplay: vi.fn(),
      onSimulate: vi.fn(),
      onEditScenario: vi.fn(),
      onOpenEditor: vi.fn(),
    };
    render(<ViewerHeaderActions {...handlers} />);

    await userEvent.click(screen.getByRole('button', {name: '기록 시작'}));
    await userEvent.click(screen.getByRole('button', {name: '채널 값'}));
    await userEvent.click(screen.getByRole('button', {name: '되감기'}));
    await userEvent.click(screen.getByRole('button', {name: 'What-if'}));
    await userEvent.click(screen.getByRole('button', {name: '각본 편집'}));
    await userEvent.click(screen.getByRole('button', {name: '배치 편집'}));

    expect(handlers.onRecordToggle).toHaveBeenCalledWith();
    expect(handlers.onValuesOpenChange).toHaveBeenCalledWith(true);
    expect(handlers.onReplay).toHaveBeenCalledWith();
    expect(handlers.onSimulate).toHaveBeenCalledWith();
    expect(handlers.onEditScenario).toHaveBeenCalledWith();
    expect(handlers.onOpenEditor).toHaveBeenCalledWith();
  });

  it('기록 중이면 적은 시점 수로 멈추기를 보이고, 값 패널이 열렸으면 눌린 단추다', async () => {
    const onValuesOpenChange = vi.fn();
    render(
      <ViewerHeaderActions
        recording
        sampleCount={7}
        onRecordToggle={vi.fn()}
        valuesOpen
        onValuesOpenChange={onValuesOpenChange}
      />
    );

    expect(screen.getByRole('button', {name: '기록 중지 (7)'})).toBeInTheDocument();
    const values = screen.getByRole('button', {name: '채널 값'});
    expect(values).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(values);
    expect(onValuesOpenChange).toHaveBeenCalledWith(false);
  });

  it('What-if 를 열 수 없으면 단추가 꺼진다', () => {
    render(
      <ViewerHeaderActions onSimulate={vi.fn()} simulationBlocked="각본이 없습니다." />
    );

    expect(screen.getByRole('button', {name: 'What-if'})).toBeDisabled();
  });
});
