import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import SaveStatusBar from '@/editor/components/SaveStatusBar';

describe('SaveStatusBar', () => {
  it('실패도 충돌도 없으면 아무것도 그리지 않는다', () => {
    const {container} = render(<SaveStatusBar />);

    expect(container).toBeEmptyDOMElement();
  });

  it('실패 문구를 띠로 보인다', () => {
    render(<SaveStatusBar error="저장하지 못했습니다." />);

    expect(screen.getByText('저장하지 못했습니다.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('충돌이면 다시 불러오기 · 덮어쓰기를 묻는다', async () => {
    const onReload = vi.fn();
    const onOverwrite = vi.fn();
    render(
      <SaveStatusBar
        conflict={{version: 7}}
        onReload={onReload}
        onOverwrite={onOverwrite}
      />
    );
    const alert = screen.getByRole('alert');
    const user = userEvent.setup();

    expect(alert).toHaveTextContent('다른 곳에서 이 씬을 먼저 저장했습니다.');
    await user.click(within(alert).getByRole('button', {name: '다시 불러오기'}));
    await user.click(within(alert).getByRole('button', {name: '덮어쓰기'}));

    expect(onReload).toHaveBeenCalledWith();
    expect(onOverwrite).toHaveBeenCalledWith();
  });
});
