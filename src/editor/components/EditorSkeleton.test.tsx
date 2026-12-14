import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import EditorSkeleton from '@/editor/components/EditorSkeleton';

describe('EditorSkeleton', () => {
  it('불러오는 중임을 알리고 사이드바 자리를 받은 폭으로 둔다', () => {
    render(<EditorSkeleton sidebarWidth={388} />);

    expect(screen.getByRole('status')).toHaveTextContent('불러오는 중…');
    const canvas = screen.getByTestId('twin-editor-skeleton');
    expect(canvas.nextElementSibling).toHaveStyle({width: '388px'});
  });
});
