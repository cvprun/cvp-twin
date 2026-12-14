import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import EditorHeaderActions from '@/editor/components/EditorHeaderActions';

describe('EditorHeaderActions', () => {
  it('처리기가 없으면 그 단추가 없다', () => {
    render(<EditorHeaderActions />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByText('저장하지 않은 변경')).not.toBeInTheDocument();
  });

  it('바뀜을 보이고, 단추마다 제 처리기를 인자 없이 부른다', async () => {
    const onSave = vi.fn();
    const onOpenViewer = vi.fn();
    const onExit = vi.fn();
    render(
      <EditorHeaderActions
        dirty
        onSave={onSave}
        onOpenViewer={onOpenViewer}
        onExit={onExit}
      />
    );
    const user = userEvent.setup();

    expect(screen.getByText('저장하지 않은 변경')).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: '뷰어'}));
    await user.click(screen.getByRole('button', {name: '나가기'}));
    await user.click(screen.getByRole('button', {name: '저장'}));

    expect(onOpenViewer).toHaveBeenCalledWith();
    expect(onExit).toHaveBeenCalledWith();
    expect(onSave).toHaveBeenCalledWith();
  });

  it('저장 중에는 저장 단추를 누를 수 없다', () => {
    render(<EditorHeaderActions saving onSave={vi.fn()} />);

    expect(screen.getByRole('button', {name: '저장'})).toBeDisabled();
  });
});
