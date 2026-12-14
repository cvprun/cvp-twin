import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import type {TwinNode} from '@/lib/twin/document';
import type {TwinNodeReading} from '@/lib/twin/readings';
import ValuesDrawer from '@/viewer/components/ValuesDrawer';

const OVEN = {
  id: 'oven-1',
  name: '오븐',
  source: {kind: 'parametric', builderId: 'machine-cabinet', params: {}},
} as TwinNode;

const READINGS: TwinNodeReading[] = [
  {nodeId: 'oven-1', nodeName: '오븐', slot: 'temp', status: 'warn', label: '82'},
  {nodeId: 'fan-1', nodeName: '팬', slot: 'rpm', status: 'ok', label: '1200'},
];

describe('ValuesDrawer', () => {
  it('값 패널도 고른 노드도 없으면 아무것도 그리지 않는다', () => {
    const {container} = render(<ValuesDrawer values={false} node={null} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('고른 노드의 읽기만 보이고 닫기 단추로 걷는다', async () => {
    const onCloseNode = vi.fn();
    render(<ValuesDrawer node={OVEN} readings={READINGS} onCloseNode={onCloseNode} />);
    const panel = screen.getByRole('region', {name: '오븐'});

    expect(within(panel).getByText('temp')).toBeInTheDocument();
    expect(within(panel).getByText('82')).toBeInTheDocument();
    expect(within(panel).queryByText('rpm')).not.toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', {name: '닫기'}));
    expect(onCloseNode).toHaveBeenCalledWith();
  });

  it('고른 노드에 읽기가 없으면 그렇다고 말하고, 값 패널은 그 위에 둔다', () => {
    render(<ValuesDrawer values={<p>값 패널</p>} node={OVEN} readings={[]} />);

    expect(
      screen.getByText('이 오브젝트는 데이터를 읽지 않습니다.')
    ).toBeInTheDocument();
    expect(screen.getByText('값 패널').nextElementSibling).toHaveAttribute(
      'aria-label',
      '오븐'
    );
  });
});
