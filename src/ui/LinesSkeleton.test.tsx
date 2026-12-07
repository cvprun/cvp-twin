import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import LinesSkeleton from '@/ui/LinesSkeleton';

function bars() {
  return screen
    .getByTestId('lines-skeleton')
    .querySelectorAll<HTMLElement>('[data-slot="shimmer"]');
}

describe('LinesSkeleton', () => {
  it('draws three lines by default and hides them', () => {
    render(<LinesSkeleton />);
    expect(bars()).toHaveLength(3);
    expect(screen.getByTestId('lines-skeleton')).toHaveAttribute('aria-hidden', 'true');
  });

  it('cycles the widths and staggers the light', () => {
    render(<LinesSkeleton lines={4} widths={['w-10', 'w-20']} />);
    const lines = bars();
    expect(lines[0]).toHaveClass('w-10');
    expect(lines[1]).toHaveClass('w-20');
    expect(lines[2]).toHaveClass('w-10');
    expect(lines[0].style.animationDelay).toBe('');
    expect(lines[3].style.animationDelay).toBe('300ms');
  });

  it('switches to the terminal tone', () => {
    render(<LinesSkeleton tone="terminal" />);
    expect(bars()[0]).toHaveClass('skeleton-shimmer-terminal');
  });
});
