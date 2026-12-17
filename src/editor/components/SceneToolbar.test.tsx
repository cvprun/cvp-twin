import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import SceneToolbar from '@/editor/components/SceneToolbar';

describe('SceneToolbar', () => {
  it('처리기를 준 단추만 그리고, 누르면 그 처리기를 부른다', async () => {
    const onImportDxf = vi.fn();
    render(<SceneToolbar onImportDxf={onImportDxf} />);
    const user = userEvent.setup();

    expect(screen.getByRole('toolbar', {name: '씬 도구'})).toBeInTheDocument();
    expect(screen.queryByRole('button', {name: '벽 그리기'})).toBeNull();
    expect(screen.queryByRole('button', {name: '평면도 깔기'})).toBeNull();
    await user.click(screen.getByRole('button', {name: 'DXF 가져오기'}));

    expect(onImportDxf).toHaveBeenCalledTimes(1);
  });

  it('벽 그리기 · 평면도 단추는 눌린 상태를 보이고, 벽 그리기는 반대 값으로 알린다', async () => {
    const onDrawingChange = vi.fn();
    const onUnderlayToggle = vi.fn();
    render(
      <SceneToolbar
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

  it('그리지 않을 때 벽 그리기를 누르면 참으로 알린다', async () => {
    const onDrawingChange = vi.fn();
    render(<SceneToolbar onDrawingChange={onDrawingChange} />);

    await userEvent.setup().click(screen.getByRole('button', {name: '벽 그리기'}));

    expect(onDrawingChange).toHaveBeenCalledWith(true);
  });

  it('자리를 잡지 않고 받은 className 을 더한다', () => {
    render(<SceneToolbar onImportDxf={() => {}} className="pointer-events-auto" />);

    const bar = screen.getByRole('toolbar', {name: '씬 도구'});
    expect(bar).toHaveClass('pointer-events-auto');
    expect(bar).not.toHaveClass('absolute');
  });
});
