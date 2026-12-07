import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import NodeDetails from '@/components/editor/NodeDetails';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({t: (key: string) => key}),
}));

const slots = {
  properties: <p>PROPERTIES</p>,
  bindings: <p>BINDINGS</p>,
};

describe('NodeDetails', () => {
  it('기본으로 속성 탭을 보인다', () => {
    render(<NodeDetails {...slots} />);

    expect(screen.getByText('PROPERTIES')).toBeInTheDocument();
    expect(screen.queryByText('BINDINGS')).not.toBeInTheDocument();
  });

  it('고른 탭의 본문만 보인다', () => {
    render(<NodeDetails {...slots} tab="bindings" />);

    expect(screen.getByText('BINDINGS')).toBeInTheDocument();
    expect(screen.queryByText('PROPERTIES')).not.toBeInTheDocument();
  });

  // 탭은 페이지가 들고 있다 — 다른 행을 펼쳐도 마지막에 보던 탭이 열려야 한다.
  it('탭을 누르면 바꾼 탭을 알린다', async () => {
    const onTabChange = vi.fn();
    render(<NodeDetails {...slots} onTabChange={onTabChange} />);

    await userEvent.click(screen.getByRole('tab', {name: /editor\.tabs\.bindings/}));

    expect(onTabChange).toHaveBeenCalledWith('bindings');
  });

  it('바인딩이 있으면 데이터 연결 탭에 개수를 단다', () => {
    render(<NodeDetails {...slots} bindingCount={3} />);

    expect(screen.getByTestId('node-details-binding-count')).toHaveTextContent('3');
  });

  it('바인딩이 없으면 개수를 달지 않는다', () => {
    render(<NodeDetails {...slots} bindingCount={0} />);

    expect(screen.queryByTestId('node-details-binding-count')).not.toBeInTheDocument();
  });

  // 빈 칸이 남은 바인딩은 저장이 통째로 거절된다. 속성 탭을 보고 있어도 보여야 한다.
  it('빈 칸이 남은 바인딩이 있으면 개수를 경고색으로 그린다', () => {
    render(<NodeDetails {...slots} bindingCount={2} bindingIncomplete />);

    expect(screen.getByTestId('node-details-binding-count').className).toMatch(/amber/);
  });
});
