import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import EntryDeleteDialog from '@/viewer/components/EntryDeleteDialog';

describe('EntryDeleteDialog', () => {
  it('지울 것이 없으면 닫혀 있다', () => {
    render(<EntryDeleteDialog kind="recording" entry={null} />);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('기록이면 기록 삭제를 묻고, 삭제는 onConfirm · 취소는 onCancel 이다', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const {rerender} = render(
      <EntryDeleteDialog
        kind="recording"
        entry={{name: '11/17 09:00'}}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    const dialog = screen.getByRole('dialog', {name: '기록 삭제'});
    expect(dialog).toHaveTextContent('기록과 그 세그먼트를 지웁니다.');

    await userEvent.click(within(dialog).getByRole('button', {name: '삭제'}));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    rerender(
      <EntryDeleteDialog
        kind="recording"
        entry={{name: '11/17 09:00'}}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    await userEvent.click(screen.getByRole('button', {name: '취소'}));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('각본이면 각본 삭제를 묻고, 지우지 못한 이유를 보인다', () => {
    render(
      <EntryDeleteDialog
        kind="scenario"
        entry={{name: '야간'}}
        error="권한이 없습니다."
      />
    );

    const dialog = screen.getByRole('dialog', {name: '각본 삭제'});
    expect(dialog).toHaveTextContent('권한이 없습니다.');
  });
});
