import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: {name?: string}) =>
      options?.name ? `${key}:${options.name}` : key,
  }),
}));

import TwinViewMenu from '@/components/TwinViewMenu';
import {createTwinNode} from '@/lib/twin/document';

const belt = createTwinNode(
  {kind: 'parametric', builderId: 'conveyor-belt', params: {}},
  {id: 'belt', name: 'Belt'}
);
const cam1 = createTwinNode(
  {kind: 'parametric', builderId: 'scene-camera', params: {fov: 50}},
  {id: 'cam1', name: 'Dock cam'}
);
const cam2 = createTwinNode(
  {kind: 'parametric', builderId: 'scene-camera', params: {fov: 50}},
  {id: 'cam2', name: 'Line cam'}
);

async function open() {
  await userEvent.click(screen.getByRole('button', {name: 'view.menu'}));
}

describe('TwinViewMenu', () => {
  it('카메라 노드만 목록에 오르고 없으면 안내를 보인다', async () => {
    const {unmount} = render(<TwinViewMenu nodes={[belt]} />);
    await open();
    expect(screen.getByText('view.noCameras')).toBeInTheDocument();
    expect(screen.queryByText('Belt')).not.toBeInTheDocument();
    unmount();

    render(<TwinViewMenu nodes={[belt, cam1, cam2]} />);
    await open();
    expect(screen.getByText('Dock cam')).toBeInTheDocument();
    expect(screen.getByText('Line cam')).toBeInTheDocument();
    expect(screen.getByText('view.nextCamera')).toBeInTheDocument();
  });

  it('카메라를 고르면 활성으로 알리고, 활성을 다시 고르면 해제한다', async () => {
    const onChange = vi.fn();
    const {rerender} = render(
      <TwinViewMenu nodes={[cam1, cam2]} onActiveCameraChange={onChange} />
    );
    await open();
    await userEvent.click(screen.getByText('Line cam'));
    expect(onChange).toHaveBeenCalledWith('cam2');

    rerender(
      <TwinViewMenu
        nodes={[cam1, cam2]}
        activeCameraId="cam2"
        onActiveCameraChange={onChange}
      />
    );
    await open();
    expect(screen.getByRole('menuitemcheckbox', {name: /Line cam/})).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await userEvent.click(screen.getByText('Line cam'));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('활성 카메라 배지와 닫기 버튼', async () => {
    const onChange = vi.fn();
    render(
      <TwinViewMenu
        nodes={[cam1]}
        activeCameraId="cam1"
        onActiveCameraChange={onChange}
      />
    );
    expect(screen.getByTestId('twin-view-active-camera')).toHaveTextContent(
      'view.lookingThrough:Dock cam'
    );
    await userEvent.click(screen.getByRole('button', {name: 'view.exitCamera'}));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('축 프리셋과 맞춤을 부른다', async () => {
    const onPreset = vi.fn();
    const onFit = vi.fn();
    render(<TwinViewMenu nodes={[]} onPreset={onPreset} onFit={onFit} hasSelection />);
    await open();
    await userEvent.click(screen.getByText('view.bottom'));
    expect(onPreset).toHaveBeenCalledWith('top', true);

    await open();
    await userEvent.click(screen.getByText('view.fitSelection'));
    expect(onFit).toHaveBeenCalledWith(true);
  });

  it('선택이 없으면 선택 맞춤이 없고, 정렬 항목은 핸들러가 있을 때만 나타난다', async () => {
    const align = vi.fn();
    const {unmount} = render(<TwinViewMenu nodes={[]} />);
    await open();
    expect(screen.queryByText('view.fitSelection')).not.toBeInTheDocument();
    expect(screen.queryByText('view.alignCameraToView')).not.toBeInTheDocument();
    unmount();

    render(<TwinViewMenu nodes={[cam1]} onAlignCameraToView={align} />);
    await open();
    await userEvent.click(screen.getByText('view.alignCameraToView'));
    expect(align).toHaveBeenCalledTimes(1);
  });

  it('정렬 항목은 alignCameraDisabled 로 비활성화된다', async () => {
    const align = vi.fn();
    render(
      <TwinViewMenu nodes={[cam1]} onAlignCameraToView={align} alignCameraDisabled />
    );
    await open();
    expect(
      screen.getByText('view.alignCameraToView').closest('[role="menuitem"]')
    ).toHaveAttribute('aria-disabled', 'true');
  });
});
