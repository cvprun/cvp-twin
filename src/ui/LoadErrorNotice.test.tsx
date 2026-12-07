import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import LoadErrorNotice from '@/ui/LoadErrorNotice';

vi.mock('@/i18n/useTwinI18n', () => ({
  twinNs: 'cvpTwin',
  useTwinI18n: () => ({t: (key: string) => key}),
}));

describe('LoadErrorNotice', () => {
  it('says the latest content could not be loaded by default', () => {
    render(<LoadErrorNotice />);
    expect(screen.getByRole('status')).toHaveTextContent('common.loadError.stale');
  });

  it('takes its own message', () => {
    render(<LoadErrorNotice message="Showing the last log." />);
    expect(screen.getByRole('status')).toHaveTextContent('Showing the last log.');
  });

  it('retries through the given callback', async () => {
    const onRetry = vi.fn();
    render(<LoadErrorNotice onRetry={onRetry} />);
    await userEvent.click(screen.getByRole('button', {name: 'common.retry'}));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('draws no button without a retry callback', () => {
    render(<LoadErrorNotice />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
