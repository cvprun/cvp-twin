import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

import TwinImmersiveOverlay from '@/viewer/components/TwinImmersiveOverlay';

describe('TwinImmersiveOverlay', () => {
  it('starts on a click anywhere on the card', async () => {
    const onResume = vi.fn();
    render(
      <TwinImmersiveOverlay phase="start" onResume={onResume} onLeave={() => {}} />
    );
    expect(screen.getByText('immersive.overlay.title')).toBeInTheDocument();
    await userEvent.click(screen.getByText('immersive.overlay.keys'));
    expect(onResume).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('immersive.overlay.leave')).not.toBeInTheDocument();
  });

  it('offers resume and leave while paused', async () => {
    const onResume = vi.fn();
    const onLeave = vi.fn();
    render(
      <TwinImmersiveOverlay phase="paused" onResume={onResume} onLeave={onLeave} />
    );
    expect(screen.getByText('immersive.overlay.paused')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', {name: 'immersive.overlay.resume'})
    );
    expect(onResume).toHaveBeenCalledTimes(1);
    await userEvent.click(
      screen.getByRole('button', {name: 'immersive.overlay.leave'})
    );
    expect(onLeave).toHaveBeenCalledTimes(1);
  });
});
