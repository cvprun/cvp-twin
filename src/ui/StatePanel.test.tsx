import {render, screen} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import StatePanel from '@/ui/StatePanel';

describe('StatePanel', () => {
  it('announces a neutral state politely', () => {
    render(<StatePanel title="Offline" />);
    expect(screen.getByRole('status')).toHaveTextContent('Offline');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('announces a danger state as an alert', () => {
    render(<StatePanel tone="danger" title="Failed" />);
    expect(screen.getByRole('alert')).toHaveTextContent('Failed');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the title, the description and the action', () => {
    render(
      <StatePanel
        title="Could not measure"
        description="Try again later."
        action={<button type="button">Retry</button>}
      />
    );
    expect(screen.getByText('Could not measure')).toBeInTheDocument();
    expect(screen.getByText('Try again later.')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Retry'})).toBeInTheDocument();
  });

  it('draws only the title paragraph when there is no description', () => {
    render(<StatePanel title="Offline" />);
    const panel = screen.getByRole('status');
    expect(panel.querySelectorAll('p')).toHaveLength(1);
  });

  it('hides the icon box from assistive technology', () => {
    render(<StatePanel title="Offline" icon={<svg data-testid="icon" />} />);
    expect(screen.getByTestId('icon').parentElement).toHaveAttribute(
      'aria-hidden',
      'true'
    );
  });

  it('draws a dashed card on the card surface', () => {
    render(<StatePanel title="Offline" />);
    expect(screen.getByRole('status')).toHaveClass('border-dashed', 'bg-card');
  });

  it('drops the dashed border on the terminal surface', () => {
    render(<StatePanel surface="terminal" title="Failed" />);
    const panel = screen.getByRole('status');
    expect(panel).not.toHaveClass('border-dashed');
    expect(panel).not.toHaveClass('bg-card');
    expect(panel).toHaveClass('h-full');
  });

  it('merges className', () => {
    render(<StatePanel title="Offline" className="min-h-64" />);
    expect(screen.getByRole('status')).toHaveClass('min-h-64');
  });

  it('draws a smaller panel for cards and dialogs', () => {
    render(<StatePanel title="Failed" tone="danger" size="compact" icon={<svg />} />);
    const panel = screen.getByRole('alert');
    expect(panel.className).toContain('py-6');
    expect(panel.querySelector('[aria-hidden="true"]')?.className).toContain('size-9');
  });
});
