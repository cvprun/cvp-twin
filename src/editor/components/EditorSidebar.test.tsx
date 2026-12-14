import {fireEvent, render, screen} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import EditorSidebar from '@/editor/components/EditorSidebar';

describe('EditorSidebar', () => {
  it('구분선 바로 뒤가 받은 폭의 사이드바이고 내용을 그린다', () => {
    render(
      <EditorSidebar width={320}>
        <p>목록</p>
      </EditorSidebar>
    );

    const separator = screen.getByRole('separator', {name: '사이드바 크기 조절'});
    expect(separator).toHaveAttribute('aria-orientation', 'vertical');
    expect(separator.nextElementSibling?.tagName).toBe('ASIDE');
    expect(separator.nextElementSibling).toHaveStyle({width: '320px'});
    expect(screen.getByText('목록')).toBeInTheDocument();
  });

  it('구분선을 누르면 누른 자리로 끌기를 알린다', () => {
    const onResizeStart = vi.fn();
    render(<EditorSidebar width={320} onResizeStart={onResizeStart} />);

    fireEvent.pointerDown(screen.getByRole('separator'), {clientX: 1000});

    expect(onResizeStart).toHaveBeenCalledWith(1000);
  });
});
