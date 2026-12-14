import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import WallDrawingBar, {
  type WallDrawingBarProps,
} from '@/editor/components/WallDrawingBar';

function renderBar(props: Partial<WallDrawingBarProps> = {}) {
  const handlers = {onHeightChange: vi.fn(), onThicknessChange: vi.fn()};
  render(<WallDrawingBar height={3} thickness={0.15} {...handlers} {...props} />);
  return handlers;
}

describe('WallDrawingBar', () => {
  it('높이 · 두께를 보이고 양수만 알린다', () => {
    const {onHeightChange, onThicknessChange} = renderBar();
    expect(screen.getByLabelText('높이')).toHaveValue(3);
    expect(screen.getByLabelText('두께')).toHaveValue(0.15);

    fireEvent.change(screen.getByLabelText('높이'), {target: {value: '4'}});
    fireEvent.change(screen.getByLabelText('높이'), {target: {value: '0'}});
    fireEvent.change(screen.getByLabelText('두께'), {target: {value: '0.2'}});
    fireEvent.change(screen.getByLabelText('두께'), {target: {value: '-1'}});

    expect(onHeightChange.mock.calls).toEqual([[4]]);
    expect(onThicknessChange.mock.calls).toEqual([[0.2]]);
  });

  it('평면도 폭은 폭을 줄 때만 있다', () => {
    const onUnderlayWidthChange = vi.fn();
    const {unmount} = render(
      <WallDrawingBar
        height={3}
        onHeightChange={vi.fn()}
        thickness={0.15}
        onThicknessChange={vi.fn()}
      />
    );
    expect(screen.queryByLabelText('평면도 폭')).not.toBeInTheDocument();
    unmount();

    renderBar({underlayWidth: 20, onUnderlayWidthChange});
    fireEvent.change(screen.getByLabelText('평면도 폭'), {target: {value: '30'}});

    expect(onUnderlayWidthChange).toHaveBeenCalledWith(30);
  });
});
