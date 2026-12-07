import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import BusyRegion from '@/ui/BusyRegion';

describe('BusyRegion', () => {
  it('marks itself busy and announces what it waits for once', () => {
    render(
      <BusyRegion label="Loading runs…">
        <div data-testid="skeleton" />
      </BusyRegion>
    );
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Loading runs…');
    expect(status).toHaveClass('sr-only');
    expect(status.parentElement).toHaveAttribute('aria-busy', 'true');
  });

  it('hides the skeleton from assistive technology', () => {
    render(
      <BusyRegion label="Loading…">
        <div data-testid="skeleton" />
      </BusyRegion>
    );
    expect(screen.getByTestId('skeleton').parentElement).toHaveAttribute(
      'aria-hidden',
      'true'
    );
  });

  it('passes the class to the region', () => {
    render(
      <BusyRegion label="Loading…" className="space-y-4">
        <span />
      </BusyRegion>
    );
    // 간격은 골격을 담는 안쪽 상자에 준다 — 숨은 문구가 간격을 먹지 않게.
    expect(screen.getByRole('status').nextElementSibling).toHaveClass('space-y-4');
  });
});
