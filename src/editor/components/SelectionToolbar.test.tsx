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

  // 씬에 하는 일(도면 · 벽 · 평면도)은 씬 도구 막대에 있다. 고른 것이 없으면 이 막대가 없어도 그것들을 쓴다.
  it('고른 것에 하는 일만 들고, 자리를 잡지 않는다', () => {
    render(
      <SelectionToolbar
        onDuplicate={() => {}}
        onDropToFloor={() => {}}
        onAlign={() => {}}
        onDelete={() => {}}
        className="pointer-events-auto"
      />
    );

    const bar = screen.getByRole('toolbar', {name: '선택 도구'});
    expect(bar).toHaveClass('pointer-events-auto');
    expect(bar).not.toHaveClass('absolute');
    expect(screen.queryByRole('button', {name: 'DXF 가져오기'})).toBeNull();
    expect(screen.queryByRole('button', {name: '벽 그리기'})).toBeNull();
    expect(screen.queryByRole('button', {name: '평면도 깔기'})).toBeNull();
  });
});
