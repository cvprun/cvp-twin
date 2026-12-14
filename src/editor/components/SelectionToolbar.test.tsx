import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import SelectionToolbar from '@/editor/components/SelectionToolbar';

describe('SelectionToolbar', () => {
  it('처리기를 준 단추만 그리고, 누르면 그 처리기를 부른다', async () => {
    const onAlign = vi.fn();
    const onDelete = vi.fn();
    render(<SelectionToolbar onAlign={onAlign} onDelete={onDelete} />);
    const user = userEvent.setup();

    expect(screen.queryByRole('button', {name: '복제'})).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: '벽 그리기'})).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: 'X축 정렬'}));
    await user.click(screen.getByRole('button', {name: 'Z축 정렬'}));
    await user.click(screen.getByRole('button', {name: '삭제'}));

    expect(onAlign.mock.calls).toEqual([[0], [2]]);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('벽 그리기 · 평면도 단추는 눌린 상태를 보이고, 벽 그리기는 반대 값으로 알린다', async () => {
    const onDrawingChange = vi.fn();
    const onUnderlayToggle = vi.fn();
    render(
      <SelectionToolbar
        drawing
        onDrawingChange={onDrawingChange}
        underlayActive={false}
        onUnderlayToggle={onUnderlayToggle}
      />
    );
    const user = userEvent.setup();

    expect(screen.getByRole('button', {name: '벽 그리기'})).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', {name: '평면도 깔기'})).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    await user.click(screen.getByRole('button', {name: '벽 그리기'}));
    await user.click(screen.getByRole('button', {name: '평면도 깔기'}));

    expect(onDrawingChange).toHaveBeenCalledWith(false);
    expect(onUnderlayToggle).toHaveBeenCalledTimes(1);
  });
});
