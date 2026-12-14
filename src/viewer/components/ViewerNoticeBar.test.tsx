import {render, screen, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {describe, expect, it, vi} from 'vitest';

import ViewerNoticeBar from '@/viewer/components/ViewerNoticeBar';

describe('ViewerNoticeBar', () => {
  it('문구가 없으면 아무것도 그리지 않는다', () => {
    const {container} = render(<ViewerNoticeBar message={null} onDismiss={vi.fn()} />);

    expect(container).toBeEmptyDOMElement();
  });

  it('문구를 띠로 알리고 닫기 단추로 걷는다', async () => {
    const onDismiss = vi.fn();
    render(<ViewerNoticeBar message="기록 한도에 닿았습니다." onDismiss={onDismiss} />);
    const alert = screen.getByRole('alert');

    expect(alert).toHaveTextContent('기록 한도에 닿았습니다.');
    await userEvent.click(within(alert).getByRole('button', {name: '닫기'}));

    expect(onDismiss).toHaveBeenCalledWith();
  });

  it('onDismiss 가 없으면 닫기 단추가 없다', () => {
    render(<ViewerNoticeBar message="세그먼트를 올리지 못했습니다." />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
