import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import LeaveConfirmDialog from '@/editor/components/LeaveConfirmDialog';

describe('LeaveConfirmDialog', () => {
  it('닫혀 있으면 그리지 않는다', () => {
    render(<LeaveConfirmDialog open={false} onConfirm={vi.fn()} onCancel={vi.fn()} />);

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('확인은 onConfirm, 취소는 onCancel 이다', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const {rerender} = render(
      <LeaveConfirmDialog open onConfirm={onConfirm} onCancel={onCancel} />
    );
    const user = userEvent.setup();
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('저장하지 않은 변경이 있습니다');

    await user.click(within(dialog).getByRole('button', {name: '취소'}));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    rerender(<LeaveConfirmDialog open onConfirm={onConfirm} onCancel={onCancel} />);
    await user.click(screen.getByRole('button', {name: '저장하지 않고 나가기'}));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
