import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import ViewerSkeleton from '@/viewer/components/ViewerSkeleton';

describe('ViewerSkeleton', () => {
  it('불러오는 중임을 숨은 문구로 알리고 캔버스 자리에 빛 상자를 둔다', () => {
    render(<ViewerSkeleton />);

    expect(screen.getByRole('status')).toHaveTextContent('불러오는 중…');
    expect(screen.getByTestId('twin-scene-skeleton')).toHaveClass(
      'skeleton-shimmer-faint'
    );
  });
});
