import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import TransformToolbar, {
  type TransformToolbarProps,
} from '@/editor/components/TransformToolbar';

function renderToolbar(props: Partial<TransformToolbarProps> = {}) {
  const handlers = {
    onModeChange: vi.fn(),
    onSnapChange: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
  };
  render(<TransformToolbar mode="translate" snap {...handlers} {...props} />);
  return {...handlers, user: userEvent.setup()};
}

describe('TransformToolbar', () => {
  it('지금 모드만 눌린 상태이고, 다른 모드를 누르면 그 모드로 알린다', async () => {
    const {onModeChange, user} = renderToolbar({mode: 'rotate'});

    expect(screen.getByRole('button', {name: '회전'})).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', {name: '이동'})).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    await user.click(screen.getByRole('button', {name: '크기 조절'}));

    expect(onModeChange).toHaveBeenCalledWith('scale');
  });

  it('스냅 단추는 반대 값으로 알린다', async () => {
    const {onSnapChange, user} = renderToolbar({snap: false});

    await user.click(screen.getByRole('button', {name: '스냅'}));

    expect(onSnapChange).toHaveBeenCalledWith(true);
  });

  it('실행 취소 · 다시 실행을 부른다', async () => {
    const {onUndo, onRedo, user} = renderToolbar();

    await user.click(screen.getByRole('button', {name: '실행 취소'}));
    await user.click(screen.getByRole('button', {name: '다시 실행'}));

    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onRedo).toHaveBeenCalledTimes(1);
  });
});
