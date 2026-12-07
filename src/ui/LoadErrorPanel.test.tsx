import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import LoadErrorPanel from '@/ui/LoadErrorPanel';

vi.mock('@/i18n/useTwinI18n', () => ({
  useTwinI18n: () => ({t: (key: string) => key}),
}));

describe('LoadErrorPanel', () => {
  it('says it could not load and how to recover by default', () => {
    render(<LoadErrorPanel />);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('common.loadError.title');
    expect(alert).toHaveTextContent('common.loadError.hint');
  });

  it('retries through the given callback', async () => {
    const onRetry = vi.fn();
    render(<LoadErrorPanel onRetry={onRetry} />);
    await userEvent.click(screen.getByRole('button', {name: 'common.retry'}));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('draws no button without a retry callback', () => {
    render(<LoadErrorPanel />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('takes a title, a description and a button label', () => {
    render(
      <LoadErrorPanel
        title="Could not load runs"
        description="The server did not answer."
        onRetry={vi.fn()}
        retryLabel="Query again"
      />
    );
    expect(screen.getByText('Could not load runs')).toBeInTheDocument();
    expect(screen.getByText('The server did not answer.')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'Query again'})).toBeInTheDocument();
  });

  it('draws a compact panel for cards and dialogs', () => {
    render(<LoadErrorPanel size="compact" />);
    expect(screen.getByRole('alert').className).toContain('py-6');
  });
});
