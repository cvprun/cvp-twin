import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import ScenePhaseFrame from '@/scene/ScenePhaseFrame';

describe('ScenePhaseFrame', () => {
  it('받는 중이면 받은 골격과 host 의 제목 줄 앞 · 끝을 그린다', () => {
    render(
      <ScenePhaseFrame
        phase="loading"
        skeleton={<div data-testid="skeleton" />}
        headerStart={<a href="#back">back</a>}
        headerEnd={<span>settings</span>}
      />
    );

    expect(screen.getByTestId('skeleton')).toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'back'})).toBeInTheDocument();
    expect(screen.getByText('settings')).toBeInTheDocument();
    expect(screen.queryByText('이 씬은 더 이상 존재하지 않습니다.')).toBeNull();
  });

  it('받지 못했으면 찾을 수 없음 대신 원인 패널로 다시 시도를 묻는다', async () => {
    const onRetry = vi.fn();
    render(
      <ScenePhaseFrame
        phase="failed"
        skeleton={<div data-testid="skeleton" />}
        onRetry={onRetry}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('불러오지 못했습니다');
    expect(screen.queryByTestId('skeleton')).toBeNull();
    await userEvent.click(screen.getByRole('button', {name: '다시 시도'}));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('조회가 끝났는데 씬이 없으면 찾을 수 없다고 말한다', () => {
    render(<ScenePhaseFrame phase="ready" skeleton={null} />);

    expect(screen.getByText('이 씬은 더 이상 존재하지 않습니다.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
