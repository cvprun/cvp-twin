import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: {name?: string}) =>
      options?.name ? `${key}:${options.name}` : key,
  }),
}));

import TwinEnterSiteMenu from '@/viewer/components/TwinEnterSiteMenu';
import {createTwinNode} from '@/lib/twin/document';
import type {TwinBinding} from '@/types/twin';

const belt = createTwinNode(
  {kind: 'parametric', builderId: 'conveyor-belt', params: {}},
  {id: 'belt', name: 'Belt'}
);
const worker = createTwinNode(
  {kind: 'parametric', builderId: 'worker', params: {}},
  {id: 'w1', name: 'Worker A'}
);
const supervisor = createTwinNode(
  {kind: 'parametric', builderId: 'supervisor', params: {}},
  {id: 's1', name: 'Supervisor'}
);
const travel: TwinBinding = {
  id: 'b1',
  nodeId: 'w1',
  slot: 'position',
  kind: 'value',
  key: 'w1.position',
  target: {initial: 0},
  rules: {},
};

const noop = () => {};
const base = {
  spawnChoice: null,
  onSpawnChoice: noop,
  follow: false,
  onFollowChange: noop,
  onEnter: noop,
  onExit: noop,
};

async function open() {
  await userEvent.click(screen.getByRole('button', {name: 'immersive.menu'}));
}

describe('TwinEnterSiteMenu', () => {
  it('lists person nodes and the origin as start positions', async () => {
    const {unmount} = render(<TwinEnterSiteMenu {...base} nodes={[belt]} />);
    await open();
    expect(
      screen.getByRole('menuitemradio', {name: 'immersive.origin'})
    ).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByText('Belt')).not.toBeInTheDocument();
    unmount();

    const onSpawnChoice = vi.fn();
    render(
      <TwinEnterSiteMenu
        {...base}
        nodes={[belt, worker, supervisor]}
        spawnChoice="w1"
        onSpawnChoice={onSpawnChoice}
      />
    );
    await open();
    expect(screen.getByRole('menuitemradio', {name: 'Worker A'})).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await userEvent.click(screen.getByText('Supervisor'));
    expect(onSpawnChoice).toHaveBeenCalledWith('s1');
    // 고른 뒤에도 메뉴는 열려 있다.
    expect(screen.getByText('immersive.enterDesktop')).toBeInTheDocument();
    await userEvent.click(screen.getByText('immersive.origin'));
    expect(onSpawnChoice).toHaveBeenLastCalledWith(null);
  });

  it('enables follow only for a character with a travel binding', async () => {
    const onFollowChange = vi.fn();
    const {unmount} = render(
      <TwinEnterSiteMenu
        {...base}
        nodes={[worker]}
        spawnChoice="w1"
        onFollowChange={onFollowChange}
      />
    );
    await open();
    expect(
      screen.getByRole('menuitemcheckbox', {name: 'immersive.follow'})
    ).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('immersive.followUnavailable')).toBeInTheDocument();
    unmount();

    render(
      <TwinEnterSiteMenu
        {...base}
        nodes={[worker]}
        bindings={[travel]}
        spawnChoice="w1"
        onFollowChange={onFollowChange}
      />
    );
    await open();
    const item = screen.getByRole('menuitemcheckbox', {name: 'immersive.follow'});
    expect(item).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(item);
    expect(onFollowChange).toHaveBeenCalledWith(true);
  });

  it('enters in first person, and only offers VR when the headset is available', async () => {
    const onEnter = vi.fn();
    const {unmount} = render(
      <TwinEnterSiteMenu {...base} nodes={[worker]} onEnter={onEnter} />
    );
    await open();
    expect(screen.getByRole('menuitem', {name: 'immersive.enterVr'})).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(screen.getByText('immersive.vrUnsupported')).toBeInTheDocument();
    await userEvent.click(screen.getByText('immersive.enterDesktop'));
    expect(onEnter).toHaveBeenCalledWith('desktop');
    unmount();

    render(
      <TwinEnterSiteMenu {...base} nodes={[worker]} xrSupported onEnter={onEnter} />
    );
    await open();
    await userEvent.click(screen.getByText('immersive.enterVr'));
    expect(onEnter).toHaveBeenLastCalledWith('vr');
  });

  it('shows a badge and a leave button while immersed', async () => {
    const onExit = vi.fn();
    const {unmount} = render(
      <TwinEnterSiteMenu
        {...base}
        nodes={[worker]}
        active={{mode: 'desktop', avatarId: 'w1', follow: false}}
        onExit={onExit}
      />
    );
    expect(screen.getByTestId('twin-immersive-badge')).toHaveTextContent(
      'immersive.badge:Worker A'
    );
    expect(
      screen.queryByRole('button', {name: 'immersive.menu'})
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', {name: 'immersive.exit'}));
    expect(onExit).toHaveBeenCalled();
    unmount();

    render(
      <TwinEnterSiteMenu
        {...base}
        nodes={[worker]}
        active={{mode: 'vr', avatarId: null, follow: false}}
      />
    );
    expect(screen.getByTestId('twin-immersive-badge')).toHaveTextContent(
      'immersive.originBadge'
    );
  });
});
